#!/usr/bin/env node
// Reads a live MCP server (streamable HTTP) and checks its tools against the
// published rules of the Claude and ChatGPT directories. Calls no tool.
// usage: node check.mjs <mcp url> [--privacy url] [--icon url] [--header "Authorization: Bearer ..."]
import { connect } from "./mcp.mjs";
import { listTools, rules, print } from "./core.mjs";

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const privacy = opt("--privacy"), icon = opt("--icon"), header = opt("--header");
const url = args[0];
if (!url) { console.error("usage: node check.mjs <mcp url> [--privacy url] [--icon url]"); process.exit(1); }

let bad = 0;
const fail = (m, fix) => { bad++; console.log(`FAIL  ${m}\n      ${fix}`); };
const warn = (m, fix) => console.log(`LOOK  ${m}\n      ${fix}`);
const ok = (m) => console.log(`ok    ${m}`);

const { rpc, start } = connect(url, header);

if (!url.startsWith("https://")) fail("The address is not https", "Both directories need a public https address.");
try {
  const init = await start();
  ok(`Answers as "${init?.serverInfo?.title || init?.serverInfo?.name}"`);
  bad += print(rules(await listTools(rpc), init?.instructions ?? ""));
} catch (e) { fail(`Could not read the server: ${e.message}`, "Fix this first."); process.exit(1); }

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
