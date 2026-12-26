import { newKeys } from "../src/seal.js";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until, openBrowser } from "./help.mjs";

const box = (type, ...parts) => { const head = Buffer.alloc(8), data = Buffer.concat(parts); head.writeUInt32BE(8 + data.length); head.write(type, 4, "latin1"); return Buffer.concat([head, data]); };
const u32 = (...values) => { const bytes = Buffer.alloc(values.length * 4); values.forEach((value, i) => bytes.writeUInt32BE(value, i * 4)); return bytes; };
const handler = (kind) => box("hdlr", u32(0, 0), Buffer.from(kind, "latin1"), Buffer.alloc(12));
const entry = (kind, more) => (kind === "vide" ? box("avc1", Buffer.alloc(78), box("avcC", Buffer.from([1, 2, 3, 4])), ...more) : box("mp4a", Buffer.alloc(28), box("esds", Buffer.alloc(4)), ...more));
const track = (kind, size, { inside = [], beside = [] } = {}) => box("trak", box("tkhd", Buffer.alloc(84)), box("mdia", box("mdhd", Buffer.alloc(24)), handler(kind), box("minf", box("stbl", box("stsd", u32(0, 1), entry(kind, inside)), box("stsz", u32(0, size, 1)), box("stsc", u32(0, 1, 1, 1, 1)), box("stco", u32(0, 1, 0))))), ...beside);
const nth = (bytes, word, n) => { let at = -1; for (let i = 0; i <= n; i++) at = bytes.indexOf(word, at + 1); return at; };
const point = (bytes, n, part) => { bytes.writeUInt32BE(bytes.indexOf(part), nth(bytes, "stco", n) + 12); return bytes; };
const mp4 = (film) => point(Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100)), track("vide", film.length)), box("mdat", film)]), 0, film);

