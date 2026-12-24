import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

test("names, pages, unread counts, declining and hiding", { timeout: 220_000 }, async (t) => {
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
  assert.deepEqual([a.view().seen[0].name, b.view().seen[0].name, a.view().topics], ["Mirren", "Rowan", [{ word, on: true }]], "each sees the other's name beside the description");
  await ok(a, "ask", { pub: a.view().seen[0].pub });
  await until(() => b.view().asking.length, "B is asked");
  assert.deepEqual([b.view().asking[0].name, b.view().asking[0].text], ["Rowan", "introduction A"], "a request carries the name and the description");
  await ok(b, "accept", { pub: b.view().asking[0].pub });
  const A = () => a.view().people[0], B = () => b.view().people[0];
  await until(() => A()?.name === "Mirren" && B()?.name === "Rowan", "once met, each learns the other's name");
  assert.deepEqual([A().shares, B().shares, A().text, B().text], [false, false, "introduction B", "introduction A"], "and keeps the description they connected under");
  await until(() => A().online && B().online, "and they are connected");

  await ok(a, "note", { key: A().key, text: "  Met on the canal walk  " });
  assert.equal(A().note, "Met on the canal walk", "A keeps a note about B");
  await ok(b, "message", { key: B().key, text: "hello" });
  await until(() => A().messages.length, "a message passes between them");
  assert.deepEqual([B().note, readFileSync(join(folders[1], "data.json"), "utf8").includes("canal walk")], [undefined, false], "which never reaches B's computer");
  await ok(a, "note", { key: A().key, text: " " });
  assert.equal("note" in A(), false, "and is removed when cleared");
  await ok(a, "read", { key: A().key });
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

  assert.equal(b.view().page.text, "Twelve photographs.", "B has one description, on the profile");
  await ok(c, "look", { words: `${word}, ${word}-c`, text: "introduction C" });
  await until(() => c.view().seen.some((o) => o.text === "Twelve photographs." && o.name === "Mirren K" && o.word === word), "C sees B under the topic they share, with the name and description B saved on the profile", 60);
  await ok(c, "ask", { pub: c.view().seen.find((o) => o.text === "Twelve photographs.").pub });
  await until(() => b.view().asking.length, "B is asked by C");
  const pub = b.view().asking[0].pub;
  await ok(b, "decline", { pub });
  for (let i = 0; i < 150; i++) { assert.deepEqual([b.view().asking, b.view().seen.some((o) => o.pub === pub)], [[], false], "a declined request stays away"); await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(b.view().people.length, 1, "and C was never met");
  step("a declined request stays away for 15 seconds");

  const topics = () => c.view().topics.map((t) => [t.word, t.on]).sort();
  await ok(c, "topic", { word, on: false });
  assert.deepEqual([topics(), c.view().seen], [[[word, false], [`${word}-c`, true]], []], "a paused topic keeps its place and shows no one");
  assert.equal((await call(c, "topic-add", { word: "  " })).status, 400, "an empty topic is refused");
  await ok(c, "topic-add", { word: `${word}-D` });
  assert.deepEqual(topics().at(-1), [`${word}-d`, true], "an added topic is searched at once");
  await ok(c, "topic-remove", { word: `${word}-d` });
  assert.equal((await call(c, "page-save", { title: "", text: "" })).status, 400, "the description can't be cleared while a topic is searched");
  await ok(c, "stop", {});
  await ok(c, "page-save", { title: "", text: "", topics: `${word}-c` });
  assert.deepEqual([topics(), (await call(c, "look", {})).status, (await call(c, "topic", { word: `${word}-c`, on: true })).status], [[[`${word}-c`, false]], 400, 400], "with no description, nothing can be searched");
  assert.equal((await call(c, "page-save", { title: "", text: "x", topics: Array.from({ length: 11 }, (_, i) => `${word}-${i}`).join(",") })).status, 400, "an eleventh topic is refused");
  await ok(c, "page-save", { name: "Isla", title: "", text: "Back again", topics: `${word}, ${word}-c`, search: true });
  assert.deepEqual([c.view().name, c.view().page.text, topics()], ["Isla", "Back again", [[word, true], [`${word}-c`, true]]], "saving the profile with search on starts every topic");
  await until(() => b.view().seen.some((o) => o.name === "Isla" && o.text === "Back again"), "B sees C's new name and description", 60);
  await ok(c, "page-save", { title: "", text: "Changed once more", topics: `${word}, ${word}-c` });
  await until(() => b.view().seen.some((o) => o.name === "Isla" && o.text === "Changed once more"), "and a later change, while C keeps searching", 60);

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
  const id = a.ticket(), opened = await fetch(`${a.url}/open/${id}`, { redirect: "manual" });
  assert.deepEqual([opened.status, opened.headers.get("location")], [303, `/#key=${a.key}`], "a one-time link opens the owner's page");
  assert.deepEqual([(await fetch(`${a.url}/open/${id}`, { redirect: "manual" })).status, (await fetch(`${a.url}/open/${a.ticket()}x`, { redirect: "manual" })).status], [403, 403], "once, and only with the link given");
});
