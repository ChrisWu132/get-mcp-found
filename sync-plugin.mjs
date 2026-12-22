// Run by `npm version`: copies the skill into the text-only plugin that the Claude directory lists, and sets every version.
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const name = "get-mcp-found", plugin = `plugins/${name}`;
rmSync(`${plugin}/skills`, { recursive: true, force: true });
cpSync(`skills/${name}`, `${plugin}/skills/${name}`, { recursive: true, filter: (p) => !p.includes("scripts") });
cpSync("LICENSE", `${plugin}/LICENSE`);
const { version } = JSON.parse(readFileSync("package.json"));
for (const p of [`${plugin}/.claude-plugin/plugin.json`]) writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p)), version }, null, 2) + "\n");
