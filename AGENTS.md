# Moonlight

## Comments

This code holds no comments. Never add one. The only ones kept are a third party's licence notice and a line a tool reads. Say what the code cannot say in its names, its tests and `README.md`. `test/comments.test.mjs` fails when a script, the page or a start file holds one.

## Tests

Each test file drives real sites over Holepunch's public network with made-up people. Run one with `PORT=<free port> node --test --test-force-exit test/<name>.test.mjs`. Give each file run side by side its own port.

`test/look.test.mjs` and `test/check.test.mjs` open the page in headless Chrome or Chromium and measure what it draws. Where the browser is installed somewhere unusual, set `CHROME` to its program.

A wait in a test is a ceiling, about three times what the step takes when the file runs alone. That leaves room for every file to run at once. To show that a site refused something, wait for a later thing the site can only have done afterwards. A new test never sleeps for a fixed time and then looks.

`test/older.test.mjs` takes 0.7.0 from the git history and runs it beside this version. It is skipped where there is no git history. `test/fake-cloudflare.mjs` also serves the uploaded page to readers, at `/site/<host>/<path>`. It holds two made-up accounts, `TOKEN` and `OTHER_TOKEN`, and gives a taken name random characters as Cloudflare does. No test uses the real Cloudflare.

`startSite` takes `limits`, so that a test can lower a limit it can't reach with made-up people. Only `test/limits.test.mjs`, `test/guard.test.mjs` and `test/crowd.mjs` pass it. `test/strangers.mjs` makes people who meet a site on a topic without a site of their own. `test/crowd.mjs` makes a creator and followers for the tests of followers and supporters. `test/websites.mjs` makes websites on this computer for the check of a person's website. `startSite` takes `websites`, so that the check reaches them while its rule about private addresses still runs on the address each one claims.