test("posts reach the people who may open a page, and stay with them", { timeout: 450_000 }, async (t) => {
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
  await ok(b, "post-create", { text: "First light on the estuary", media: [filmId] });
  await ok(b, "post-create", { text: "The same morning", media: [shotId] });
  assert.deepEqual(b.view().posts.map((p) => p.media.length), [1, 1], "each post holds its one file");
  assert.deepEqual([A().mayPhoto, B().mayPhoto], [true, true], "each has access to the other's posts from the start");
  await until(() => A().posts?.length === 2 && A().posts.every((p) => p.media.every((m) => m.have)), "both posts and their files reach A with nothing ticked");
  assert.deepEqual(A().posts.map((p) => p.text), ["The same morning", "First light on the estuary"]);
  const got = async (id) => Buffer.from(await (await ok(a, "media-get", { key: A().key, id })).arrayBuffer());
  assert.ok((await got(filmId)).equals(film), "the 1.3 MB video arrived whole");
  assert.ok((await got(shotId)).equals(shot), "the photo arrived whole");

  await ok(b, "post-create", { text: "Third post" });
  await until(() => A().posts.length === 3 && A().posts[0].text === "Third post", "a new post reaches A without asking");

  const third = () => A().posts[0], own = () => b.view().posts[0];
  await ok(a, "react", { key: A().key, post: third().id, emoji: "🔥" });
  await ok(a, "comment", { key: A().key, post: third().id, text: "Lovely light" });
  await until(() => own().likes["🔥"] === 1 && own().comments.length === 1, "A's reaction and comment reach B's post");
  assert.deepEqual([own().comments[0].name, own().comments[0].text, own().comments[0].mine, own().liked], ["Rowan", "Lovely light", false, null]);
  await until(() => third().liked === "🔥" && third().comments[0]?.mine === true, "and A's copy shows them as A's own");
  await ok(b, "react", { post: own().id, comment: own().comments[0].id, emoji: "❤️" });
  await ok(b, "comment", { post: own().id, text: "Thank you" });
  await until(() => third().comments.length === 2 && third().comments[0].likes["❤️"] === 1, "B's reply, and B's reaction to A's comment, reach A");
  assert.ok(!JSON.stringify(A().posts).includes(B().key), "no one's key travels with a reaction or a comment");
  assert.equal((await call(a, "comment-delete", { key: A().key, post: third().id, comment: third().comments[1].id })).status, 404, "A can't delete B's comment");
  assert.equal((await call(a, "react", { key: A().key, post: third().id, emoji: "<b>" })).status, 400, "a reaction outside the six is refused");
  await ok(a, "react", { key: A().key, post: third().id, emoji: "" });
  await ok(a, "comment-delete", { key: A().key, post: third().id, comment: third().comments[0].id });
  await until(() => !own().likes["🔥"] && own().comments.length === 1 && own().comments[0].text === "Thank you", "A takes the reaction and the comment back");
  for (let n = 0; n < 10; n++) await ok(a, "comment", { key: A().key, post: third().id, text: `Line\u202e ${n}` });
  assert.equal((await call(a, "comment", { key: A().key, post: third().id, text: "One more" })).status, 400, "A's eleventh comment on one post is refused");
  await until(() => own().comments.length === 11, "the ten reach B");
  assert.equal(own().comments[1].text, "Line  0", "with the character that reverses text taken out");
  const long = "€".repeat(500), extra = [];
  for (let n = 0; n < 6; n++) {
    await ok(b, "post-create", { text: `Filler ${n}` });
    extra.push(b.view().posts[0].id);
    for (let i = 0; i < 100; i++) await ok(b, "comment", { post: extra[n], text: long });
  }
  assert.ok(Buffer.byteLength(JSON.stringify(b.view().posts)) > 900_000, "B's posts and comments are now larger than one reply may be");
  await until(() => A().posts.length === 9 && A().posts.find((p) => p.id === extra[5]).comments.length === 100, "A still gets every post, with the newest post's comments", 180);
  assert.ok(A().online && Buffer.byteLength(JSON.stringify(A().posts)) < 800_000 && A().posts.reduce((n, p) => n + p.comments.length, 0) < 611, "in a reply cut to size, and the two stay connected");
  for (const id of extra) await ok(b, "post-delete", { id });
  await until(() => A().posts.length === 3, "B deletes the filler posts");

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
  await ok(b, "post-create", { text: "Not for A" });
  await new Promise((r) => setTimeout(r, 3000));
  assert.deepEqual(A().posts, [], "and a later post doesn't reach A");
  step("done");
});

const LONG = "News from the harbour, every morning before the first boat leaves. Tides, weather, arrivals, and who is looking for crew this week, with a photograph of the water each day.";
const followInSearch = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Search")))).click();
  const row = await find(() => document.querySelector(".topic .who")), line = row.querySelector(".one"), cut = line.scrollWidth > line.clientWidth;
  row.click();
  const sheet = await find(() => document.querySelector("dialog[open]")), whole = sheet.querySelector(".body").textContent, buttons = [...sheet.querySelectorAll(".about button")];
  const choices = buttons.map((b) => b.textContent);
  buttons[0].click();
  const after = (await find(() => document.querySelector(".topic .plain > .soft"))).textContent;
  return { cut, whole, choices, after, closed: !document.querySelector("dialog[open]") };
};
const rowsInSearch = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Search")))).click();
  await find(() => document.querySelector(".topic .bond"));
  return [...document.querySelectorAll(".topic .plain")].map((row) => [row.querySelector("strong"), ...row.querySelector(".bond").children].map((x) => x.textContent).join(" "));
};
const readFollowers = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  const item = (name) => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes(name)), names = () => [...document.querySelectorAll(".contact strong")].map((x) => x.textContent);
  const badge = (await find(() => item("Profile")?.querySelector(".badge"))).textContent;
  item("Contacts").click();
  const contacts = names();
  item("Profile").click();
  (await find(() => [...document.querySelectorAll(".tally button")].find((b) => b.textContent === "1 Follower"))).click();
  await find(() => names().length);
  await find(() => !item("Profile").querySelector(".badge"));
  return { badge, contacts, followers: names(), after: item("Profile").querySelector(".badge")?.textContent ?? "" };
};
const suggestedInSearch = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Search")))).click();
  const card = await find(() => [...document.querySelectorAll(".topic")].find((x) => x.textContent.includes("Suggested topic"))), word = card.querySelector("strong").textContent;
  card.querySelector("button").click();
  await find(() => document.querySelector(".topic .radar"));
  return word;
};

