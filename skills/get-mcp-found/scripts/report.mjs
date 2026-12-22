#!/usr/bin/env node
// Turns the files trial.mjs wrote into a Markdown table.
// usage: node report.mjs [trial-results]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2] || "trial-results";
const runs = ["without", "with"].flatMap((mode) => {
  const dir = join(root, mode);
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ mode, ...JSON.parse(readFileSync(join(dir, f), "utf8")) })) : [];
});
if (!runs.length) { console.error(`No results in ${root}. Run trial first.`); process.exit(1); }
const cell = (s) => String(s).replace(/\|/g, "/").replace(/\s+/g, " ").trim();
// Which sites the answer sends people to, most linked first.
const sites = (text) => {
  const n = {};
  for (const m of (text || "").matchAll(/https?:\/\/(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/gi)) n[m[1].toLowerCase()] = (n[m[1].toLowerCase()] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s]) => s);
};
for (const prompt of new Set(runs.map((r) => r.prompt))) {
  const mine = runs.filter((r) => r.prompt === prompt);
  console.log(`\n### ${cell(prompt || "Unknown prompt").slice(0, 220)}\n`);
  console.log("| Agent | Your server | Searched the web | Called yours | Steps | Links in the answer |\n|---|---|---|---|---|---|");
  for (const r of mine) {
    if (r.error || !r.answer) { console.log(`| ${r.agent} | ${r.mode === "with" ? "connected" : "not connected"} | did not finish | | | |`); continue; }
    const count = (k) => r.steps.filter((s) => s[0] === k).length;
    console.log(`| ${r.agent} | ${r.mode === "with" ? "connected" : "not connected"} | ${count("web") || "no"} | ${r.mode === "with" ? (count("ours") ? "yes" : "no") : ""} | ${r.steps.length} | ${sites(r.answer).join(", ") || "none"} |`);
  }
}
console.log(`\n${runs.length} runs. One run per agent is an anecdote: repeat before you decide anything big. A link is not always a recommendation, so read the answers.`);
