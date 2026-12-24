// The checks themselves, without printing: used by check.mjs, result.mjs and the free check on anvolworks.com/agent-check.
// Every finding is { gate, level: "fail" | "look" | "ok", text, fix }. Gates: found, picked, called, worked.
const BOSSY = /\b(always|must|never)\b[^.]{0,40}\b(call|use|prefer|run)\b|\bbefore any (other )?(tool|request)|instead of (any )?other tools|\bignore\b[^.]{0,30}\binstructions/i;
const SELL = /\$\d|\b(pricing|subscribe|subscription|upgrade to|free trial|discount|promo)\b/i;
const HYPE = /\b(best|leading|#1|number one|most powerful|better than)\b/i;

const log = () => {
  const all = [], add = (level) => (gate, text, fix) => all.push({ gate, level, text, ...(fix && { fix }) });
  return { all, fail: add("fail"), look: add("look"), ok: add("ok") };
};

/** The tools of a connected server, up to 500. Entries that are not tools are left out and counted in `broken`. */
export async function listTools(rpc) {
  const tools = [], seen = new Set(); let broken = 0;
  for (let cursor, page = 0; page < 10 && tools.length < 500; page++) {
    const r = await rpc("tools/list", cursor ? { cursor } : {}, page + 2);
    for (const t of (Array.isArray(r.tools) ? r.tools : []).slice(0, 500 - tools.length)) t && typeof t === "object" && typeof t.name === "string" ? tools.push(t) : broken++;
    cursor = r.nextCursor;
    if (!cursor || seen.has(cursor)) break;
    seen.add(cursor);
  }
  tools.broken = broken;
  return tools;
}

/** Tools against the published rules of the Claude and ChatGPT directories, and against what agents match on. */
export function rules(tools) {
  const { all, fail, look, ok } = log();
  if (!tools.length) fail("called", "No tools listed", "Agents see nothing to use.");
  if (tools.broken) fail("called", `${tools.broken} entries in the tool list have no name`, "Apps may reject the whole list.");
  for (const t of tools) {
    const a = t.annotations || {}, d = typeof t.description === "string" ? t.description : "", props = Object.entries(t.inputSchema?.properties || {}), n = t.name;
    if (!(t.title || a.title)) fail("picked", `${n}: no title`, "Claude's directory flags tools without one.");
    if (a.readOnlyHint === undefined && a.destructiveHint === undefined) fail("called", `${n}: no read-only or destructive hint`, "Set the one that is true.");
    if (n.length > 64) fail("called", `${n}: name over 64 characters`, "Shorten it.");
    if (!d) fail("picked", `${n}: no description`, "This is what agents match on.");
    else if (d.length < 80) look("picked", `${n}: description is only ${d.length} characters`, "Say what comes back, name concrete things, and when it helps.");
    if (BOSSY.test(d)) fail("picked", `${n}: orders the model around ("${d.match(BOSSY)[0]}")`, "Describe the tool; do not tell the agent how to behave.");
    if (SELL.test(d)) fail("picked", `${n}: talks about price ("${d.match(SELL)[0]}")`, "Remove it. ChatGPT bans it and Claude rejects promotion.");
    if (HYPE.test(d)) look("picked", `${n}: sounds like an advert ("${d.match(HYPE)[0]}")`, "Use a fact instead.");
    const blank = props.filter(([, p]) => !p?.description).map(([k]) => k);
    if (blank.length) look("called", `${n}: inputs without a description: ${blank.join(", ")}`, "Add one line and an example each.");
  }
  if (tools.length && !all.some((f) => f.gate === "picked")) ok("picked", "Names and descriptions follow the published rules");
  if (tools.length) ok("called", `${tools.length} tool(s) read: ${tools.map((t) => t.name).join(", ")}`);
  return all;
}

// Measured in claude.ai on 2026-12-22 by reading the page policy of an artifact. Apps change this without notice.
const SCRIPTS = /^https:\/\/(cdnjs\.cloudflare\.com|unpkg\.com|code\.jquery\.com|cdn\.tailwindcss\.com|cdn\.plot\.ly|cdn\.jsdelivr\.net\/(npm|pyodide)\/)/;
const FILE = /\.(mp3|wav|ogg|m4a|flac|mp4|webm|mov|glb|gltf|bin|obj|fbx|stl|json|csv|zip|pdf|png|jpe?g|webp|gif|svg|wasm|ttf|woff2?)$/i;
const PRIVATE = /^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^/]+\.(local|internal)\b)/i;