test("a person who lets anyone follow them is followed without being asked", { timeout: 450_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8876) + 2 + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [a, b] = sites, word = `test-${randomUUID()}`;
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mirren" });
  await Promise.all(sites.map(openPage));
  await ok(b, "post-create", { text: "Open to everyone" });
  await ok(a, "look", { words: word, text: "profile A" });
  await ok(b, "look", { words: word, text: LONG });
  await until(() => a.view().seen.length && b.view().seen.length, "A and B see each other");
  assert.equal(a.view().seen[0].open, false, "B doesn't let anyone follow yet");
  assert.equal((await call(a, "follow", { pub: a.view().seen[0].pub })).status, 404, "so A can't follow B");
  await ok(b, "open-follow", { on: true });
  await until(() => a.view().seen[0]?.open, "B's profile says anyone may follow", 180);
  const { pub } = a.view().seen[0], open = await openBrowser(t, 1000, 760);
  assert.deepEqual(await open(`${a.url}/#key=${a.key}`, followInSearch), { cut: true, whole: LONG, choices: ["Follow", "Ask to connect"], after: "Following…", closed: true }, "the whole description opens, and a follow is never called a request");
  assert.deepEqual([a.view().seen[0].pub, a.view().seen[0].following], [pub, true]);
  await until(() => a.view().people[0]?.posts?.[0]?.text === "Open to everyone", "A gets B's post with nothing asked of B", 270);
  assert.equal(b.view().asking.length, 0, "B was never asked");
  assert.deepEqual([a.view().people[0].following, b.view().newest[0].follower, b.view().newest[0].mayPhoto, a.view().people[0].mayPhoto], [true, true, true, false], "a follower sees the posts of the person they follow, who doesn't see theirs");
  await until(() => a.view().met[0]?.bond === "following" && b.view().met[0]?.bond === "follower", "both searches still show the other", 60);
  assert.deepEqual([await open(`${a.url}/#key=${a.key}`, rowsInSearch), await open(`${b.url}/#key=${b.key}`, rowsInSearch)], [["Mirren Following Open"], ["Rowan Follower Follow back Ask to connect"]]);
  assert.deepEqual([b.view().joined, a.view().joined.count], [{ count: 1, name: "Rowan" }, 0], "B is told who followed");
  assert.deepEqual(await open(`${b.url}/#key=${b.key}`, readFollowers), { badge: "1", contacts: [], followers: ["Rowan"], after: "" });
  assert.equal(b.view().joined.count, 0, "and once B has looked, nothing is new");
  await ok(a, "topic-remove", { word }); await ok(b, "topic-remove", { word });
  const again = `test-${randomUUID()}`;
  await ok(a, "topic-add", { word: again }); await ok(b, "topic-add", { word: again });
  for (const end = Date.now() + 120_000; !(a.view().met[0]?.word === again && b.view().met[0]?.word === again); await new Promise((r) => setTimeout(r, 50))) {
    assert.deepEqual([a.view().seen, b.view().seen], [[], []], "a new search never offers to follow or connect again");
    assert.ok(Date.now() < end, "never: each finds the other on a new topic");
  }
  assert.deepEqual([a.view().met[0].bond, b.view().met[0].bond], ["following", "follower"]);
  await ok(a, "topic-remove", { word: again });
  assert.equal((await call(a, "follow-back", { key: a.view().people[0].key })).status, 409, "A already follows B");
  await ok(b, "follow-back", { key: b.view().newest[0].key });
  await until(() => b.view().people[0]?.shut, "A takes no followers, and B is told");
  assert.equal(a.view().followers, 0);
  await ok(a, "open-follow", { on: true });
  await ok(b, "follow-back", { key: b.view().newest[0].key });
  await until(() => a.view().people[0].followsYou && b.view().people[0].followsYou && b.view().people[0].following, "each follows the other");
  await ok(a, "post-create", { text: "From A" }); await ok(b, "post-create", { text: "From B" });
  await until(() => a.view().people[0].posts?.some((post) => post.text === "From B") && b.view().people[0].posts?.some((post) => post.text === "From A"), "each reads the other's new post");
  assert.deepEqual(await open(`${a.url}/#key=${a.key}`, suggestedInSearch), "moonlight");
  assert.deepEqual(a.view().topics, [{ word: "moonlight", on: true }], "the suggested topic is searched only once pressed");
  step("done");
});

