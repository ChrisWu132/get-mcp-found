# get-mcp-found

**Your MCP server is live, and AI agents never use it. This shows you why, and what to change.**

An agent has to find your server, pick it over the others, call it, and get back something that works. get-mcp-found tests each step with real Claude Code and Codex runs, and checks your tools against the published rules of the Claude and ChatGPT directories. We call this work [agent call optimization](https://anvolworks.com/agent-call-optimization).

Check a server now, with nothing to install except Node 20:

```bash
npx get-mcp-found check https://example.com/mcp
```

Prefer a browser? [Check it online](https://anvolworks.com/agent-check): free first look, no sign-up. Your agent can do the same through `https://anvolworks.com/agent-check/mcp`.

## Install as a skill

The skill does the whole job with your agent: it runs the tests, rewrites your names and descriptions from what agents really searched, and prepares each directory listing.

```bash
npx skills add ChrisWu132/get-mcp-found
```

Or as a Claude Code plugin:

```
/plugin install get-mcp-found --marketplace ChrisWu132/get-mcp-found
```

Then say: *"Nobody finds my MCP server. Here is the URL."*

## What you get

- **`trial.mjs`**: what agents search and pick for a job, with and without your server. Runs with your mail, files, browser and other connectors switched off.
- **`check.mjs`**: your live tools against the published rules of the Claude and ChatGPT directories.
- **`result.mjs`**: calls one of your tools and checks that what it returns can be used in Claude chats, Claude Code and Codex. Run on our own servers, it found two tools whose links were blocked in Claude chats.
- **`shelf.mjs`**: who already sits on the official registry for a word.
- **`report.mjs`**: a table of the results you can share.
- **Web search steps**: what to fix on your own site, because agents mostly find tools by plain web search.
- **Directory notes**: each route, its limits, and what only you can do, marked as read from the source or only reported.

It does not sign in for you, tick policy statements for you, or submit anything you have not approved.

## Online

[anvolworks.com/agent-check](https://anvolworks.com/agent-check) reads your server and shows how it does at each step, with the most urgent problem in full. To give your agent the same check:

```bash
claude mcp add --transport http mcp-server-check https://anvolworks.com/agent-check/mcp
```

The $29 report adds new text for your tools, a test of what they return and a daily check for 30 days. We also run the real jobs for you, or make the changes.

## Without an agent

```bash
npx get-mcp-found check https://example.com/mcp
npx get-mcp-found result https://example.com/mcp my_tool '{"query":"sofa"}'
npx get-mcp-found shelf 3d-model furniture
npx get-mcp-found trial trial.json --without
npx get-mcp-found report
```

`trial.json` is explained in [SKILL.md](skills/get-mcp-found/SKILL.md).

## Check every push in GitHub Actions

The build fails when your live server breaks a directory rule:

```yaml
- uses: ChrisWu132/get-mcp-found@v0.4.0
  with:
    url: https://example.com/mcp
    privacy: https://example.com/privacy
```

## What we saw with our own servers

Two agents, one run each, December 2026. Small numbers; run your own.

| Job | Without our server | With it |
|---|---|---|
| Real 3D models for a three.js room | 35 and 29 steps | 11 and 16 steps |
| Sound effects for a short video | 29 and 20 steps | 1 and 18 steps, and one agent still chose a rival |

The registry matches names only, so `real-3d-models` is found for "3d-model" and a clever brand name is not.

## Needs

Node 20 or newer. `trial.mjs` also needs the Claude Code or Codex command line, and uses your own allowance: one run per prompt per agent.

Made by Anvol, Inc. MIT license.
