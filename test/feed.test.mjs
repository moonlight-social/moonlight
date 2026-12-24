import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

const box = (type, ...parts) => { const head = Buffer.alloc(8), data = Buffer.concat(parts); head.writeUInt32BE(8 + data.length); head.write(type, 4, "latin1"); return Buffer.concat([head, data]); };
const u32 = (...values) => { const bytes = Buffer.alloc(values.length * 4); values.forEach((value, i) => bytes.writeUInt32BE(value, i * 4)); return bytes; };
const handler = (kind) => box("hdlr", u32(0, 0), Buffer.from(kind, "latin1"), Buffer.alloc(12));
const mp4 = (film) => Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100)), box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", handler("vide")))), box("mdat", film)]);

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
  const film = mp4(randomBytes(1_300_000)), shot = randomBytes(40_000);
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

test("an MP4 loses its tags, its times and its location track before it is posted", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), site = await startSite({ folder, port: Number(process.env.PORT ?? 8876) + 4 });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const film = randomBytes(2000), place = Buffer.from("+51.4700-000.4500/ made-up drone log");
  const log = box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", handler("meta"), box("minf", box("stbl", box("stsz", u32(0, place.length, 1)), box("stsc", u32(0, 1, 1, 1, 1)), box("stco", u32(0, 1, 0))))));
  const picture = box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", handler("vide")), box("udta", Buffer.from("made-up camera")));
  const sent = Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", u32(0, 3_800_000_000, 3_800_000_001), Buffer.alloc(88, 7)), picture, log, box("udta", box("\xa9xyz", place)), box("uuid", Buffer.from("made-up owner"))), box("mdat", film, place)]);
  sent.writeUInt32BE(sent.lastIndexOf(place), sent.indexOf("stco") + 12);
  const id = (await (await ok(site, "media", Buffer.from(sent), "video/mp4")).json()).id;
  await ok(site, "post-create", { text: "", media: [id] });
  const got = Buffer.from(await (await ok(site, "media-get", { id })).arrayBuffer());
  assert.equal(got.length, sent.length, "the file keeps its length, so nothing in it moves");
  assert.ok(!got.includes("+51.4700") && !got.includes("made-up"), "the place, the drone log and the names are gone");
  assert.ok(got.subarray(sent.indexOf(film), sent.indexOf(film) + film.length).equals(film), "the film itself is untouched");
  assert.deepEqual([got.readUInt32BE(got.indexOf("mvhd") + 8), got.readUInt32BE(got.indexOf("mvhd") + 12)], [0, 0], "the recording times are blanked");
  assert.ok(got.includes(Buffer.alloc(88, 7)) && got.includes("vide") && !got.includes("stco"), "the picture track stays and the log's track goes");
  const refused = async (bytes) => (await call(site, "media", bytes, "video/mp4")).status;
  assert.equal(await refused(Buffer.from("not a video at all")), 400, "a file that isn't an MP4 inside is refused");
  assert.equal(await refused(Buffer.concat([sent, Buffer.from("xyz")])), 400, "and one with stray bytes after its last part");
  assert.equal(await refused(Buffer.concat([sent, box("moof", Buffer.alloc(8))])), 400, "and one in pieces that has a log track");
  assert.equal(await refused(Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100)), box("trak", box("mdia", handler("meta")))), box("mdat", film)])), 400, "and one whose log track can't be found in the file");
  step("done");
});
