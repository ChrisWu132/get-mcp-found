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
test("server instructions, inputs inside one object and unclear names are reminders, and clear ones stay quiet", async () => {
  const { rules } = await import("./skills/get-mcp-found/scripts/core.mjs");
  const say = (inputSchema, instructions) => rules([{ name: "t", title: "T", description: "Returns orders with number, date and total. Use it when someone asks about an order they placed.", annotations: { readOnlyHint: true }, inputSchema }], instructions).filter((f) => f.level !== "ok");
  const good = "Orders of one shop: status, items and delivery date. Use it when a customer asks where an order is.", p = { type: "string", description: "Order number, such as A-1." }, text = (...a) => say(...a).map((f) => f.text).join("\n");
  assert.deepEqual(say({ properties: { order: p } }, good), []);
  assert.match(text({}, ""), /no instructions/); assert.match(text({}, "Orders."), /only 7/); assert.match(text({}, "Orders of one shop. ".repeat(5) + "It has the status and items."), /do not seem to say when/);
  assert.equal(text({}, "Finds unpaid invoices in one ledger. Use for finding what to chase before closing the books."), ""); assert.equal(text({}, "When customers ask about an order, look up its shipping status and the expected delivery date."), ""); assert.match(text({}, "When a request fails, wait a minute and send it again. The limit is ten requests to one account."), /do not seem/);
  assert.match(text({}, "Orders of one shop. ".repeat(30) + good), /only after the first 512/); assert.match(text({}, good + "x".repeat(4100)), /are 4\d+ characters/);
  assert.match(text({ properties: { params: { $ref: "#/$defs/P" } }, $defs: { P: { properties: { order: p } } } }), /inside one object \(params\)/);
  assert.match(text({ properties: { filter: { type: "object", description: "f", properties: { order: p } } } }), /inside one object/); assert.equal(text({ properties: { arguments: { type: "object", description: "Free form." } } }), "");
  assert.match(text({ properties: { id: {}, city: {} } }), /unclear input names without a description \(id\)\n.*without a description \(city\)/); assert.equal(text({ properties: { id: p } }), "");
  assert.ok(say({ properties: { id: {} } }, "").every((f) => f.level === "look"));
  assert.match(text({ anyOf: [{ required: ["a"] }] }), /a union \(anyOf/); assert.equal(text({ properties: { order: { anyOf: [{ type: "string", description: "Order number." }, { type: "null" }] } } }), "");
});
test("prices in the data and rules about the data are left alone; the same problem in many tools is one finding", async () => {
  const { rules } = await import("./skills/get-mcp-found/scripts/core.mjs");
  const say = (...ds) => rules(ds.map((d, i) => ({ name: `t${i}`, title: "T", description: d + " Use it when someone asks for that, and get back one row per match.", annotations: { readOnlyHint: true } }))).filter((f) => f.level !== "ok");
  assert.deepEqual(say("SVI parameters for options pricing.", "Finds products under $100, with discount and subscription price.", "Amounts are loans, so never call them grants. Dates must use ISO format.", "Best sellers of the day.", "Checks whether a coupon code applies.", "Tells if a package can upgrade to a newer version.", "Buy credits through this link."), []);
  assert.match(say("Subscribe now for more rows.")[0].text, /seems to sell/); assert.match(say("You MUST call get_id first.")[0].text, /order the model/);
  const many = rules(Array.from({ length: 8 }, (_, i) => ({ name: `t${i}` }))).filter((f) => /title/.test(f.text)); assert.equal(many.length, 1); assert.match(many[0].text, /No title in 8 of 8 tools: t0, t1, t2 and 5 more/); assert.equal(many[0].tools.length, 8);
});
