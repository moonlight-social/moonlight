import { createHash, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch, pairOfKeys, sealingPub, sealingSecret } from "../src/holepunch.js";
import { b64, derive, keysFrom, newKeys, seal, shared, unseal, wordsKey } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

const pack = (value) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head]); };

async function lineTo(net, mine, theirPub, reply = () => [{ ok: true }]) {
  const secret = await shared(mine, theirPub), keys = async (label) => pairOfKeys(await derive(secret, label)), waiting = new Map();
  let socket = null, closes = 0;
  const link = net.link({ listens: mine.pub < theirPub, listener: await keys("listener"), caller: await keys("caller") }, (opened) => {
    socket = opened;
    opened.on("close", () => { closes++; if (socket === opened) socket = null; });
    opened.on("data", (frame) => {
      const end = 4 + frame.readUInt32BE(0), value = JSON.parse(frame.subarray(4, end));
      if (value.type === "call") { const [head, bytes = Buffer.alloc(0)] = reply(value); opened.write(Buffer.concat([pack({ type: "answer", id: value.id, ...head }), bytes])); }
      else if (value.type === "answer") waiting.get(value.id)?.({ ...value, size: frame.length - end, whole: frame.length });
    });
  });
  return {
    stop: () => link.stop(),
    open: () => Boolean(socket),
    closes: () => closes,
    ask: (value) => new Promise((answered) => { const id = randomUUID(); waiting.set(id, answered); socket.write(pack({ ...value, type: "call", id })); }),
  };
}

const keysOf = (seed) => { const pair = pairOfKeys(seed); return keysFrom(sealingPub(pair.publicKey), sealingSecret(pair.secretKey)); };
const topicOf = (word) => { const seed = randomBytes(32); return { word, on: true, seed: b64(seed), keys: keysOf(seed) }; };

async function meeting(t, net, { word, keys: { pub: host } }) {
  const [topic, outline] = [await wordsKey(word, "topic"), await wordsKey(word, "outline")], here = [];
  const again = setInterval(() => here.forEach((p) => p.say().catch(() => {})), 20_000);
  t.after(() => clearInterval(again));
  return async (name, seed = randomBytes(32)) => {
    const note = pairOfKeys(seed), keys = keysOf(seed), secret = await shared(keys, host);
    const place = async (from, to) => ({ keys: pairOfKeys(await derive(secret, `note ${from} ${to}`)), key: await derive(secret, `seal ${from} ${to}`) });
    const [toHost, fromHost] = [await place(keys.pub, host), await place(host, keys.pub)], me = { pub: keys.pub, name, text: `${name}'s profile` };
    me.say = async (text = me.text) => { me.text = text; await net.leave(note, await seal(outline, { name, text, at: Date.now() })); await net.announce(topic, note); };
    me.tell = async (value) => net.leave(toHost.keys, await seal(toHost.key, value));
    me.told = async () => { const bytes = await net.read(fromHost.keys.publicKey); return bytes?.length ? unseal(fromHost.key, bytes) : null; };
    me.prove = async (lasting) => ({ type: "met", key: lasting.pub, proof: b64(await derive(await shared(lasting, host), `holds ${lasting.pub} ${keys.pub} ${host}`)) });
    await me.say();
    here.push(me);
    return me;
  };
}
async function readTwiceMore(site, who) {
  for (const text of [`${who.name}, read again`, `${who.name}, read a third time`]) {
    await who.say(text);
    await until(() => site.view().seen.some((o) => o.pub === who.pub && o.text === text), `Rowan's site reads "${text}"`, 360);
  }
}
async function untilTold(check, what, seconds = 360) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) if (await check()) return step(what);
  assert.fail(`never: ${what}`);
}