test("two people who follow each other still do after a restart, and one blocked and unblocked is no new follower", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8876) + 5, key = (await newKeys()).pub, visits = (await newKeys()).pub;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: { [key]: { name: "Finn", text: "", mayPhoto: true, following: true, visits, messages: [] } } }));
  writeFileSync(join(folder, "followers.json"), JSON.stringify({ [key]: { days: {}, name: "Finn", at: Date.now() - 60_000 } }));
  let site = await startSite({ folder, port });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const now = () => { const { people, followers, joined } = site.view(); return [people.map((p) => [p.following, p.followsYou, p.mayPhoto]), followers, joined.count]; };
  assert.deepEqual(now(), [[[true, true, true]], 1, 0]);
  await site.stop();
  site = await startSite({ folder, port });
  assert.deepEqual(now(), [[[true, true, true]], 1, 0]);
  await ok(site, "block", { key });
  assert.deepEqual(now(), [[], 0, 0]);
  await ok(site, "unblock", { key });
  assert.deepEqual(now(), [[[true, true, false]], 1, 0]);
});

test("an MP4 keeps its picture and sound, and loses everything else, before it is posted", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), site = await startSite({ folder, port: Number(process.env.PORT ?? 8876) + 4 });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const film = randomBytes(2000), place = Buffer.from("+51.4700-000.4500/ made-up drone log"), stray = Buffer.from("made-up dashcam record +51.4700");
  const head = [box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", u32(0, 3_800_000_000, 3_800_000_001), Buffer.alloc(88, 7)), track("vide", film.length, { inside: [box("uuid", Buffer.from("made-up serial"))], beside: [box("udta", Buffer.from("made-up camera")), box("edts", box("elst", u32(0, 0)), box("uuid", Buffer.from("made-up editor")))] }), track("meta", place.length), box("mvex", box("trex", Buffer.alloc(24)), box("uuid", Buffer.from("made-up vendor"))), box("udta", box("\xa9xyz", place)), box("gps ", Buffer.from("made-up index"))), box("free", Buffer.from("made-up note")), box("uuid", Buffer.from("made-up owner"))];
  const sent = point(point(Buffer.concat([...head, box("mdat", stray, film, place)]), 0, film), 1, Buffer.concat([film, place]).subarray(film.length - 8));
  sent.writeUInt32BE(sent.readUInt32BE(nth(sent, "stco", 1) + 12) + 8, nth(sent, "stco", 1) + 12);
  sent.write("FFMP", sent.indexOf("avc1") + 16, "latin1");
  sent.write("made-up lens", sent.indexOf("avc1") + 46, "latin1");
  const id = (await (await ok(site, "media", Buffer.from(sent), "video/mp4")).json()).id;
  await ok(site, "post-create", { text: "", media: [id] });
  const got = Buffer.from(await (await ok(site, "media-get", { id })).arrayBuffer());
  assert.equal(got.length, sent.length, "the file keeps its length, so nothing in it moves");
  assert.ok(!got.includes("+51.4700") && !got.includes("made-up"), "the place, the logs, the notes and the names are gone");
  assert.ok(got.subarray(sent.indexOf(film), sent.indexOf(film) + film.length).equals(film), "the film itself is untouched");
  assert.deepEqual([got.readUInt32BE(got.indexOf("mvhd") + 8), got.readUInt32BE(got.indexOf("mvhd") + 12)], [0, 0], "the recording times are blanked");
  assert.ok(got.includes(Buffer.alloc(88, 7)) && got.includes("vide") && got.includes("avcC") && !got.includes("meta") && !got.includes("gps "), "the picture track stays, and the log's track and the unknown part go");
  assert.ok(!got.includes("FFMP"), "the maker's name inside the picture track is blanked");
  const refused = async (bytes, type = "video/mp4") => (await call(site, "media", bytes, type)).status;
  assert.equal(await refused(Buffer.from("not a video at all")), 400, "a file that isn't an MP4 inside is refused");
  assert.equal(await refused(Buffer.concat([sent, Buffer.from("xyz")])), 400, "and one with stray bytes after its last part");
  assert.equal(await refused(Buffer.concat([sent, box("moof", box("mfhd", u32(0, 1)))])), 400, "and one in pieces that has a log track");
  assert.equal(await refused(Buffer.concat([box("ftyp", Buffer.from("isom0000isom")), box("moov", box("mvhd", Buffer.alloc(100)), box("trak", box("mdia", handler("vide")))), box("mdat", film)])), 400, "and one whose picture can't be found in the file");
  assert.equal(await refused(sent.subarray(sent.indexOf("moov") - 4)), 400, "and one that doesn't start as an MP4 does");
  assert.equal(await refused(Buffer.concat([sent, box("moov", box("mvhd", Buffer.alloc(100)), box("udta", place))])), 400, "and one with a second index, which could hide a place");
  assert.equal(await refused(Buffer.from("not a video at all"), "video/webm"), 400, "and a WebM that isn't one inside");
  step("done");
});

