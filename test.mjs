import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";

let called = 0;
const answers = { links: "https://cdn.jsdelivr.net/npm/game-sound-effects@0.2.3/package.json", clone: "https://cdn.jsdelivr.net/npm/game-sound-effects@0.2.3/package.json or git clone https://github.com/a/b", script: 'https://cdn.jsdelivr.net/npm/game-sound-effects@0.2.3/package.json or <script src="https://cdn.jsdelivr.net/npm/a@1/a.js"></script>', words: "just words" };
const server = createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const { id, method, params } = JSON.parse(body); if (id === undefined) return res.writeHead(202).end();
  const tool = (name, readOnlyHint) => ({ name, annotations: { readOnlyHint } });
  if (method === "tools/call") called++;
  const result = method === "tools/list" ? { tools: [...Object.keys(answers).map((n) => tool(n, true)), tool("write", false)] } : method === "tools/call" ? { content: [{ type: "text", text: answers[params.name] || "saved" }] } : { serverInfo: { name: "fake" } };
  res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const run = (...args) => new Promise((done) => {
  const p = spawn(process.execPath, ["cli.mjs", "result", `http://127.0.0.1:${server.address().port}/mcp`, ...args]); let out = "";
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d)); p.on("close", () => done(out));
});

test("a tool that may change something is not called without --yes", async () => {
  assert.match(await run("write"), /not marked read-only/); assert.equal(called, 0);
  assert.match(await run("write", "{}", "--yes"), /answered/); assert.equal(called, 1);
});
test("plain file links fail for Claude chats, a GitHub route or plain words pass, an npm script is to be tried", async () => {
  assert.match(await run("links"), /FAIL {2}.*(files do not open|offers no other way)/);
  assert.match(await run("clone"), /ok {4}.*clone the files from GitHub/);
  assert.match(await run("script"), /LOOK {2}.*npm or PyPI package/);
  assert.match(await run("words"), /no file links/);
});
test.after(() => server.close());