test("a connection can't fill a site with unread messages or with answers it never collects", { timeout: 600_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()], group = randomUUID();
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", page: { title: "月".repeat(80), text: "月".repeat(280) }, people: { [mallory.pub]: { name: "Mallory", text: "", mayPhoto: true, messages: [] } }, groups: { [group]: { name: "Allotment", members: [mallory.pub], messages: [], photoType: "image/jpeg", photoId: "allotment" } } }));
  mkdirSync(join(folder, "groups"));
  writeFileSync(join(folder, "groups", createHash("sha256").update(group).digest("base64url")), randomBytes(1_000_000));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) }), net = await joinHolepunch();
  const line = await lineTo(net, mallory, rowan.pub);
  t.after(async () => { await line.stop(); await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  await ok(a, "photo", randomBytes(1_000_000), "image/jpeg");
  await until(() => a.view().people[0].online && line.open(), "Mallory's line to Rowan is open at both ends", 270);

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

  const flood = 40_000, got = { answers: 0, bytes: 0 }, closed = line.closes();
  for (let n = 0; n < flood; n++) line.ask({ ask: "page" }).then((r) => { got.answers++; got.bytes += r.whole; });
  await until(() => line.closes() > closed || got.answers === flood, "the 40,000 small asks sent at once are all answered, or the connection is closed", 360);
  step(`40,000 asks for the profile's words at once: ${got.answers} answered with ${(got.bytes / 1e6).toFixed(1)} MB, connection closed ${line.closes() - closed} time(s)`);
  assert.deepEqual([line.closes() - closed, got.answers < flood], [1, true], "a connection that leaves 16 MB of answers uncollected is closed, with the rest unanswered");
  await until(() => line.open() && a.view().people[0].online, "the connection opens again", 360);
  assert.equal((await line.ask({ ask: "page" })).ok, true, "and an ask made on it is answered");
});

test("downloads side by side are answered in full, and a site told to wait asks again", { timeout: 600_000 }, async (t) => {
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
  await until(() => a.view().people[0].online && line.open(), "Mallory's line to Rowan is open at both ends", 270);

  const got = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next++ < 24) got.push(await line.ask({ ask: "photo" })); }));
  step(`24 photos fetched four at a time: ${got.filter((r) => r.size === 1_000_000).length} answered in full, ${got.filter((r) => r.busy === true).length} told to wait`);
  assert.deepEqual([got.filter((r) => r.size === 1_000_000).length, got.filter((r) => r.busy === true).length], [24, 0], "24 MB fetched four photos at a time is answered in full, since only what still waits to be sent counts");

  const kept = () => JSON.parse(readFileSync(join(folder, "data.json"))).people[mallory.pub];
  assert.equal((await line.ask({ ask: "message", text: "Photo", bare: true, media: { id: ids.clip, type: "image/jpeg", size: clip.length } })).ok, true);
  await until(() => kept().messages[0].media.have === true || kept().messages[0].media.gone === true, "Rowan's site has an answer about the photo Mallory sent", 180);
  assert.deepEqual([kept().messages[0].media.have, kept().messages[0].media.gone, told.said], [true, undefined, 3], "told to wait three times, Rowan's site asks again and gets the photo Mallory sent");
  step("a message's photo fetched after three waits");

  const theirs = await call(a, "their-photo", { key: mallory.pub });
  assert.deepEqual([theirs.status, Buffer.from(await theirs.arrayBuffer()).equals(face), told.photo], [200, true, 2], "told to wait twice, Rowan's site asks again and gets Mallory's profile photo");
  await line.ask({ ask: "hello", name: "Mallory", shares: true });
  await until(() => kept().posts?.[0]?.media[0]?.have === true, "told to wait twice for the posts and twice for a post's photo, Rowan's site asks again and gets both", 180);
  assert.deepEqual([told.posts, told.media], [2, 2]);
  step("a profile photo, the posts and a post's photo fetched after waits");
});