test("a photo or video sent in a message reaches the other person whole", { timeout: 450_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8876) + 5 + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  let [a, b] = sites;
  const word = `test-${randomUUID()}`;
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

  const shot = randomBytes(40_000), film = mp4(randomBytes(1_300_000));
  const upload = async (bytes, type) => (await (await ok(a, "media", bytes, type)).json()).id;
  assert.equal((await call(a, "message", { key: A().key, text: " ", media: randomUUID() })).status, 400, "a message with no text and no file of A's is refused");
  const shotId = await upload(shot, "image/jpeg");
  await ok(a, "message", { key: A().key, text: "From the towpath", media: shotId });
  await until(() => B().messages.length === 1 && B().messages[0].media?.have, "the photo reaches B with its text");
  assert.deepEqual([B().messages[0].text, B().messages[0].media.type, B().messages[0].media.size], ["From the towpath", "image/jpeg", shot.length]);
  const got = async (site, key, id) => Buffer.from(await (await ok(site, "media-get", { key, id, said: true })).arrayBuffer());
  assert.ok((await got(b, B().key, shotId)).equals(shot), "the photo arrived whole");
  assert.ok((await got(a, A().key, shotId)).equals(shot), "and A still sees what it sent");
  assert.equal((await call(a, "post-create", { text: "", media: [shotId] })).status, 400, "a file sent in a message can't be posted again");
  assert.equal((await call(b, "media-get", { key: B().key, id: shotId })).status, 404, "and it is not one of A's posts");

  await ok(b, "hide", { on: true });
  await until(() => !A().online, "B goes offline");
  const filmId = await upload(film, "video/mp4");
  await ok(a, "message", { key: A().key, text: "", media: filmId });
  assert.equal(A().messages[1].waiting, true, "a video sent while B is offline waits on A's computer");
  await ok(b, "hide", { on: false });
  await until(() => B().messages.length === 2 && B().messages[1].media?.have, "it reaches B when B returns", 270);
  assert.equal(B().messages[1].text, "", "a message that is only a video has no text");
  assert.ok((await got(b, B().key, filmId)).equals(film), "the 1.3 MB video arrived whole");
  assert.ok(!A().messages[1].waiting, "and A sees it as sent");

  await a.stop();
  const file = join(folders[0], "data.json"), stored = JSON.parse(readFileSync(file, "utf8")), other = randomBytes(shot.length);
  Object.values(stored.people)[0].messages.push({ mine: true, id: randomUUID(), text: "Again", at: Date.now(), waiting: true, media: { id: shotId, type: "image/jpeg", size: other.length } });
  writeFileSync(file, JSON.stringify(stored));
  writeFileSync(join(folders[0], "media", shotId), other);
  a = sites[0] = await startSite({ folder: folders[0], port: Number(process.env.PORT ?? 8876) + 5 });
  await openPage(a);
  await until(() => A()?.online && B().online, "A returns with a changed copy that sends a second file under the first one's name", 270);
  await new Promise((r) => setTimeout(r, 5000));
  assert.equal(B().messages.length, 2, "B refuses that message");
  assert.ok((await got(b, B().key, shotId)).equals(shot), "and the photo B already had is unchanged");

  const kept = join(folders[1], "said");
  assert.equal(readdirSync(join(kept, readdirSync(kept)[0])).length, 2, "B keeps both files on its own computer");
  await ok(b, "block", { key: B().key, forget: true });
  assert.deepEqual(readdirSync(kept), [], "blocking A and deleting the messages deletes the files");
  step("done");
});

