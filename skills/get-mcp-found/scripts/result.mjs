#!/usr/bin/env node
// Calls one of your tools for real, then checks whether what it returned can be used in each app.
// A call can succeed and still give the user nothing: Claude artifacts, for example, block audio and models from other sites.
// usage: node result.mjs <mcp url> <tool> '<arguments as JSON>' [--header "Authorization: Bearer ..."]
import { connect } from "./mcp.mjs";

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const header = opt("--header"), [url, name, json = "{}"] = args;
const stop = (m) => { console.error(m); process.exit(1); };
if (!url || !name) stop(`usage: node result.mjs <mcp url> <tool> '{"argument":"value"}'`);
let input; try { input = JSON.parse(json); } catch { stop("The arguments are not valid JSON."); }

// Measured in claude.ai on 2026-12-22 by reading the page policy of an artifact. Apps change this without notice.
const SCRIPTS = /^https:\/\/(cdnjs\.cloudflare\.com|unpkg\.com|code\.jquery\.com|cdn\.tailwindcss\.com|cdn\.plot\.ly|cdn\.jsdelivr\.net\/(npm|pyodide)\/)/;
const FILE = /\.(mp3|wav|ogg|m4a|flac|mp4|webm|mov|glb|gltf|bin|obj|fbx|stl|json|csv|zip|pdf|png|jpe?g|webp|gif|svg|wasm|ttf|woff2?)$/i;
const PRIVATE = /^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^/]+\.(local|internal)\b)/i;

let result;
try {
  const { rpc, start } = connect(url, header);
  await start();
  const { tools = [] } = await rpc("tools/list", {}, 2), tool = tools.find((t) => t.name === name);
  if (!tool) stop(`No tool called ${name}. There are: ${tools.map((t) => t.name).join(", ")}`);
  if (tool.annotations?.readOnlyHint !== true && !args.includes("--yes")) stop(`${name} is not marked read-only, so calling it may change something. Add --yes if that is fine.`);
  result = await rpc("tools/call", { name, arguments: input }, 3);
} catch (e) { stop(`FAIL  ${e.message}`); }

let bad = 0;
const fail = (m, fix) => { bad++; console.log(`FAIL  ${m}\n      ${fix}`); };
const look = (m, fix) => console.log(`LOOK  ${m}\n      ${fix}`);
const ok = (m) => console.log(`ok    ${m}`);

const strings = [];
const walk = (x) => { if (typeof x === "string") strings.push(x); else if (x && typeof x === "object") Object.values(x).forEach(walk); };
walk(result.structuredContent ?? (result.content || []).map((b) => b.text ?? b.resource?.text ?? b.uri ?? ""));
const text = strings.join("\n"), blocks = result.content || [];
if (result.isError) { fail(`The tool answered with an error: ${text.slice(0, 200)}`, "Agents often stop here. Say what to send instead."); process.exit(1); }
ok(`${name} answered (${Math.round(text.length / 1024)} KB of text)`);
if (text.length > 100000) look("The answer is very long", "Agents may cut it off. Return less, or let them ask for more.");

const urls = [...new Set([...text.matchAll(/https?:\/\/[^\s"'`<>\\)\]}]+/g)].map((m) => m[0].replace(/[.,;:]+$/, "")))];
const pathOf = (u) => { try { return new URL(u).pathname; } catch { return ""; } };
const files = urls.filter((u) => FILE.test(pathOf(u)));
for (const u of urls.filter((u) => PRIVATE.test(u))) fail(`Private address: ${u}`, "Nobody else can open it. Return a public https address.");

// Do the files open at all? Ten is enough to see a pattern.
const open = files.filter((u) => !PRIVATE.test(u)).slice(0, 10);
const dead = (await Promise.all(open.map(async (u) => {
  try { const r = await fetch(u, { headers: { range: "bytes=0-0" }, signal: AbortSignal.timeout(15000) }); await r.body?.cancel(); return r.ok ? null : `${u} (HTTP ${r.status})`; } catch (e) { return `${u} (${e.message})`; }
}))).filter(Boolean);
if (dead.length) fail(`${dead.length} of ${open.length} files do not open: ${dead[0]}`, "Fix the links first.");
else if (open.length) ok(`${open.length} of ${files.length} file links tried, all open`);

// Ways that work where other sites are blocked.
const inline = blocks.some((b) => ["image", "audio", "resource"].includes(b.type)) || /data:[a-z]+\/[\w.+-]+;base64,/i.test(text);
const github = /git clone [^\n]*https:\/\/github\.com\//.test(text), packages = /\b(npm (i|install|pack)|npx|pip install|uvx?)\s/.test(text);
const oneLine = urls.some((u) => /^https:\/\/(unpkg\.com|cdn\.jsdelivr\.net\/npm)\/.+\.m?js$/i.test(u));
const route = inline ? "the data is in the answer" : oneLine ? "a script from npm brings the files in" : github ? "it can be cloned from GitHub" : packages ? "it installs from npm or PyPI" : "";

console.log("\nCan the result be used in");
if (!files.length) ok("every app: it returns no files, so links are only for reading");
else {
  if (route) ok(`Claude chats and artifacts: file links are blocked there, but ${route}`);
  else fail("Claude chats and artifacts: the file links are blocked", "Also return a way in: the data itself, a public GitHub repository to clone, or an npm package (one that a script tag can load works without any tools). Say in the answer when to use it.");
  ok("Claude Code: it downloads with the user's permission");
  look("Codex: commands have no network by default", "Name each file and say what it is, so the user can approve the download.");
}
const scripts = urls.filter((u) => /\.m?js$/i.test(pathOf(u)) && !SCRIPTS.test(u) && !PRIVATE.test(u));
if (scripts.length) look(`Scripts that Claude artifacts block: ${scripts[0]}`, "Allowed there: cdnjs, unpkg, and npm packages on jsDelivr.");

console.log(`\n${bad ? `${bad} to fix.` : "Nothing blocked."} This reads one answer. It cannot see or hear the finished work, so do one full job in each app and open the result yourself.\nLimits of claude.ai measured on December 22, 2026.`);
process.exit(bad ? 1 : 0);