test("made-up requests fill only their own topic's 100 places, and give way once their senders have been away a week", { timeout: 1_200_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), roamer = randomBytes(32), guests = Array.from({ length: 100 }, (_, n) => (n === 99 ? keysOf(roamer).pub : b64(randomBytes(32)))), week = 7 * 86_400_000;
  const [busy, quiet] = [topicOf(`test-${randomUUID()}`), topicOf(`test-${randomUUID()}`)], file = join(folder, "data.json"), saved = () => JSON.parse(readFileSync(file));
  writeFileSync(file, JSON.stringify({
    ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", pausedForNames: true, people: {}, page: { title: "", text: "Rowan's profile" }, topics: [busy, quiet],
    asking: Object.fromEntries(guests.map((pub, n) => [pub, { name: `Guest ${n + 1}`, text: "", ...(n < 2 && { away: n === 0 ? week : week - 3_600_000 }) }])),
    via: Object.fromEntries(guests.map((pub) => [pub, busy.keys.pub])),
  }));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) + 1 }), net = await joinHolepunch();
  t.after(async () => { await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  await until(() => a.view().state === "online", "Rowan is online on two topics, with 100 requests waiting by one of them", 180);
  const [onBusy, onQuiet] = [await meeting(t, net, busy), await meeting(t, net, quiet)], waiting = () => a.view().asking.map((o) => o.name);

  const mirren = await onBusy("Mirren");
  await mirren.tell({ type: "ask" });
  await until(() => waiting().includes("Mirren"), "Mirren's request is taken", 360);
  assert.deepEqual([waiting().length, waiting().includes("Guest 1")], [100, false], "it takes the place of the request whose sender had been away a week");

  const [finn, isla] = [await onBusy("Finn"), await onQuiet("Isla")];
  await Promise.all([finn.tell({ type: "ask" }), isla.tell({ type: "ask" })]);
  await until(() => waiting().includes("Isla"), "Isla's request, which came by the other topic, is taken", 360);
  await readTwiceMore(a, finn);
  assert.deepEqual([waiting().length, waiting().includes("Finn"), a.view().seen.map((o) => o.name)], [101, false, ["Finn"]], "Rowan's site has read Finn's request and not taken it, since 100 wait by that topic and none of their senders has been away a week");

  await ok(a, "name", { name: "Rowan" });
  const awayBefore = saved().asking[guests[99]].away, guest = await onQuiet("Guest 100", roamer);
  await untilTold(async () => { await ok(a, "name", { name: "Rowan" }); return saved().asking[guest.pub].away === 0; }, "Rowan's site finds Guest 100, whose request waits by the busy topic, on the quiet one");
  assert.deepEqual([awayBefore > 0, saved().via[guest.pub] === busy.keys.pub], [true, true], "a request stays counted on the topic it came by, wherever its sender shows up next");
  await readTwiceMore(a, finn);
  assert.deepEqual([waiting().length, waiting().includes("Finn")], [101, false], "so a sender who moves to another topic makes no room on the first");

  await ok(a, "decline", { pub: guests[1] });
  await until(() => waiting().includes("Finn"), "once Rowan declines one, Finn's request is taken", 360);
  const kept = saved().asking;
  assert.deepEqual([waiting().length, kept[guests[2]].away > 0, kept[mirren.pub].away, kept[isla.pub].away], [101, true, 0, 0], "time away is counted for a sender who is not there, and not for one who is");
  await until(() => saved().asking[guests[2]].away > kept[guests[2]].away, "the time away is stored with nobody touching the page", 360);
});