test("a group's messages reach every member through the person who made it", { timeout: 720_000 }, async (t) => {
  const folders = [0, 1, 2].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8876) + 7 + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  let [a, b, c] = sites;
  const word = `test-${randomUUID()}`, port = Number(process.env.PORT ?? 8876) + 7;
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mir\u202eren" }); await ok(c, "name", { name: "Isla" });
  assert.equal(b.view().name, "Mir ren", "a name loses the character that reverses text");
  await ok(b, "name", { name: "Mirren" });
  await Promise.all(sites.map(openPage));
  for (const site of sites) await ok(site, "look", { words: word, text: "profile" });
  await until(() => a.view().seen.length === 2 && b.view().seen.length && c.view().seen.length, "A sees B and C", 270);
  for (const seen of a.view().seen) await ok(a, "ask", { pub: seen.pub });
  await until(() => b.view().asking.length && c.view().asking.length, "B and C are asked", 270);
  await ok(b, "accept", { pub: b.view().asking[0].pub }); await ok(c, "accept", { pub: c.view().asking[0].pub });
  await until(() => a.view().people.length === 2 && a.view().people.every((p) => p.online && p.name) && b.view().people[0]?.online && c.view().people[0]?.online, "A is connected to B and to C", 270);
  assert.deepEqual([b.view().people.length, c.view().people.length], [1, 1], "B and C are not connected to each other");

  assert.equal((await call(a, "group-create", { name: "Darkroom", members: [] })).status, 400, "a group with no one in it is refused");
  const id = (await (await ok(a, "group-create", { name: "Darkroom", members: a.view().people.map((p) => p.key) })).json()).id;
  const G = (site) => site.view().groups.find((g) => g.name === "Darkroom");
  await until(() => G(b) && G(c), "the group appears for B and C");
  assert.deepEqual([G(b).name, [...G(b).names].sort(), G(b).mine], ["Darkroom", ["Isla", "Rowan"], false]);
  await ok(a, "group-message", { group: id, text: "Saturday at ten?" });
  await until(() => G(b).messages.length === 1 && G(c).messages.length === 1, "A's message reaches B and C");
  await ok(b, "group-message", { group: G(b).id, text: "I can do ten" });
  await until(() => G(c).messages.length === 2 && G(a).messages.length === 2 && !G(b).messages[1].waiting, "B's message reaches C through A");
  assert.deepEqual(G(c).messages.map((m) => [m.name, m.text, m.mine]), [["Rowan", "Saturday at ten?", false], ["Mirren", "I can do ten", false]]);
  assert.deepEqual(G(b).messages.map((m) => [m.text, m.mine]), [["Saturday at ten?", false], ["I can do ten", true]]);
  assert.equal(G(c).unread, 2, "C has two unread");
  const cId = G(c).id;
  assert.ok(cId !== id && G(b).id !== id, "a member's copy of the group is filed under the person who made it");
  await ok(c, "group-read", { group: cId });
  assert.equal(G(c).unread, 0, "and none once C has read them");
  assert.ok(!JSON.stringify(c.view().groups).includes(a.view().people.find((p) => p.name === "Mirren").key), "C is never given B's key");

  const picture = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  assert.equal((await call(b, `group-photo/${G(b).id}`, picture, "image/png")).status, 404, "only the person who made a group sets its picture");
  assert.equal((await call(a, "group-face", { group: id })).status, 404, "no picture yet");
  await ok(a, `group-photo/${id}`, picture, "image/png");
  await until(() => G(b).faceId && G(c).faceId, "the group's picture reaches B and C");
  assert.deepEqual([a, b, c].map((site) => G(site).faceId), [G(a).faceId, G(a).faceId, G(a).faceId], "all three name the same picture");
  for (const site of [a, b, c]) assert.deepEqual(new Uint8Array(await (await ok(site, "group-face", { group: G(site).id })).arrayBuffer()), picture, "each computer holds the picture itself");
  await ok(a, "group-photo-remove", { group: id });
  await until(() => !G(b).faceId && !G(c).faceId, "a removed picture goes from B and C");
  assert.deepEqual([(await call(b, "group-face", { group: G(b).id })).status, readdirSync(join(folders[1], "faces")).length], [404, 0], "and from B's computer");
  await ok(a, `group-photo/${id}`, picture, "image/png");
  await until(() => G(b).faceId && G(c).faceId, "a new picture reaches them again");
  const changed = new Uint8Array([137, 80, 78, 71, 9, 8, 7, 6, 5]), first = G(a).faceId;
  await ok(a, `group-photo/${id}`, changed, "image/png");
  await until(() => G(a).faceId !== first && G(b).faceId === G(a).faceId && G(c).faceId === G(a).faceId, "a changed picture reaches them too");
  for (const site of [a, b, c]) assert.deepEqual(new Uint8Array(await (await ok(site, "group-face", { group: G(site).id })).arrayBuffer()), changed, "and each computer holds the new one in place of the old");
  assert.deepEqual([folders[1], folders[2]].map((f) => readdirSync(join(f, "faces")).length), [1, 1], "B and C keep one picture each");

  await ok(c, "hide", { on: true });
  await until(() => !a.view().people.find((p) => p.name === "Isla").online, "C goes offline");
  await ok(b, "group-message", { group: G(b).id, text: "Bring the tank" });
  await until(() => G(a).messages.length === 3, "B's next message reaches A");
  await ok(c, "hide", { on: false });
  await until(() => G(c).messages.length === 3, "and reaches C when C returns", 270);

  await ok(a, "hide", { on: true });
  await until(() => !G(b).online, "A goes offline");
  await ok(b, "group-message", { group: G(b).id, text: "Running late" });
  assert.equal(G(b).messages.at(-1).waiting, true, "while A is offline, B's message waits on B's computer");
  await ok(a, "hide", { on: false });
  await until(() => G(c).messages.length === 4 && !G(b).messages.at(-1).waiting, "and goes out to C when A returns", 270);

  await ok(a, "hide", { on: true });
  await until(() => !G(b).online && !G(c).online, "A goes offline again");
  await ok(b, "group-message", { group: G(b).id, text: "Held over" });
  await ok(c, "group-leave", { group: cId });
  assert.equal(readdirSync(join(folders[2], "faces")).length, 0, "C's copy of the picture goes when C leaves");
  await b.stop(); await c.stop();
  for (const folder of folders.slice(1)) {
    const file = join(folder, "data.json"), stored = JSON.parse(readFileSync(file, "utf8"));
    stored.joined = Object.fromEntries(Object.values(stored.joined).map(({ id: old, ...g }) => [old, g]));
    stored.left = Object.fromEntries(Object.values(stored.left).map((gone) => [gone.id, gone.host]));
    Object.values(stored.people)[0].name = "Ro\u202ewan";
    stored.name = `${stored.name}\u202e!`;
    writeFileSync(file, JSON.stringify(stored));
  }
  b = sites[1] = await startSite({ folder: folders[1], port: port + 1 });
  c = sites[2] = await startSite({ folder: folders[2], port: port + 2 });
  await openPage(b); await openPage(c);
  assert.deepEqual([G(b)?.messages.length, G(b)?.messages.at(-1).waiting, G(b)?.names[0], G(c)], [5, true, "Ro wan", undefined], "saved by the version before, B's group and waiting message and C's leaving are kept, and a stored name is cleaned");
  await ok(a, "hide", { on: false });
  await until(() => G(a).messages.length === 5 && !G(b).messages.at(-1).waiting && G(a).names.length === 1 && G(b).names.length === 1, "when A returns, B's message goes out and C has left", 270);
  assert.deepEqual([G(c), a.view().people.map((p) => p.name).sort(), G(b).names], [undefined, ["Isla !", "Mirren !"], ["Rowan"]], "C stays out, and a name sent with that character arrives without it");
  assert.equal((await call(c, "group-message", { group: cId, text: "Still here?" })).status, 404, "C can no longer write to the group");
  await ok(a, "group-delete", { group: id });
  await until(() => !G(b) && !G(a), "A deletes the group, and it goes from B");
  assert.deepEqual([readdirSync(join(folders[0], "groups")).length, readdirSync(join(folders[1], "faces")).length], [0, 0], "with its picture, from A's computer and from B's");
  step("done");
});

