#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HELP = `Get your MCP server found and picked by AI agents.

  get-mcp-found check <mcp url> [--privacy url] [--icon url]
      Your live tools against the rules of the Claude and ChatGPT directories.
  get-mcp-found result <mcp url> <tool> '{"argument":"value"}'
      Call one tool and check that what it returns works in Claude chats, Claude Code and Codex.
  get-mcp-found shelf [--me io.github.you/name] <word>...
      Who already sits on the official registry for a word.
  get-mcp-found trial <trial.json> --without | --with [--agents claude,codex]
      Give a real job to Claude Code and Codex; see what they search and pick.
      Uses your own allowance: one run per prompt per agent.
  get-mcp-found report [trial-results folder]
      Turn trial results into a table you can share.`;
const [command, ...args] = process.argv.slice(2);
if (!command || command === "--help" || command === "-h") { console.log(HELP); process.exit(0); }
if (!["check", "result", "shelf", "trial", "report"].includes(command)) { console.error(`Unknown command "${command}".\n\n${HELP}`); process.exit(1); }
const script = join(dirname(fileURLToPath(import.meta.url)), "skills/get-mcp-found/scripts", `${command}.mjs`);
process.exit(spawnSync(process.execPath, [script, ...args], { stdio: "inherit" }).status ?? 1);