test("a made-up follow note keeps nothing on a site, and followers stop at the limit", { timeout: 1_200_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), topic = topicOf(`test-${randomUUID()}`), rowan = await newKeys();
  const file = join(folder, "data.json"), saved = () => JSON.parse(readFileSync(file));
  writeFileSync(file, JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", pausedForNames: true, openFollow: true, people: {}, followers: { early: true }, accepted: { early: true }, page: { title: "", text: "Rowan's profile" }, topics: [topic] }));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) + 3, limits: { followersMax: 2 } }), net = await joinHolepunch();
  t.after(async () => { await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  await until(() => a.view().state === "online", "Rowan is online, and lets anyone follow", 180);
  const arrive = await meeting(t, net, topic), followers = () => a.view().people.filter((p) => p.follower).map((p) => p.key);
  const listed = (who) => a.view().seen.some((o) => o.pub === who.pub);
  const unlistedButThere = async (who) => { await ok(a, "name", { name: "Rowan" }); return [listed(who), saved().via[who.pub]]; };

  const ghosts = await Promise.all(Array.from({ length: 12 }, (_, n) => arrive(`Ghost ${n + 1}`)));
  await Promise.all(ghosts.map((ghost) => ghost.tell({ type: "follow" })));
  await untilTold(async () => (await Promise.all(ghosts.map((ghost) => ghost.told()))).every((note) => note?.type === "accept" && note.key === rowan.pub), "Rowan's site answers all 12 made-up follow notes");
  await ok(a, "name", { name: "Rowan" });
  assert.deepEqual([a.view().followers, a.view().people.length, a.view().asking.length, Object.keys(saved().accepted).length, saved().followers, a.view().seen.length], [0, 0, 0, 0, undefined, 0], "keeps nothing about any of them, and doesn't list them as people to ask");

  const [first, second, third, fourth] = [await newKeys(), await newKeys(), await newKeys(), await newKeys()];
  await ghosts[0].tell(await ghosts[0].prove(first));
  await until(() => followers().includes(first.pub), "the first to prove a key becomes a follower", 360);
  const echo = await arrive("Echo");
  await until(() => listed(echo), "Rowan's site lists Echo, who has proved nothing yet", 360);
  await echo.tell(await echo.prove(first));
  await until(() => !listed(echo), "once Echo proves the first follower's key, Rowan's site stops listing Echo", 360);
  assert.deepEqual([await unlistedButThere(echo), followers(), Object.values(saved().met)], [[false, topic.keys.pub], [first.pub], [first.pub]], "the same key proven under another made-up name is known, takes no second place and leaves no record");

  await ghosts[1].tell(await ghosts[1].prove(second));
  await until(() => followers().length === 2, "the second to prove a key takes the last place", 360);
  await until(() => a.view().asking.length === 10, "the other 10 follow notes now wait as requests, since no place is left", 360);
  const wisp = await arrive("Wisp");
  await wisp.tell(await wisp.prove(third));
  await until(() => a.view().asking.some((o) => o.pub === wisp.pub), "with every place taken, a third proven key waits as a request", 360);
  assert.deepEqual([followers().sort(), a.view().followers, a.view().followersMax], [[first.pub, second.pub].sort(), 2, 2], "and is not made a follower");
  await ok(a, "accept", { pub: wisp.pub });
  await until(() => a.view().people.some((p) => p.key === third.pub && !p.follower), "once Rowan accepts it, the two are connected", 360);

  await ok(a, "block", { key: first.pub });
  const reed = await arrive("Reed");
  await reed.tell(await reed.prove(fourth));
  await until(() => followers().includes(fourth.pub), "once Rowan blocks one follower, the next to prove a key takes the place", 360);
  assert.deepEqual(followers().sort(), [second.pub, fourth.pub].sort());
  await ok(a, "block", { key: second.pub });
  const shade = await arrive("Shade");
  await until(() => listed(shade), "Rowan's site lists Shade, who has proved nothing yet", 360);
  await shade.tell(await shade.prove(first));
  await until(() => !listed(shade), "once Shade proves the blocked key, Rowan's site stops listing Shade", 360);
  assert.deepEqual([await unlistedButThere(shade), followers(), Object.values(saved().met).filter((key) => key === first.pub).length], [[false, topic.keys.pub], [fourth.pub], 1], "a blocked key proven under another made-up name is known, takes no place though one is free, and leaves no record");
});
