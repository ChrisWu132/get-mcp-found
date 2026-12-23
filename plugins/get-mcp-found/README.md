# Get MCP Found

Tests whether AI agents find and pick your MCP server or agent tool, then helps fix its name, descriptions, listings and web pages.

Ask: "Nobody finds my MCP server. Here is the URL."

It runs `npx get-mcp-found` on your computer, so it needs Node 20. The agent trials use your own Claude Code and Codex allowance, and it says how many runs before it starts.

## What leaves your computer

- Agent trials send your test prompts to Claude and to OpenAI Codex, under your own accounts. The agents search the web while they work.
- `check` opens your server, privacy page and icon. `result` calls the one tool you name on your server and opens the files it returns. `shelf` sends your search words to the official MCP registry.
- Nothing is sent to us.

Made by Anvol, Inc. MIT license. Source: https://github.com/ChrisWu132/get-mcp-found
