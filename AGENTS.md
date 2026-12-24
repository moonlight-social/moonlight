# Moonlight

## Comments

This code holds no comments. Never add one. The only ones kept are a third party's licence notice and a line a tool reads. Say what the code cannot say in its names, its tests and `README.md`. `test/comments.test.mjs` fails when a script, the page or a start file holds one.

## Tests

Each test file drives real sites over Holepunch's public network with made-up people. Run one with `PORT=<free port> node --test --test-force-exit test/<name>.test.mjs`. Give each file run side by side its own port.

`test/look.test.mjs` opens the page in headless Chrome or Chromium and measures what it draws. Where the browser is installed somewhere unusual, set `CHROME` to its program.
