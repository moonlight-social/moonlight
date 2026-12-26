import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

test("someone blocked can't reach or see the person who blocked them, until unblocked", { timeout: 330_000 }, async (t) => {
  const keys = [await newKeys(), await newKeys()], [inB, inA] = keys.map((k) => k.pub);
  const folders = keys.map((me, i) => {
    const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
    writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me, broadcast: false, looking: null, asked: {}, asking: {}, accepted: {}, met: {}, photoType: null, people: { [keys[1 - i].pub]: { text: `outline ${"BA"[i]}`, mayPhoto: true, messages: [] } } }));
    return folder;
  });
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8942) + i }))), [a, b] = sites;
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  await openPage(a); await openPage(b);
  await ok(a, "photo", new Uint8Array(1000), "image/png");
  await until(() => a.view().people[0].online && b.view().people[0].online, "A and B are online to each other");
  await ok(b, "message", { key: inB, text: "hello" });
  await until(() => a.view().people[0].messages.length, "B's message arrives");
  await ok(b, "their-photo", { key: inB });

  await ok(a, "block", { key: inA });
  await until(() => !b.view().people[0].online, "A blocks B, and looks offline to B");
  const blocked = () => a.view().blocked.map(({ at, ...rest }) => { assert.ok(Date.now() - at < 60_000, "with when they were blocked"); return rest; });
  assert.deepEqual([a.view().people, blocked()], [[], [{ key: inA, text: "outline B", name: "", messages: 1 }]]);
  assert.equal((await call(b, "their-photo", { key: inB })).status, 409, "B can't open A's photo");
  await ok(b, "message", { key: inB, text: "are you there?" });

  const word = `test-${randomUUID()}`;
  await ok(a, "look", { words: word, text: "new outline A" });
  await ok(b, "look", { words: word, text: "new outline B" });
  await until(() => b.view().met.length, "B finds A's new outline");
  assert.deepEqual([b.view().seen, b.view().met[0].bond], [[], "connected"], "knows it is A, and offers nothing new");
  await ok(b, "ask", { pub: b.view().met[0].pub });
  await until(() => a.view().asking.length, "B asks to meet");
  await ok(a, "accept", { pub: a.view().asking[0].pub });
  await until(() => Object.keys(JSON.parse(readFileSync(join(folders[0], "data.json"))).met).length, "A's site finds out it is B");
  for (let i = 0; i < 100; i++) { assert.equal(b.view().people[0].online, false); await new Promise((r) => setTimeout(r, 100)); }
  assert.deepEqual([a.view().people.length, a.view().blocked.length, b.view().people.length], [0, 1, 1]);
  assert.equal(b.view().people[0].messages.at(-1).waiting, true, "B's message still waits on B's computer");
  step("and B is still blocked, and still sees A offline");

  await ok(a, "unblock", { key: inA });
  await until(() => a.view().people[0]?.online && b.view().people[0].online, "A unblocks B, and they are online to each other");
  await until(() => a.view().people[0].messages.length === 2, "B's waiting message arrives");
  assert.equal((await call(b, "their-photo", { key: inB })).status, 403, "A's photo is no longer shared");

  await ok(a, "message", { key: inA, text: "bye" });
  await ok(a, "block", { key: inA, forget: true });
  assert.deepEqual(blocked(), [{ key: inA, text: "outline B", name: "", messages: 0 }]);
  assert.ok(!readFileSync(join(folders[0], "data.json"), "utf8").includes("are you there?"), "deleted from A's computer");
  step("blocked again, with the messages deleted");
});
