import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

test("posts reach the people who may open a page, and stay with them", { timeout: 150_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8876) + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [a, b] = sites, word = `test-${randomUUID()}`;
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mirren" });
  await Promise.all(sites.map(openPage));
  await ok(a, "look", { words: word, text: "profile A" });
  await ok(b, "look", { words: word, text: "profile B" });
  await until(() => a.view().seen.length && b.view().seen.length, "A and B see each other");
  await ok(a, "ask", { pub: a.view().seen[0].pub });
  await until(() => b.view().asking.length, "B is asked");
  await ok(b, "accept", { pub: b.view().asking[0].pub });
  const A = () => a.view().people[0], B = () => b.view().people[0];
  await until(() => A()?.online && B()?.online, "they are connected");

  assert.equal((await call(b, "post-create", { text: " " })).status, 400, "an empty post is refused");
  assert.equal((await call(b, "media", Buffer.from("x"), "text/html")).status, 400, "a web page is refused as media");
  const film = randomBytes(1_300_000), shot = randomBytes(40_000);
  const filmId = (await (await ok(b, "media", film, "video/mp4")).json()).id, shotId = (await (await ok(b, "media", shot, "image/jpeg")).json()).id;
  assert.equal((await call(b, "post-create", { text: "Two files", media: [filmId, shotId] })).status, 400, "a post with two files is refused");
  await ok(b, "post-create", { text: "First light on the estuary", media: [filmId] });
  await ok(b, "post-create", { text: "The same morning", media: [shotId] });
  assert.deepEqual(b.view().posts.map((p) => p.media.length), [1, 1], "each post holds its one file");
  await new Promise((r) => setTimeout(r, 3000));
  assert.deepEqual(A().posts ?? [], [], "nothing reaches A before B lets them open the page");

  await ok(b, "share", { key: B().key, on: true });
  await until(() => A().posts?.length === 2 && A().posts.every((p) => p.media.every((m) => m.have)), "once B shares, both posts and their files reach A");
  assert.deepEqual(A().posts.map((p) => p.text), ["The same morning", "First light on the estuary"]);
  const got = async (id) => Buffer.from(await (await ok(a, "media-get", { key: A().key, id })).arrayBuffer());
  assert.ok((await got(filmId)).equals(film), "the 1.3 MB video arrived whole");
  assert.ok((await got(shotId)).equals(shot), "the photo arrived whole");

  await ok(b, "post-create", { text: "Third post" });
  await until(() => A().posts.length === 3 && A().posts[0].text === "Third post", "a new post reaches A without asking");

  await ok(b, "hide", { on: true });
  await until(() => !A().online, "B goes offline");
  assert.equal(A().posts.length, 3, "A keeps B's posts while B is offline");
  assert.ok((await got(filmId)).equals(film), "and still plays the video from its own copy");
  await ok(b, "post-delete", { id: b.view().posts.find((p) => p.text === "First light on the estuary").id });
  await ok(b, "hide", { on: false });
  await until(() => A().online && A().posts.length === 2, "when B returns, the post B deleted leaves A's copy");
  assert.equal((await call(a, "media-get", { key: A().key, id: filmId })).status, 404, "with its video");
  const kept = join(folders[0], "kept");
  assert.deepEqual(readdirSync(kept).flatMap((d) => readdirSync(join(kept, d))), [shotId], "and its video is deleted from A's computer, leaving the other post's photo");
  assert.ok((await got(shotId)).equals(shot), "which still opens");
  assert.ok(!existsSync(join(folders[1], "media", filmId)), "and from B's");

  await ok(b, "share", { key: B().key, on: false });
  await until(() => !A().shares && !A().posts.length, "when B stops sharing, A's copies of B's posts go");
  step("done");
});

test("a person who lets anyone follow them is followed without being asked", { timeout: 150_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8876) + 2 + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [a, b] = sites, word = `test-${randomUUID()}`;
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mirren" });
  await Promise.all(sites.map(openPage));
  await ok(b, "post-create", { text: "Open to everyone" });
  await ok(a, "look", { words: word, text: "profile A" });
  await ok(b, "look", { words: word, text: "profile B" });
  await until(() => a.view().seen.length && b.view().seen.length, "A and B see each other");
  assert.equal(a.view().seen[0].open, false, "B doesn't let anyone follow yet");
  assert.equal((await call(a, "follow", { pub: a.view().seen[0].pub })).status, 404, "so A can't follow B");
  await ok(b, "open-follow", { on: true });
  await until(() => a.view().seen[0]?.open, "B's profile says anyone may follow", 60);
  await ok(a, "follow", { pub: a.view().seen[0].pub });
  await until(() => a.view().people[0]?.posts?.[0]?.text === "Open to everyone", "A gets B's post with nothing asked of B", 90);
  assert.equal(b.view().asking.length, 0, "B was never asked");
  assert.deepEqual([a.view().people[0].following, b.view().people[0].follower, b.view().people[0].mayPhoto], [true, true, true]);
  step("done");
});

test("the tags inside an MP4 are blanked before it is posted", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), site = await startSite({ folder, port: Number(process.env.PORT ?? 8876) + 4 });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const box = (type, ...parts) => { const head = Buffer.alloc(8), data = Buffer.concat(parts); head.writeUInt32BE(8 + data.length); head.write(type, 4, "latin1"); return Buffer.concat([head, data]); };
  const film = randomBytes(2000), place = "+51.4700-000.4500/";
  const sent = Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100, 7)), box("trak", box("tkhd", Buffer.alloc(84, 3)), box("udta", Buffer.from("made-up camera"))), box("udta", box("\xa9xyz", Buffer.from(place)))), box("mdat", film)]);
  const id = (await (await ok(site, "media", Buffer.from(sent), "video/mp4")).json()).id;
  await ok(site, "post-create", { text: "", media: [id] });
  const got = Buffer.from(await (await ok(site, "media-get", { id })).arrayBuffer());
  assert.equal(got.length, sent.length, "the file keeps its length, so nothing in it moves");
  assert.ok(!got.includes(place) && !got.includes("made-up camera"), "the place and the camera's name are gone");
  assert.ok(got.subarray(-2000).equals(film), "the film itself is untouched");
  assert.ok(got.includes(Buffer.alloc(100, 7)) && got.includes(Buffer.alloc(84, 3)), "and so are the parts a player reads");
  step("done");
});
