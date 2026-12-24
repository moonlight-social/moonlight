import { createHash, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch, pairOfKeys, sealingPub, sealingSecret } from "../src/holepunch.js";
import { b64, derive, keysFrom, newKeys, seal, shared, wordsKey } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

const pack = (value) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head]); };

async function lineTo(net, mine, theirPub, reply = () => [{ ok: true }]) {
  const secret = await shared(mine, theirPub), keys = async (label) => pairOfKeys(await derive(secret, label)), waiting = new Map();
  let socket = null;
  const link = net.link({ listens: mine.pub < theirPub, listener: await keys("listener"), caller: await keys("caller") }, (opened) => {
    socket = opened;
    opened.on("data", (frame) => {
      const end = 4 + frame.readUInt32BE(0), value = JSON.parse(frame.subarray(4, end));
      if (value.type === "call") { const [head, bytes = Buffer.alloc(0)] = reply(value); opened.write(Buffer.concat([pack({ type: "answer", id: value.id, ...head }), bytes])); }
      else if (value.type === "answer") waiting.get(value.id)?.({ ...value, size: frame.length - end });
    });
  });
  return {
    stop: () => link.stop(),
    open: () => Boolean(socket),
    ask: (value) => new Promise((answered) => { const id = randomUUID(); waiting.set(id, answered); socket.write(pack({ ...value, type: "call", id })); }),
  };
}

test("a connection can't fill a site with unread messages or with answers it never collects", { timeout: 200_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()], group = randomUUID();
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", people: { [mallory.pub]: { name: "Mallory", text: "", mayPhoto: true, messages: [] } }, groups: { [group]: { name: "Allotment", members: [mallory.pub], messages: [], photoType: "image/jpeg", photoId: "allotment" } } }));
  mkdirSync(join(folder, "groups"));
  writeFileSync(join(folder, "groups", createHash("sha256").update(group).digest("base64url")), randomBytes(1_000_000));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) }), net = await joinHolepunch();
  const line = await lineTo(net, mallory, rowan.pub);
  t.after(async () => { await line.stop(); await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  await ok(a, "photo", randomBytes(1_000_000), "image/jpeg");
  await until(() => a.view().people[0].online && line.open(), "Mallory's line to Rowan is open at both ends", 90);

  const said = await Promise.all(Array.from({ length: 520 }, (_, n) => line.ask({ ask: "message", text: `Message ${n + 1}` })));
  assert.deepEqual([said.filter((r) => r.ok).length, a.view().people[0].unread], [500, 500], "500 unread messages are kept from one person, and the rest are refused");
  step("520 messages sent, 500 kept");
  await ok(a, "read", { key: mallory.pub });
  assert.equal((await line.ask({ ask: "message", text: "Sent after Rowan read the others" })).ok, true, "once they are read, the next one is taken");

  const burst = Array.from({ length: 200 }, () => line.ask({ ask: "photo" })), late = Array.from({ length: 5 }, () => line.ask({ ask: "said", media: randomUUID(), from: 0 }));
  const asked = await Promise.all(burst);
  const whole = asked.filter((r) => r.size === 1_000_000).length, busy = asked.filter((r) => r.busy === true).length;
  step(`200 asks for the photo at once: ${whole} answered with it, ${busy} told to wait`);
  assert.ok(whole >= 1 && whole <= 16 && whole + busy === 200, `${whole} of 200 asks sent at once were answered with the photo, and ${busy} were told to wait`);
  assert.deepEqual(await late[4].then((r) => [r.ok, r.busy]), [false, undefined], "an ask for a message's photo made behind those is answered once there is room, and never told to wait, so no copy takes the photo as gone");
  assert.equal(await Promise.race([Promise.any(late.slice(0, 4)).then(() => "answered"), new Promise((r) => setTimeout(r, 3000, "no answer"))]), "no answer", "and only the newest such ask is kept for that");
  assert.equal((await line.ask({ ask: "photo" })).size, 1_000_000, "an ask made after those have gone is answered");
  assert.deepEqual(await line.ask({ ask: "said", media: randomUUID(), from: 0 }).then((r) => [r.ok, r.busy]), [false, undefined], "and so is an ask for a message's photo");

  const faces = await Promise.all(Array.from({ length: 20 }, () => line.ask({ ask: "group-photo", group }))), drawn = faces.filter((r) => r.size === 1_000_000).length;
  step(`20 asks for a group's picture at once: ${drawn} answered with it, ${faces.filter((r) => r.busy === true).length} told to wait`);
  assert.ok(drawn >= 1 && drawn <= 4 && faces.every((r) => r.size === 1_000_000 || r.busy === true), `${drawn} of 20 asks for a group's picture sent at once were answered with it, which leaves room for a download running beside them`);
  assert.equal((await line.ask({ ask: "group-photo", group })).size, 1_000_000, "an ask for the picture made after those have gone is answered");
});