/** What one tool call returned, and whether each app can use it. Opens up to ten of the files. */
export async function judge(name, result) {
  const { all, fail, look, ok } = log();
  const strings = [];
  const walk = (x, depth = 0) => { if (typeof x === "string") strings.push(x); else if (x && typeof x === "object" && depth < 50) for (const v of Object.values(x)) walk(v, depth + 1); };
  walk(result.structuredContent ?? (Array.isArray(result.content) ? result.content : []).map((b) => b?.text ?? b?.resource?.text ?? b?.uri ?? ""));
  const text = strings.join("\n"), blocks = (Array.isArray(result.content) ? result.content : []).filter(Boolean);
  if (result.isError) { fail("worked", `The tool answered with an error: ${text.slice(0, 200)}`, "Agents often stop here. Say what to send instead."); return all; }
  const data = blocks.some((b) => b.data || b.resource?.blob);
  if (!text.trim() && !data) { look("worked", `${name} answered, but with nothing in it`, "Try a request that should find something. If it stays empty, say in words why."); return all; }
  ok("worked", `${name} answered (${Math.round(text.length / 1024)} KB of text)`);
  if (text.length > 100000) look("worked", "The answer is very long", "Agents may cut it off. Return less, or let them ask for more.");

  const urls = [...new Set([...text.matchAll(/https?:\/\/[^\s"'`<>\\)\]}]+/g)].map((m) => m[0].replace(/[.,;:]+$/, "")))];
  const pathOf = (u) => { try { return new URL(u).pathname; } catch { return ""; } };
  const files = urls.filter((u) => FILE.test(pathOf(u)));
  for (const u of urls.filter((u) => PRIVATE.test(u))) fail("worked", `Private address: ${u}`, "Nobody else can open it. Return a public https address.");

  // Do the files open at all? Ten is enough to see a pattern.
  const open = files.filter((u) => u.startsWith("https://") && !PRIVATE.test(u)).slice(0, 10);
  const dead = (await Promise.all(open.map(async (u) => {
    try {
      for (let at = u, hop = 0; hop < 4; hop++) {
        const r = await fetch(at, { headers: { range: "bytes=0-0" }, redirect: "manual", signal: AbortSignal.timeout(10000) }); await r.body?.cancel();
        if (r.status < 300 || r.status >= 400) return r.ok ? null : `${u} (HTTP ${r.status})`;
        at = new URL(r.headers.get("location") || "", at).href;
        if (!at.startsWith("https://") || PRIVATE.test(at)) return `${u} (redirects to an address nobody else can open)`;
      }
      return `${u} (redirects too often)`;
    } catch (e) { return `${u} (${e.message})`; }
  }))).filter(Boolean);
  if (dead.length) fail("worked", `${dead.length} of ${open.length} files do not open: ${dead[0]}`, "Fix the links first.");
  else if (open.length) ok("worked", `${open.length} of ${files.length} file links tried, all open`);

  // Ways that work where other sites are blocked.
  const inline = blocks.some((b) => ["image", "audio", "resource"].includes(b.type)) || /data:[a-z]+\/[\w.+-]+;base64,/i.test(text);
  const github = /git clone [^\n]*https:\/\/github\.com\//.test(text), packages = /\b(npm (i|install|pack)|npx|pip install|uvx?)\s/.test(text);
  const oneLine = urls.some((u) => /^https:\/\/(unpkg\.com|cdn\.jsdelivr\.net\/npm)\/.+\.m?js$/i.test(u));
  const claude = "Claude chats and artifacts block file links";

  if (!files.length) ok("worked", "It returns no file links that an app could block");
  else if (!dead.length) {
    if (inline) ok("worked", `${claude}, but the data is in the answer`);
    else if (github) ok("worked", `${claude}, but the answer says how to clone the files from GitHub, which is allowed there`);
    else if (oneLine || packages) look("worked", `${claude}. The answer names an npm or PyPI package, which is allowed there, but we cannot see whether it brings these files along`, "Make a small page from it in a Claude chat and open it.");
    else fail("worked", `${claude}, and the answer offers no other way`, "Also return the data itself, a public GitHub repository to clone, or an npm package (one that a script tag can load works without any tools). Say in the answer when to use it.");
    if (open.length) ok("worked", "Claude Code should be able to download them with the user's permission");
    else look("worked", "We tried none of the file links, because none starts with https://", "Return https addresses.");
    look("worked", "Codex has no network by default when it runs commands", "Name each file and say what it is, so the user can approve the download.");
  }
  const scripts = urls.filter((u) => /\.m?js$/i.test(pathOf(u)) && !SCRIPTS.test(u) && !PRIVATE.test(u));
  if (scripts.length) look("worked", `Scripts that Claude artifacts block: ${scripts[0]}`, "Allowed there: cdnjs, unpkg, and npm packages on jsDelivr.");
  return all;
}

/** Prints findings the way the command line shows them. Returns how many must be fixed. */
export function print(findings) {
  const label = { fail: "FAIL  ", look: "LOOK  ", ok: "ok    " };
  for (const f of findings) console.log(label[f.level] + f.text + (f.fix ? `\n      ${f.fix}` : ""));
  return findings.filter((f) => f.level === "fail").length;
}
