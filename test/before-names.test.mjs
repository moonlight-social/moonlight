import test from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { ok, openPage, step, until } from "./help.mjs";

test("a copy from before names were shown in search stays paused until its owner searches again", { timeout: 450_000 }, async (t) => {
  const kept = join(import.meta.dirname, "before-names.json"), before = JSON.parse(readFileSync(kept)), word = before.looking.words;
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  copyFileSync(kept, join(folders[0], "data.json"));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8900) + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [a, c] = sites;
  assert.deepEqual([before.page.text, before.looking.text], ["Only for my connections", "Walks by the canal"], "the older copy held a private description and a public one");
  assert.deepEqual(a.view().topics, [{ word, on: false }], "its search is paused");
  assert.equal(a.view().page.text, "Walks by the canal", "its one description is the one strangers already saw");
  assert.deepEqual(a.view().asking.map((r) => r.text), ["New to the towpath"], "a request that was waiting still waits");

  await ok(c, "name", { name: "Corin" });
  await Promise.all(sites.map(openPage));
  await ok(c, "page-save", { title: "", text: "Here for the boats", topics: word, search: true });
  await new Promise((r) => setTimeout(r, 30_000));
  assert.deepEqual(c.view().seen, [], "nobody searching the topic finds it while it is paused");
  step("nothing found in 30 s");

  await ok(a, "topic", { word, on: true });
  await until(() => c.view().seen.length, "it is found once its owner searches again", 270);
  assert.deepEqual(c.view().seen.map(({ name, text }) => ({ name, text })), [{ name: "Rowan", text: "Walks by the canal" }], "with its name and the public description");
  const now = JSON.parse(readFileSync(join(folders[0], "data.json")));
  assert.equal(now.topics[0].keys.pub, before.looking.keys.pub, "under the key it searched with before");
  assert.deepEqual(a.view().asking.map((r) => r.text), ["New to the towpath"]);
});