test("downloads side by side are answered in full, and a site told to wait asks again", { timeout: 200_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()];
  let a, net, line;
  t.after(async () => { await line?.stop(); await Promise.all([a?.stop(), net?.stop()]); rmSync(folder, { recursive: true, force: true }); });
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", people: { [mallory.pub]: { name: "Mallory", text: "", mayPhoto: true, messages: [] } } }));
  a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) + 2 });
  net = await joinHolepunch();
  const face = randomBytes(900), clip = randomBytes(1200), shot = randomBytes(1500), ids = { clip: randomUUID(), post: randomUUID(), shot: randomUUID() };
  const waits = { said: 3, photo: 2, posts: 2, media: 2 }, told = { said: 0, photo: 0, posts: 0, media: 0 };
  line = await lineTo(net, mallory, rowan.pub, ({ ask }) => {
    if (waits[ask] > 0) { waits[ask]--; told[ask]++; return [{ ok: false, busy: true }]; }
    if (ask === "said") return [{ ok: true }, clip];
    if (ask === "photo") return [{ ok: true, photoType: "image/jpeg" }, face];
    if (ask === "posts") return [{ ok: true, posts: [{ id: ids.post, at: Date.now(), text: "Mallory's post", media: [{ id: ids.shot, type: "image/jpeg", size: shot.length }] }] }];
    if (ask === "media") return [{ ok: true }, shot];
    return [{ ok: true }];
  });
  await openPage(a);
  await ok(a, "photo", randomBytes(1_000_000), "image/jpeg");
  await until(() => a.view().people[0].online && line.open(), "Mallory's line to Rowan is open at both ends", 90);

  const got = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next++ < 24) got.push(await line.ask({ ask: "photo" })); }));
  step(`24 photos fetched four at a time: ${got.filter((r) => r.size === 1_000_000).length} answered in full, ${got.filter((r) => r.busy === true).length} told to wait`);
  assert.deepEqual([got.filter((r) => r.size === 1_000_000).length, got.filter((r) => r.busy === true).length], [24, 0], "24 MB fetched four photos at a time is answered in full, since only what still waits to be sent counts");

  const kept = () => JSON.parse(readFileSync(join(folder, "data.json"))).people[mallory.pub];
  assert.equal((await line.ask({ ask: "message", text: "Photo", bare: true, media: { id: ids.clip, type: "image/jpeg", size: clip.length } })).ok, true);
  await until(() => kept().messages[0].media.have === true || kept().messages[0].media.gone === true, "Rowan's site has an answer about the photo Mallory sent", 60);
  assert.deepEqual([kept().messages[0].media.have, kept().messages[0].media.gone, told.said], [true, undefined, 3], "told to wait three times, Rowan's site asks again and gets the photo Mallory sent");
  step("a message's photo fetched after three waits");

  const theirs = await call(a, "their-photo", { key: mallory.pub });
  assert.deepEqual([theirs.status, Buffer.from(await theirs.arrayBuffer()).equals(face), told.photo], [200, true, 2], "told to wait twice, Rowan's site asks again and gets Mallory's profile photo");
  await line.ask({ ask: "hello", name: "Mallory", shares: true });
  await until(() => kept().posts?.[0]?.media[0]?.have === true, "told to wait twice for the posts and twice for a post's photo, Rowan's site asks again and gets both", 60);
  assert.deepEqual([told.posts, told.media], [2, 2]);
  step("a profile photo, the posts and a post's photo fetched after waits");
});

test("strangers can't pile up requests to connect, or followers", { timeout: 200_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), made = (n) => Array.from({ length: n }, () => b64(randomBytes(32)));
  const asking = made(100), followers = made(500);
  writeFileSync(join(folder, "data.json"), JSON.stringify({
    ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", pausedForNames: true, openFollow: true, people: {},
    asking: Object.fromEntries(asking.map((pub, n) => [pub, { name: `Guest ${n + 1}`, text: "" }])),
    followers: Object.fromEntries(followers.map((pub) => [pub, true])), accepted: Object.fromEntries(followers.map((pub) => [pub, true])),
  }));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) + 1 }), net = await joinHolepunch();
  t.after(async () => { await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  const word = `test-${randomUUID()}`, [topic, outline] = [await wordsKey(word, "topic"), await wordsKey(word, "outline")];
  await ok(a, "look", { words: word, text: "Rowan's profile" });
  await until(() => a.view().state === "online", "Rowan is online with 100 requests waiting and 500 followers");

  const stranger = async (name) => {
    const note = pairOfKeys(randomBytes(32)), me = { keys: keysFrom(sealingPub(note.publicKey), sealingSecret(note.secretKey)) };
    me.say = async () => { await net.leave(note, await seal(outline, { name, text: `${name}'s profile`, at: Date.now() })); await net.announce(topic, note); };
    await me.say();
    return me;
  };
  const [asks, follows] = [await stranger("Mirren"), await stranger("Isla")];
  const again = setInterval(() => [asks, follows].forEach((p) => p.say().catch(() => {})), 20_000);
  t.after(() => clearInterval(again));
  await until(() => a.view().seen.length === 2, "Rowan sees Mirren and Isla", 90);
  const inA = JSON.parse(readFileSync(join(folder, "data.json"))).topics[0].keys.pub;
  const tell = async (p, note) => {
    const secret = await shared(p.keys, inA), name = `${p.keys.pub} ${inA}`;
    await net.leave(pairOfKeys(await derive(secret, `note ${name}`)), await seal(await derive(secret, `seal ${name}`), note));
  };
  await tell(asks, { type: "ask" });
  await tell(follows, { type: "follow" });
  await new Promise((r) => setTimeout(r, 15_000));
  const held = JSON.parse(readFileSync(join(folder, "data.json")));
  assert.deepEqual([Object.keys(held.asking).length, Object.keys(held.followers).length, a.view().seen.map((o) => o.name).sort()], [100, 500, ["Isla", "Mirren"]], "with 100 requests waiting and 500 followers, a new request and a new follower wait their turn");
  step("a full list takes no more");

  for (const pub of asking.slice(0, 2)) await ok(a, "decline", { pub });
  await until(() => a.view().asking.length === 100 && [asks, follows].every((p) => a.view().asking.some((o) => o.pub === p.keys.pub)), "once Rowan declines two, Mirren's and Isla's requests are shown", 60);
  assert.equal(Object.keys(JSON.parse(readFileSync(join(folder, "data.json"))).followers).length, 500, "and Isla, who asked to follow, waits for Rowan's answer like any request");
});
