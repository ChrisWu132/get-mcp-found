// The checks themselves, without printing: used by check.mjs, result.mjs and the free check on anvolworks.com/agent-check.
// Every finding is { gate, level: "fail" | "look" | "ok", text, fix, weight }. Gates: found, picked, called, worked.
// The same problem in several tools is one finding, with all their names in `tools`.
// weight says what to fix first: how much it costs the owner, and how sure we are. The free check shows only the heaviest.
// Orders about which tool to call. Rules about the data ("dates must use ISO", "never call these grants") are fine.
const BOSSY = /\b(always|must)\b[^.:;]{0,40}\b(?<!your )(call|prefer|run)\b|\b(always|must) use (this|it|\w+_\w+)\b|\bbefore any (other )?(tool|request)|instead of (any )?other tools|\bignore\b[^.]{0,30}\binstructions/i;
// Selling the owner's own plan. A price in the tool's data or in an example is fine, so doubtful cases stay quiet.
const SELL = /\b(subscribe (now|today)|upgrade (now|today)|upgrade to (pro|premium|paid|plus|enterprise|unlock|(a|our) (paid|pro|premium)\b)|start (a|your) free trial|(see|visit) our pricing)\b/i;
const WHEN = /\b(use|useful|helpful|ideal|designed|meant|reach for|choose)\b[^.]{0,200}\b(when|whenever|for|to|if|before|while)\b|\bbefore you\b|\bfor (anyone|people|users|agents|developers|teams) (who|that)\b|\bwhen(ever)? (you|someone|anyone|people|users?|a user|the user|asked)\b|\bwhen(ever)? [^.]{0,40}\b(asks?|needs?|wants?)\b/i;
const VAGUE = /^(.|ids?|data|input|val|values?|params?|args?|opts?|options?|payload|body|obj|object|items?|info|config|str|field)$/i;
const HYPE = /\bnumber one (tool|api|choice|mcp)\b|\bmost (powerful|advanced|trusted)\b|\bbest-in-class\b|\bworld'?s (best|leading)\b|\bthe best (tool|api|mcp|server|choice|way)\b|\bbetter than (any|other|all)\b/i;

