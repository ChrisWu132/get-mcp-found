# Where to list an MCP server

Rules change without notice. Open the linked page before submitting. "Official" means we read the directory's own page on 2026-12-22. "Reported" means other publishers say so and we have not confirmed it.

## Do these first

### Official MCP registry
- Route: `server.json` plus the `mcp-publisher` tool. In GitHub Actions it signs in by itself (`login github-oidc`, needs `id-token: write`). No form. Official: https://github.com/modelcontextprotocol/registry/tree/main/docs
- Limits: description 100 characters. A published version cannot be edited; publish a new version instead.
- Search matches names only. `io.github.<you>/<task-words>` works with a GitHub login; `com.yourdomain/...` needs a DNS or HTTP proof.
- Remote servers only need `remotes`; no package.
- Reported: Glama, PulseMCP and GitHub's gallery copy from it.

### Claude connectors directory
- Route: https://claude.ai/directory/manage, Submit new, MCP connector. Needs a paid Claude plan. Official: https://claude.com/docs/connectors/building/submission.md
- Fields: name (100), one-liner (200), description (2,000), 1 to 5 categories, documentation URL, privacy policy URL, support contact, icon, use cases, company name and site, how users sign in, who owns the data source.
- Every tool needs a title and a read-only or destructive hint.
- The page address (slug) is permanent.
- Not accepted: generating images, video or audio with AI models; moving money or crypto; descriptions that order the model around or promote things.
- Seven policy statements. The user must make them.
- After the automatic scan it is approved as a Community connector by default. Someone still has to press Publish.
- Local servers go in as a plugin instead.

### ChatGPT and Codex plugins
- Route: https://platform.openai.com/plugins, upload a ZIP. Official: https://developers.openai.com/plugins/deploy/submission.md
- Needs a verified person or company, a domain proof file, 5 positive and 3 negative test cases, a video walkthrough and release notes. People review it.
- Not allowed inside the plugin: selling subscriptions, credits or other digital goods, showing plans, or pushing upgrades. Official: https://developers.openai.com/plugins/plugin-guidelines.md
- Not approved: plugins that mainly pass requests through to somebody else's service.

## Then these

| Directory | Route | Source |
|---|---|---|
| Public GitHub repo | Task words in the description, 5 to 10 topics, README with the connect command near the top | Our practice |
| Glama | Connector page appears from the registry; claim it with `/.well-known/glama.json` | Reported |
| awesome-remote-mcp-servers | Pull request. For hosted servers with nothing to install. Reported: needs a healthy Glama connector page | https://github.com/punkpeye/awesome-remote-mcp-servers |
| awesome-mcp-servers | Pull request. Only for servers people install; must link back to the Glama listing | Official: its CONTRIBUTING.md |
| Smithery | Closed to new servers since 2026-10-31 | Official: smithery.ai/future |
| PulseMCP | Not taking submissions (notice of 2026-09-03); copies the registry when it reopens | Official: pulsemcp.com/submit |
| mcpservers.org | Web form at mcpservers.org/submit | Page is live, fields not checked |
| Cursor | cursor.com/marketplace/publish, needs an open repo with a plugin file | Reported |
| mcp.so | $69 or $99. Ask the user before paying anything | Official: mcp.so/submit |

## Existing tools for this step

- mcplane (MIT, https://github.com/stevysmith/mcplane) checks and prepares listings for about a dozen stores. It is a third-party program: let the user decide whether to run it.
- Without it, `listing.md` plus the forms above is enough.
