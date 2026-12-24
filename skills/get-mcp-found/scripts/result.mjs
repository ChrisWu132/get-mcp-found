#!/usr/bin/env node
// Calls one of your tools for real, then checks whether what it returned can be used in each app.
// A call can succeed and still give the user nothing: Claude artifacts, for example, block audio and models from other sites.
// usage: node result.mjs <mcp url> <tool> '<arguments as JSON>' [--header "Authorization: Bearer ..."]
import { connect } from "./mcp.mjs";
import { judge, listTools, print } from "./core.mjs";

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const header = opt("--header"), [url, name, json = "{}"] = args;
const stop = (m) => { console.error(m); process.exit(1); };
if (!url || !name) stop(`usage: node result.mjs <mcp url> <tool> '{"argument":"value"}'`);
let input; try { input = JSON.parse(json); } catch { stop("The arguments are not valid JSON."); }

let result;
try {
  const { rpc, start } = connect(url, header);
  await start();
  const tools = await listTools(rpc), tool = tools.find((t) => t.name === name);
  if (!tool) stop(`No tool called ${name}. There are: ${tools.map((t) => t.name).join(", ")}`);
  if (tool.annotations?.readOnlyHint !== true && !args.includes("--yes")) stop(`${name} is not marked read-only, so calling it may change something. Add --yes if that is fine.`);
  result = await rpc("tools/call", { name, arguments: input }, 60);
} catch (e) { stop(`FAIL  ${e.message}`); }

const bad = print(await judge(name, result));
console.log(`\n${bad ? `${bad} to fix.` : "Nothing blocked."} This reads one answer. It cannot see or hear the finished work, so do one full job in each app and open the result yourself.\nLimits of claude.ai measured on December 22, 2026.`);
process.exit(bad ? 1 : 0);
