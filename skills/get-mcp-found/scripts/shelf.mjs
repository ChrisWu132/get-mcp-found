#!/usr/bin/env node
// Who already sits on the official MCP registry for these words?
// usage: node shelf.mjs [--me io.github.you/name] word [word...]
const args = process.argv.slice(2);
const i = args.indexOf("--me");
const me = i >= 0 ? args.splice(i, 2)[1] : null;
const words = args.filter((w) => w.length >= 3);
if (!words.length) { console.error("Give at least one word of 3 or more letters."); process.exit(1); }

async function search(word) {
  const all = new Map();
  let cursor = "";
  for (let page = 0; page < 5; page++) {
    const u = new URL("https://registry.modelcontextprotocol.io/v0/servers");
    u.search = new URLSearchParams({ version: "latest", limit: "100", search: word, ...(cursor && { cursor }) });
    const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`registry answered ${r.status}`);
    const d = await r.json();
    for (const { server } of d.servers || []) all.set(server.name, server.description);
    cursor = d.metadata?.nextCursor;
    if (!cursor) return { all, more: false };
  }
  return { all, more: true };
}

for (const word of words) {
  try {
    const { all, more } = await search(word);
    const names = [...all.keys()];
    const at = me ? names.indexOf(me) + 1 : 0;
    console.log(`\n${word}: ${names.length}${more ? "+" : ""} servers${me ? (at ? `, yours is number ${at}` : ", yours is not here") : ""}`);
    for (const n of names.slice(0, 8)) console.log(`  ${n}: ${(all.get(n) || "").slice(0, 90)}`);
  } catch (e) { console.log(`\n${word}: could not check (${e.message})`); }
}
console.log("\nNames only, and many hits are unrelated. Read them before calling a word crowded. The Claude and ChatGPT directories are separate: check them in the app.");
