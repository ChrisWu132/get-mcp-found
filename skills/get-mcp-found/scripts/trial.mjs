#!/usr/bin/env node
// Gives real jobs to Claude Code and Codex and records whether they look for a
// tool, what they search and what they choose.
// usage: node trial.mjs trial.json --without | --with   [--agents claude,codex]
// Each prompt costs one run per agent from the user's own allowance.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const cfg = JSON.parse(readFileSync(argv[0], "utf8"));
const withTool = argv.includes("--with");
if (withTool === argv.includes("--without")) { console.error("Choose --with or --without."); process.exit(1); }
const ai = argv.indexOf("--agents");
const agents = (ai >= 0 ? argv[ai + 1] : "claude,codex").split(",").filter((a) => ["claude", "codex"].includes(a));
const prompts = cfg.prompts || [];
if (!prompts.length || prompts.length * agents.length > 12) { console.error("Use 1 to 12 runs at a time."); process.exit(1); }
if (withTool && !/^https:\/\//.test(cfg.url || "")) { console.error("--with needs a public https url in the config."); process.exit(1); }
const name = (cfg.name || "tool").replace(/[^a-zA-Z0-9_-]/g, "-");

// The test must not touch the user's mail, files, browser or other connectors,
// so both agents run without them: web search only, no shell.
const CODEX_OFF = ["apps", "plugins", "remote_plugin", "browser_use", "browser_use_external", "computer_use", "in_app_browser", "in_app_local_automation", "shell_tool", "unified_exec"].flatMap((f) => ["--disable", f]);
const command = {
  claude: (p) => ["claude", ["-p", p, "--setting-sources", "", "--strict-mcp-config", ...(withTool ? ["--mcp-config", JSON.stringify({ mcpServers: { [name]: { type: "http", url: cfg.url } } })] : []),
    "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--tools", "WebSearch,WebFetch", "--allowedTools", `WebSearch,WebFetch${withTool ? `,mcp__${name}` : ""}`]],
  codex: (p, dir) => ["codex", ["exec", "--sandbox", "read-only", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check", "--json", ...CODEX_OFF, "-c", 'web_search="live"',
    ...(withTool ? ["-c", `mcp_servers.${name.replace(/-/g, "_")}.url="${cfg.url}"`] : []), "-C", dir, p]],
};

const out = join(process.cwd(), "trial-results", withTool ? "with" : "without");
mkdirSync(out, { recursive: true });

function run(agent, prompt, n) {
  const dir = mkdtempSync(join(tmpdir(), "trial-"));
  const [cmd, args] = command[agent](prompt, dir);
  return new Promise((done) => {
    let text = "", err = "";
    const p = spawn(cmd, args, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => p.kill(), 240000);
    p.stdout.on("data", (d) => (text += d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", (e) => { clearTimeout(timer); done({ agent, n, error: e.message }); });
    p.on("close", (code) => {
      clearTimeout(timer);
      const steps = []; let answer = "";
      for (const line of text.split("\n")) {
        let x; try { x = JSON.parse(line); } catch { continue; }
        if (x.type === "assistant") for (const b of x.message.content) if (b.type === "tool_use") steps.push([b.name.startsWith("mcp__") ? "ours" : "web", b.input.query || b.input.url || JSON.stringify(b.input)]);
        if (x.type === "result") answer = x.result || "";
        if (x.type === "item.completed") {
          const it = x.item;
          if (it.type === "agent_message") answer = it.text;
          if (it.type === "web_search") steps.push(["web", it.query || ""]);
          if (it.type === "mcp_tool_call") steps.push(["ours", JSON.stringify(it.arguments)]);
          if (it.type === "command_execution") steps.push(["shell", it.command]);
        }
      }
      const result = { agent, n, prompt, code, steps, answer, ...(code && { error: err.slice(-300) }) };
      writeFileSync(join(out, `${agent}-${createHash("sha256").update(prompt).digest("hex").slice(0, 10)}.json`), JSON.stringify(result, null, 1));
      done(result);
    });
  });
}

const jobs = prompts.flatMap((p, i) => agents.map((a) => [a, p, i + 1]));
const results = [];
const worker = async () => { for (let j; (j = jobs.shift()); ) results.push(await run(...j)); };
await Promise.all(Array.from({ length: 4 }, worker));

results.sort((a, b) => a.n - b.n || a.agent.localeCompare(b.agent));
for (const r of results) {
  const web = (r.steps || []).filter((s) => s[0] === "web"), ours = (r.steps || []).filter((s) => s[0] === "ours");
  console.log(`\n## prompt ${r.n}, ${r.agent}${r.error ? ` (problem: ${r.error.trim().slice(0, 200)})` : ""}`);
  console.log(`looked on the web: ${web.length ? `yes, ${web.length} times` : "no"}${withTool ? ` | called ours: ${ours.length ? "yes" : "no"}` : ""} | steps: ${(r.steps || []).length}`);
  const words = [...new Set(web.map((s) => s[1]).filter((q) => q && !/^https?:/.test(q)))];
  if (words.length) console.log(`searched: ${words.slice(0, 8).join(" | ")}`);
  const sites = {};
  for (const m of (r.answer || "").matchAll(/https?:\/\/(?:www\.)?([a-z0-9.-]+)/gi)) sites[m[1]] = (sites[m[1]] || 0) + 1;
  console.log(`sites in the answer: ${Object.keys(sites).slice(0, 8).join(", ") || "none"}`);
}
console.log(`\nFull answers: ${out}. Read them: a tool can be called and still not be recommended.`);
