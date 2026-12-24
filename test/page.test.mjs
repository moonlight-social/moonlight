import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("the page sends every action as a POST", () => {
  const page = readFileSync(join(import.meta.dirname, "../public/page.js"), "utf8");
  assert.match(page, /async function act\(action, body = \{\}, type\)/, "an action with nothing to send still posts");
  assert.deepEqual(page.match(/\bcall\("[a-z-]+"\)/g), ['call("live")'], "only the live stream is read without a body");
});
