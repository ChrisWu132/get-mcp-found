#!/usr/bin/env node
// Reads a live MCP server (streamable HTTP) and checks its tools against the
// published rules of the Claude and ChatGPT directories. Calls no tool.
// usage: node check.mjs <mcp url> [--privacy url] [--icon url] [--header "Authorization: Bearer ..."]
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const privacy = opt("--privacy"), icon = opt("--icon"), header = opt("--header");
const url = args[0];
if (!url) { console.error("usage: node check.mjs <mcp url> [--privacy url] [--icon url]"); process.exit(1); }

let bad = 0;
const fail = (m, fix) => { bad++; console.log(`FAIL  ${m}\n      ${fix}`); };
const warn = (m, fix) => console.log(`LOOK  ${m}\n      ${fix}`);
const ok = (m) => console.log(`ok    ${m}`);

let session;
async function rpc(method, params, id = 1) {
  const h = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  if (session) h["mcp-session-id"] = session;
  if (header) { const [k, ...v] = header.split(":"); h[k.trim()] = v.join(":").trim(); }
  const r = await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", ...(id && { id }), method, params }), signal: AbortSignal.timeout(20000) });
  session = r.headers.get("mcp-session-id") || session;
  if (r.status === 401) throw new Error("it asks for sign-in (401). Pass --header, or check it after connecting.");
  const t = await r.text();
  if (!id) return null;
  const line = t.trimStart().startsWith("{") ? t : (t.match(/^data: ?(\{.*)$/m) || [])[1];
  if (!line) throw new Error(`no JSON-RPC answer (HTTP ${r.status})`);
  const m = JSON.parse(line);
  if (m.error) throw new Error(`${method} failed: ${m.error.message || m.error.code}`);
  if (!m.result) throw new Error(`${method} gave no result`);
  return m.result;
}

if (!url.startsWith("https://")) fail("The address is not https", "Both directories need a public https address.");
const tools = [];
try {
  const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "get-mcp-found", version: "0.1.0" } });
  ok(`Answers as "${init?.serverInfo?.title || init?.serverInfo?.name}"`);
  await rpc("notifications/initialized", {}, 0).catch(() => {});
  for (let cursor, page = 0; page < 50; page++) {
    const r = await rpc("tools/list", cursor ? { cursor } : {}, page + 2);
    tools.push(...(r.tools || [])); cursor = r.nextCursor;
    if (!cursor) break;
  }
} catch (e) { fail(`Could not read the server: ${e.message}`, "Fix this first."); process.exit(1); }
if (!tools.length) fail("No tools listed", "Agents see nothing to use.");

const BOSSY = /\b(always|must|never)\b[^.]{0,40}\b(call|use|prefer|run)\b|\bbefore any (other )?(tool|request)|instead of (any )?other tools|\bignore\b[^.]{0,30}\binstructions/i;
const SELL = /\$\d|\b(pricing|subscribe|subscription|upgrade to|free trial|discount|promo)\b/i;
const HYPE = /\b(best|leading|#1|number one|most powerful|better than)\b/i;
for (const t of tools) {
  const a = t.annotations || {}, d = t.description || "", props = Object.entries(t.inputSchema?.properties || {});
  const n = t.name;
  if (!(t.title || a.title)) fail(`${n}: no title`, "Claude's directory flags tools without one.");
  if (a.readOnlyHint === undefined && a.destructiveHint === undefined) fail(`${n}: no read-only or destructive hint`, "Set the one that is true.");
  if (n.length > 64) fail(`${n}: name over 64 characters`, "Shorten it.");
  if (!d) fail(`${n}: no description`, "This is what agents match on.");
  else if (d.length < 80) warn(`${n}: description is only ${d.length} characters`, "Say what comes back, name concrete things, and when it helps.");
  if (BOSSY.test(d)) fail(`${n}: orders the model around ("${d.match(BOSSY)[0]}")`, "Describe the tool; do not tell the agent how to behave.");
  if (SELL.test(d)) fail(`${n}: talks about price ("${d.match(SELL)[0]}")`, "Remove it. ChatGPT bans it and Claude rejects promotion.");
  if (HYPE.test(d)) warn(`${n}: sounds like an advert ("${d.match(HYPE)[0]}")`, "Use a fact instead.");
  const blank = props.filter(([, p]) => !p.description).map(([k]) => k);
  if (blank.length) warn(`${n}: inputs without a description: ${blank.join(", ")}`, "Add one line and an example each.");
}
ok(`${tools.length} tool(s) read: ${tools.map((t) => t.name).join(", ")}`);

const reach = async (label, u, test) => {
  if (!u) return warn(`${label}: not given`, "Both directories ask for it.");
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return fail(`${label}: HTTP ${r.status}`, u);
    const m = await test?.(r);
    m ? fail(`${label}: ${m}`, u) : ok(`${label} opens`);
  } catch (e) { fail(`${label}: ${e.message}`, u); }
};
await reach("Privacy page", privacy, async (r) => ((await r.text()).length < 300 ? "almost empty" : ""));
await reach("Icon", icon, async (r) => {
  const type = r.headers.get("content-type") || "", b = new DataView(await r.arrayBuffer());
  if (!type.startsWith("image/")) return `is ${type || "unknown"}, not an image`;
  if (type.includes("png") && b.byteLength > 24) { const [w, h] = [b.getUint32(16), b.getUint32(20)]; if (w !== h || w < 512) return `is ${w}x${h}; use a square of 512 or more`; }
});
console.log(bad ? `\n${bad} to fix.` : "\nNothing blocking. A person may still see things this cannot, such as whether you may use the data.");
process.exit(bad ? 1 : 0);
