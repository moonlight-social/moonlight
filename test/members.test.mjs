import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import HyperDHT from "hyperdht";
import { derive, shared, wordsKey } from "../src/seal.js";
import { startSite } from "../src/site.js";

import { call, ok, openPage, step, until } from "./help.mjs";

test("people host themselves, meet, and are reachable only while online", { timeout: 100_000 }, async (t) => {
  const folders = [0, 1, 2].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8873) + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  let [a, b, c] = sites;
  const word = `test-${randomUUID()}`;

  assert.equal(a.view().state, "offline", "nothing is on before the page opens");
  const closeA = await openPage(a), closeB = await openPage(b); await openPage(c);
  await ok(a, "look", { words: `${word}-A, ${word}`, text: "outline A" });
  await ok(b, "look", { words: `${word.toUpperCase()},  ${word}-b`, text: "outline B" });
  await ok(c, "look", { words: `${word}-c, ${word}-d`, text: "outline C" });
  await until(() => sites.every((s) => s.view().state === "online"), "all three online");
  await until(() => a.view().seen.length && b.view().seen.length, "A and B see each other's outlines");
  assert.deepEqual([a.view().seen.map((o) => [o.word, o.text]), b.view().seen.map((o) => [o.word, o.text])], [[[word, "outline B"]], [[word, "outline A"]]], "under the one topic they share, however it was typed");

  await ok(a, "ask", { pub: a.view().seen[0].pub });
  await until(() => b.view().asking.length, "B is asked");
  assert.deepEqual([a.view().people, b.view().people], [[], []], "neither knows who the other is yet");
  await ok(b, "accept", { pub: b.view().asking[0].pub });
  await until(() => a.view().people[0]?.online && b.view().people[0]?.online, "they have met, and each is online to the other");
  const inA = a.view().people[0].key, inB = b.view().people[0].key;

  const got = () => b.view().people[0].messages.map((m) => m.text);
  await ok(a, "message", { key: inA, text: "hello" });
  await until(() => got().length && !a.view().people[0].messages[0].waiting, "message delivered");
  assert.deepEqual(got(), ["hello"]);
  step("asking for a photo");
  const photo = new Uint8Array(900_000).map((_, i) => i * 7);
  await ok(b, "photo", photo, "image/png");
  assert.equal((await call(a, "their-photo", { key: inA })).status, 403, "not shared yet");
  await ok(b, "share", { key: inB, on: true });
  const began = Date.now();
  assert.deepEqual(new Uint8Array(await (await ok(a, "their-photo", { key: inA })).arrayBuffer()), photo);
  await until(() => a.view().people[0].faceId, "A's computer keeps B's photo, to show beside B's name");
  assert.deepEqual(new Uint8Array(await (await ok(a, "their-face", { key: inA })).arrayBuffer()), photo, "whole");
  step(`a 900 KB photo opened in ${Date.now() - began} ms`);
  const cover = new Uint8Array(50_000).map((_, i) => i * 3);
  await ok(b, "cover", cover, "image/jpeg");
  assert.equal((await (await ok(a, "their-page", { key: inA })).json()).hasCover, true, "A is told that B has a background picture");
  assert.deepEqual(new Uint8Array(await (await ok(a, "their-cover", { key: inA })).arrayBuffer()), cover, "and opens it whole");
  await ok(b, "cover-remove", {});
  assert.equal((await call(a, "their-cover", { key: inA })).status, 403, "a background B removed can't be opened");
  await ok(b, "share", { key: inB, on: false });
  assert.equal((await call(a, "their-photo", { key: inA })).status, 403, "withdrawn");
  await until(() => !a.view().people[0].faceId, "and A's computer drops the photo it kept");
  assert.equal((await call(a, "their-face", { key: inA })).status, 404);
  step("and refused before it was shared and after it was withdrawn");

  const meA = JSON.parse(readFileSync(join(folders[0], "data.json"))).me, secret = await shared(meA, inA);
  const line = async (label) => HyperDHT.keyPair(Buffer.from(await derive(secret, label)));
  const stranger = new HyperDHT({ ephemeral: true });
  const dial = (key, keyPair) => new Promise((r) => { const s = stranger.connect(key, { keyPair }); s.on("open", () => r(s)); s.on("error", (e) => r(e.code)); });
  const found = [];
  for await (const { peers } of stranger.lookup(Buffer.from(await wordsKey(word, "topic")))) for (const p of peers) found.push(p);
  assert.ok(found.length, "a stranger with the words finds the notes");
  assert.ok(found.every((p) => p.relayAddresses.length === 0), "with no address in them");
  const refused = await Promise.all([dial((await line("listener")).publicKey), dial(found[0].publicKey)]);
  step(`a stranger who calls gets: ${refused.map((r) => (typeof r === "string" ? r : "CONNECTED"))}`);
  assert.ok(refused.every((r) => typeof r === "string"));
  await stranger.destroy();
  assert.deepEqual(got(), ["hello"]);
  assert.equal((await fetch(`${b.url}/api/share`, { method: "POST" })).status, 401, "no owner's key");

  closeB();
  await until(() => b.view().state === "offline", "B closes the page and goes offline");
  await until(() => !a.view().people[0].online, "A sees B offline");
  await ok(a, "message", { key: inA, text: "held 1" });
  await ok(a, "message", { key: inA, text: "held 2" });
  for (let i = 0; i < 60; i++) { assert.equal(a.view().people[0].online, false, "B stays offline"); await new Promise((r) => setTimeout(r, 100)); }
  assert.deepEqual(a.view().people[0].messages.map((m) => Boolean(m.waiting)), [false, true, true]);
  closeA();
  await a.stop();
  a = sites[0] = await startSite({ folder: folders[0], port: Number(process.env.PORT ?? 8873) });
  const reopenedA = await openPage(a);
  assert.equal(got().length, 1, "nothing has reached B");
  step("two messages wait on A's computer, through a restart");

  const again = await openPage(b);
  await until(() => a.view().people[0].online, "B opens the page again, and A sees B online");
  await until(() => got().length === 3 && a.view().people[0].messages.every((m) => !m.waiting), "both waiting messages arrive");
  assert.deepEqual(got().slice(1), ["held 1", "held 2"], "once each, in order");
  await ok(b, "broadcast", { on: true });
  again();
  await new Promise((r) => setTimeout(r, 7000));
  assert.equal(b.view().state, "online", "with the broadcast switch on, B stays online with the page closed");
  await ok(a, "message", { key: inA, text: "still there?" });
  await until(() => got().at(-1) === "still there?", "a message reaches B with the page closed and the switch on");
  await ok(b, "hide", { on: true });
  assert.equal(b.view().broadcast, false, "hiding turns the switch off");
  await until(() => b.view().state === "offline", "B hides and goes offline");
  assert.equal((await call(b, "broadcast", { on: true })).status, 400, "the switch can't be turned on while hidden");
  await ok(b, "hide", { on: false });
  assert.equal(b.view().broadcast, false, "and it stays off once B is no longer hidden");

  assert.deepEqual([c.view().seen, c.view().asking, c.view().people], [[], [], []], "C, who shares no topic with them, saw nobody");
  reopenedA();
});
