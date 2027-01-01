# Moonlight

This file is for people who change Moonlight's code. To install or start Moonlight for someone, follow "Set it up with Claude" in `README.md`.

## Comments

This code holds no comments. Never add one. The only ones kept are a third party's licence notice and a line a tool reads. Say what the code cannot say in its names, its tests and `README.md`. `test/comments.test.mjs` fails when a script, the page or a start file holds one. Cloudflare's skills in `src/agent/cloudflare` are third-party files and stay unaltered, comments included.

## Tests

Each test file drives real sites over Holepunch's public network with made-up people. Run one with `PORT=<free port> node --test --test-force-exit test/<name>.test.mjs`. Give each file run side by side its own port.

`test/look.test.mjs` and `test/check.test.mjs` open the page in headless Chrome or Chromium and measure what it draws. Where the browser is installed somewhere unusual, set `CHROME` to its program.

A wait in a test is a ceiling, about three times what the step takes when the file runs alone. That leaves room for every file to run at once. To show that a site refused something, wait for a later thing the site can only have done afterwards. A new test never sleeps for a fixed time and then looks.

`test/older.test.mjs` takes 0.7.0 from the git history and runs it beside this version. It is skipped where there is no git history. `test/fake-cloudflare.mjs` also serves the uploaded page to readers, at `/site/<host>/<path>`. It holds two made-up accounts, `TOKEN` and `OTHER_TOKEN`, and gives a taken name random characters as Cloudflare does. No test uses the real Cloudflare.

`startSite` takes `limits`, so that a test can lower a limit it can't reach with made-up people. Only `test/limits.test.mjs`, `test/guard.test.mjs`, `test/ai.test.mjs`, `test/crowd.mjs`, `test/vpn.test.mjs` and `test/town.mjs` pass it. `test/town.mjs` makes people and who is connected to whom, for the tests of held messages, `test/held.test.mjs` and `test/holders.test.mjs`, and of introductions, `test/referrals.test.mjs`. It passes the limits a test gives it, such as `referrals: { lasts }`, which makes 30 days short. `test/referral-match.test.mjs` needs no network. `test/strangers.mjs` makes people who meet a site on a topic without a site of their own. `test/crowd.mjs` makes a creator and followers for the tests of followers and supporters. `test/websites.mjs` makes websites on this computer for the check of a person's website. `startSite` takes `websites`, so that the check reaches them while its rule about private addresses still runs on the address each one claims.

`test/mcp-client.mjs` is an AI app: it starts the real `src/ai-mcp.mjs` and calls its tools. `test/ai.test.mjs` runs on this computer alone. `test/ai-live.test.mjs` uses the public network, Tor and Chrome. `test/ai-username.test.mjs` uses the public network and the stand-in for Cloudflare. A new action that the AI may ask for goes in `src/ai-ask.js`, with a card that shows everything it will do. An action only the computer may do goes in `COMPUTER` there, which also keeps phones out.

## The Moonlight agent

`src/agent` holds what a person gets when they open their Moonlight folder in Claude Code. `src/agent-folder.js` writes it into `.claude` and `.mcp.json` at each start, except in a git checkout. Everything ships under `src`, because a copy already installed refuses a release that holds a file outside `src` and `public`, and takes at most 500 files. Never add a tool to the agent that runs commands or changes files: with one it could read the owner's key and approve its own requests. `test/agent.test.mjs` opens the folder in the real Claude Code with a temporary configuration, and `test/stand-in-claude.mjs` plays the model. It is skipped where Claude Code isn't installed.
