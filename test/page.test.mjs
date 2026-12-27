import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("the page sends every action as a POST", () => {
  const page = readFileSync(join(import.meta.dirname, "../public/page.js"), "utf8");
  assert.match(page, /async function act\(action, body = \{\}, type\)/, "an action with nothing to send still posts");
  assert.deepEqual(page.match(/\bcall\("[a-z-]+"\)/g), ['call("live")'], "only the live stream is read without a body");
});

test("every icon a button names has a drawing", () => {
  const page = readFileSync(join(import.meta.dirname, "../public/page.js"), "utf8");
  const drawn = new Set([...readFileSync(join(import.meta.dirname, "../public/icons.js"), "utf8").matchAll(/\b([a-z]+): "[a-zM*+][ \d]/g)].map((m) => m[1]));
  const named = new Set([...(page + readFileSync(join(import.meta.dirname, "../public/share.js"), "utf8")).matchAll(/\b(?:round|ico)\(((?:[a-zA-Z.]+ \? )?"[a-z]+"(?: : "[a-z]+")?)/g)].flatMap((m) => [...m[1].matchAll(/"([a-z]+)"/g)].map((x) => x[1])));
  assert.ok(named.size > 20, `${named.size} icon names found`);
  assert.deepEqual([...named].filter((name) => !drawn.has(name)), []);
});
