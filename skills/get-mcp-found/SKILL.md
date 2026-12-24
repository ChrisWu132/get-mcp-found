---
name: get-mcp-found
description: Get an MCP server, connector or agent tool found and picked by AI agents, then listed on every directory that matters. Tests with real Claude Code and Codex runs whether agents go looking for this kind of tool, which words they search and what they pick instead; rewrites the name and descriptions from that evidence; prepares each directory listing and the web pages agents land on; then tests again. Use it whenever someone wants to publish, list, launch, promote or name an MCP server, says nobody uses or finds their MCP, asks where to submit it, asks about AEO for a tool, or wants Claude or ChatGPT to suggest it, even if they only say "launch my MCP".
---

# Get an MCP server found by agents

A listing does nothing if agents never look for that kind of tool, or look with other words. So measure first, then rewrite, then list, then measure again. Most guides start at the listing step.

What we learned from about 60 runs in December 2026 (small sample, so test your own case):

- Agents do not look when they believe they can do the job themselves. Carousels: 0 of 10 runs looked.
- They look when they need an account, real licensed files or a capability they lack, or when the user has rejected their home-made version. Real 3D models, sound effects and game art: every run looked.
- They then mostly use plain web search, not a tool directory.
- Being connected is not being chosen. One agent called our tool, then recommended a rival. Our links pointed to localhost and called some sounds "synthesized" when the user wanted real ones. With a public address and a different prompt it used ours; we cannot say which change did it.

## 1. Know the server

Ask for the server URL if you do not have it. Then run:

```bash
npx get-mcp-found check https://example.com/mcp --privacy https://example.com/privacy --icon https://example.com/icon.png
```

It reads the live tools and checks them against the published rules of the Claude and ChatGPT directories. Fix what fails before anything else: a rejected listing costs days.

Then check that a successful call gives the user something that works. Pick one read-only tool and arguments a real user would cause:

```bash
npx get-mcp-found result https://example.com/mcp get_3d_models '{"items":["sofa"]}'
```

It calls the tool once, opens the files it returns and says which app would block them. Claude chats and artifacts block files from other sites, so a tool that only returns links can look fine in the logs and still leave the user with nothing. This is where we lost our own first users' sound. For a tool that changes something, ask the user before adding `--yes`.

## 2. Test whether agents look for it

Write 2 or 3 prompts the way a real user would type them. Describe the job, never the tool or the word "MCP". Include one where the user is unhappy with the home-made result, because that is when agents go looking.

```json
{
  "name": "real-3d-models",
  "url": "https://example.com/mcp",
  "prompts": ["My three.js living room is all boxes and looks cheap. I want a real sofa and a plant I can use commercially."]
}
```

```bash
npx get-mcp-found trial trial.json --without
```

This spends the user's Claude and Codex allowance: one run per prompt per agent. Say how many runs you will start and get a yes first.

Read what it prints: did they search, with which words, and whom did they choose? Then decide:

| Result | What to do |
|---|---|
| They do it themselves | A listing will not help much. Narrow the promise to the part they do badly, and test again. Tell the user plainly if nothing works. |
| They search and pick a rival | Learn what won: the words, the licence line, the direct link. Go to step 3. |
| They search and give up | The best case. Your words in step 3 are their search words. |

## 3. See the shelf, then choose words

```bash
npx get-mcp-found shelf --me io.github.you/your-server 3d-model gltf furniture
```

The official MCP registry matches the search text against server **names only**. A server called `acme/kit` cannot be found by what it does. So:

- **Name**: the job in the words agents searched, such as `real-3d-models`. Pick words that are searched and not crowded.
- **Server instructions** (`instructions` in the initialize answer): what the server covers, when to use it, what it can do, in the first 512 characters. Claude Code shows agents only this and the tool names at first; Codex searches it too.
- **First sentence of each tool description**: what comes back, for whom, in user words. List the concrete things ("furniture, plants, lamps"), because agents match on them.
- **When to use it**: one plain sentence naming the situation, such as "when boxes and cylinders look cheap". Do not order the model around, compare with other products or mention prices. Directories reject that.
- **Inputs**: let one call do the whole job. Describe every field with an example, name it after what goes in, and keep the fields at the top level instead of inside one object.
- **Results**: return the finished thing, the licence, and a plain "missing" list. Agents pass honest gaps on to the user and keep using the tool; an invented match loses them.

Only claim what is true. If something is generated, say so.

Show the user the old and new text side by side before changing a live server.

## 4. List it

Read `references/directories.md` for each directory's route, limits and who has to act. Order matters: the official registry first, because others copy from it, then Claude and ChatGPT, because an agent only suggests what is in its own directory.

Write one `listing.md` with every field filled in, so the user can check it once. Then:

- Do the parts that need no form (registry file, GitHub description and topics) after the user approves the exact text.
- For portals, fill in the form if you have a browser and the user agrees. Leave sign-in, identity checks, policy statements and the final submit to the user. Those are their promises, not yours.
- Never submit somewhere the user has not named or approved. Listings are public and some names can never be changed.

## 5. Be findable by plain web search

In our runs, agents that looked mostly used web search, so a listing is not enough.

1. Run the searches the agents typed in step 2. Note which pages come up and whether the user's does.
2. Check that the site is indexed in Google Search Console and Bing Webmaster Tools. A page that is not indexed cannot be found.
3. Let search crawlers in: check robots.txt and the bot rules of the CDN.
4. Put the content in plain HTML, the install command included. A page that draws it with JavaScript may be read as empty.
5. Write one page per real question, in the words agents searched. Answer first, then the command, then numbers you measured. Show who wrote it and when.
6. Make the README, registry entry, listings and site say the same thing.
7. Do not publish near-copies of one page, invent mentions, or change a date without changing the content.
8. Do not count on llms.txt or special markup: Google says its AI features need neither (https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).

New pages take days or weeks to be indexed, so repeat the searches in the two-week check below.

## 6. Test again

Run the same prompts with the server connected:

```bash
npx get-mcp-found trial trial.json --with
```

Compare steps, whether the tool was called, and whether its result made it into the answer. A tool that is called and then ignored has a trust problem: read the last message to see why. Use the public URL, not localhost, or agents will rightly refuse to recommend it.

Then do one whole job in every app the user's customers use and open the finished thing: play the sound, click the game, look at the picture. "Called successfully" is not "it worked".

Two weeks after listing, run `--without` again and look at the server's own logs for strangers. That is the only proof that being listed worked.

## Report

End with a short table: before and after for words, shelf position, runs that looked, runs that used it; where it is listed; what waits for the user. Say when the sample is small.