test("someone you follow gets access once they become a connection, unless you had unticked them", { timeout: 300_000 }, async (t) => {
  await Promise.all([false, true].map(async (unticked, pair) => {
    const [me, them] = [await newKeys(), await newKeys()], word = `test-${randomUUID()}`, folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
    const known = (name, more) => ({ name, text: "", messages: [], ...more });
    writeFileSync(join(folders[0], "data.json"), JSON.stringify({ ownerKey: randomUUID(), me, name: "Rowan", people: { [them.pub]: known("Mirren", { mayPhoto: false, following: true }) } }));
    writeFileSync(join(folders[1], "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: them, name: "Mirren", people: { [me.pub]: known("Rowan", { mayPhoto: true, follower: true }) } }));
    const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8876) + 12 + pair * 2 + i })));
    t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
    const [a, b] = sites, A = () => a.view().people[0];
    await Promise.all(sites.map(openPage));
    if (unticked) for (const on of [true, false]) await ok(a, "share", { key: them.pub, on });
    await ok(a, "look", { words: word, text: "profile A" });
    await ok(b, "look", { words: word, text: "profile B" });
    await until(() => a.view().met.length && b.view().met.length, "A and B see each other, as people they know");
    assert.deepEqual([a.view().seen, b.view().seen, a.view().met[0].bond, b.view().met[0].bond], [[], [], "following", "follower"]);
    await ok(a, "ask", { pub: a.view().met[0].pub });
    await until(() => b.view().asking.length, "B is asked");
    await ok(b, "accept", { pub: b.view().asking[0].pub });
    await until(() => !A().following, "the person A followed is now a connection", 180);
    assert.equal(A().mayPhoto, !unticked);
  }));
});