const log = () => {
  const all = [], add = (level) => (gate, text, fix, weight = level === "fail" ? 50 : 10) => all.push({ gate, level, text, ...(fix && { fix }), ...(level !== "ok" && { weight }) });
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

/** The server's own instructions. Claude Code shows them, with the tool names, before any description; Codex searches them too. No directory asks for them, so these are reminders. */
export function intro(text) {
  const { all, look, ok } = log(), t = typeof text === "string" ? text.trim() : "", at = t.search(WHEN), fix = "Say what the server covers, when to use it and what it can do, in the first 512 characters.";
  if (!t) look("picked", "The server sends no instructions", `Claude Code shows them before any tool description, and Codex searches them. ${fix}`, 60);
  else if (t.length < 80) look("picked", `Server instructions are only ${t.length} characters`, fix, 45);
  else if (at < 0 && /\b(the|and|to|for)\b/i.test(t)) look("picked", "Server instructions do not seem to say when to use the server", fix, 40);
  else if (at >= 512) look("picked", "Server instructions say when to use the server only after the first 512 characters", "Codex relies most on the first 512. Move it up.", 38);
  if (t.length > 4096) look("picked", `Server instructions are ${t.length} characters`, "Claude Code cuts them off after 4,096. Shorten them.", 58);
  if (!all.length) ok("picked", "Server instructions are there and seem to say when to use the server. Check yourself that they also say what it covers");
  return all;
}

/** Tools against the published rules of the Claude and ChatGPT directories, and against what agents match on. */
export function rules(tools, instructions) {
  const { all, fail, look, ok } = log(), kinds = new Map();
  if (!tools.length) fail("called", "No tools listed", "Agents see nothing to use.", 100);
  if (tools.broken) fail("called", `${tools.broken} entries in the tool list have no name`, "Apps may reject the whole list.", 85);
  for (const t of tools) {
    const a = t.annotations || {}, d = typeof t.description === "string" ? t.description : "", schema = t.inputSchema || {}, props = Object.entries(schema.properties || {}), n = t.name;
    const found = (add, gate, weight, what, fix, detail) => { const k = kinds.get(what) || { add, gate, weight, fix, tools: [] }; k.tools.push(detail ? `${n} (${detail})` : n); k.one = `${n}: ${what}${detail ? ` (${detail})` : ""}`; kinds.set(what, k); };
    const union = ["anyOf", "oneOf", "allOf"].find((k) => Array.isArray(schema[k]));
    if (union) found(fail, "called", 90, "a union (anyOf, oneOf or allOf) at the top level of the input schema", "The Claude API does not accept these there. Claude Code rewrites the schema first, and skips the tool when it cannot. Use one plain object, say in the description which inputs go together, and check that on the server.", union);
    if (!d) found(fail, "picked", 80, "no description", "Agents read it to decide whether the tool fits the job.");
    if (n.length > 64) found(fail, "called", 75, "name over 64 characters", "Shorten it.");
    if (a.readOnlyHint === undefined && a.destructiveHint === undefined) found(fail, "called", 68, "no read-only or destructive hint", "Claude's directory asks every tool for one. Set the one that is true.");
    if (!(t.title || a.title)) found(fail, "picked", 65, "no title", "Claude's directory asks every tool for one.");
    if (BOSSY.test(d)) found(look, "picked", 35, "may order the model around", "Claude's directory rejects descriptions that tell the agent how to behave. Say what the tool does instead.", `"${d.match(BOSSY)[0]}"`);
    if (SELL.test(d)) found(look, "picked", 34, "seems to sell a plan", "Remove it if it does. ChatGPT bans that and Claude rejects promotion.", `"${d.match(SELL)[0]}"`);
    // An input counts as explained when its own schema, the schema it points to, or the tool's description says something about it.
    const deref = (p) => { const m = typeof p?.$ref === "string" && p.$ref.match(/^#\/(\$defs|definitions)\/([^/]+)$/); return m ? schema[m[1]]?.[m[2]] : p; }, words = new Set(d.match(/[\w-]+/g));
    const told = (p) => [p, deref(p), ...[p?.anyOf, p?.oneOf, p?.allOf].flatMap((l) => (Array.isArray(l) ? l.map(deref) : []))].some((x) => x?.description);
    const none = props.filter(([k, p]) => !told(p) && !words.has(k)).map(([k]) => k), vague = none.filter((k) => VAGUE.test(k)), blank = none.filter((k) => !VAGUE.test(k));
    if (vague.length) found(look, "called", 42, "unclear input names without a description", "Name what goes in, such as order_number, and add one line and an example.", vague.join(", "));
    const inner = props.length === 1 ? Object.keys(deref(props[0][1])?.properties || {}) : [];
    if (inner.length) found(look, "called", 50, "all inputs sit inside one object", "Put them at the top level. Agents fill in flat inputs more reliably.", props[0][0]);
    if (blank.length) found(look, "called", 30, "inputs without a description", "Add one line and an example each.", blank.join(", "));
    if (d && d.length < 80) found(look, "picked", 25, "description under 80 characters", "Say what comes back, name concrete things, and when it helps.");
    if (HYPE.test(d)) found(look, "picked", 5, "may sound like an advert", "If so, use a fact instead.", `"${d.match(HYPE)[0]}"`);
  }
  for (const [what, { add, gate, weight, fix, one, tools: names }] of kinds) {
    const some = names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");
    add(gate, names.length === 1 ? one : `${what[0].toUpperCase() + what.slice(1)} in ${names.length} of ${tools.length} tools: ${some}`, fix, weight);
    if (names.length > 3) all.at(-1).tools = names;
  }
  if (tools.length && !all.some((f) => f.gate === "picked")) ok("picked", "Names and descriptions follow the published rules");
  if (instructions !== undefined) all.push(...intro(instructions));
  if (tools.length) ok("called", `${tools.length} tool(s) read: ${tools.slice(0, 20).map((t) => t.name).join(", ")}${tools.length > 20 ? ` and ${tools.length - 20} more` : ""}`);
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
  for (const f of findings) console.log(label[f.level] + f.text + (f.fix ? `\n      ${f.fix}` : "") + (f.tools ? `\n      All: ${f.tools.join(", ")}` : ""));
  return findings.filter((f) => f.level === "fail").length;
}
