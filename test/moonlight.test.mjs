import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

test("names, pages, unread counts, declining and hiding", { timeout: 150_000 }, async (t) => {
  const folders = [0, 1, 2].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8886) + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [a, b, c] = sites, word = `test-${randomUUID()}`;

  assert.equal((await call(a, "name", { name: "  " })).status, 400, "a name can't be empty");
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mirren" });
  await Promise.all(sites.map(openPage));
  await ok(a, "look", { words: word, text: "introduction A" });
  await ok(b, "look", { words: word, text: "introduction B" });
  await until(() => a.view().seen.length && b.view().seen.length, "A and B see each other");
  await ok(a, "ask", { pub: a.view().seen[0].pub });
  await until(() => b.view().asking.length, "B is asked");
  await ok(b, "accept", { pub: b.view().asking[0].pub });
  const A = () => a.view().people[0], B = () => b.view().people[0];
  await until(() => A()?.name === "Mirren" && B()?.name === "Rowan", "once met, each learns the other's name");
  assert.deepEqual([A().shares, B().shares], [false, false]);

  await ok(b, "page-save", { title: "Winter on the estuary", text: "Twelve photographs." });
  assert.equal((await call(a, "their-page", { key: A().key })).status, 403, "B's page isn't shared yet");
  await ok(b, "share", { key: B().key, on: true });
  await until(() => A().shares, "A is told B's page is open to them");
  assert.deepEqual(await (await ok(a, "their-page", { key: A().key })).json(), { title: "Winter on the estuary", text: "Twelve photographs.", hasPhoto: false, hasCover: false });
  await ok(b, "share", { key: B().key, on: false });
  await until(() => !A().shares, "and told when it is withdrawn");
  assert.equal((await call(a, "their-page", { key: A().key })).status, 403, "withdrawn");
  await ok(b, "name", { name: "Mirren K" });
  await until(() => A().name === "Mirren K", "a changed name reaches the other person");

  await ok(b, "message", { key: B().key, text: "one" }); await ok(b, "message", { key: B().key, text: "two" });
  await until(() => A().unread === 2, "two unread messages");
  await ok(a, "read", { key: A().key });
  assert.equal(A().unread, 0, "read");

  await ok(c, "look", { words: word, text: "introduction C" });
  await until(() => c.view().seen.some((o) => o.text === "introduction B"), "C sees B");
  await ok(c, "ask", { pub: c.view().seen.find((o) => o.text === "introduction B").pub });
  await until(() => b.view().asking.length, "B is asked by C");
  const pub = b.view().asking[0].pub;
  await ok(b, "decline", { pub });
  for (let i = 0; i < 150; i++) { assert.deepEqual([b.view().asking, b.view().seen.some((o) => o.pub === pub)], [[], false], "a declined request stays away"); await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(b.view().people.length, 1, "and C was never met");
  step("a declined request stays away for 15 seconds");

  await ok(a, "hide", { on: true });
  await until(() => a.view().state === "offline", "A hides and goes offline with the page still open");
  await until(() => !B().online && B().lastSeen, "B sees A offline, and when");
  await ok(b, "message", { key: B().key, text: "held" });
  for (let i = 0; i < 60; i++) { assert.equal(a.view().state, "offline", "A stays offline while hidden"); await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(B().messages.at(-1).waiting, true, "the message waits on B's computer");
  await ok(a, "hide", { on: false });
  await until(() => A().messages.at(-1).text === "held", "A shows again and the message arrives", 60);
  assert.equal((await call(a, "my-photo")).status, 404, "no photo yet");
  await ok(a, "photo", new Uint8Array([1, 2, 3]), "image/png");
  assert.deepEqual(new Uint8Array(await (await ok(a, "my-photo")).arrayBuffer()), new Uint8Array([1, 2, 3]), "the owner's page gets its own photo back");
});
