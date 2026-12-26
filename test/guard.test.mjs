import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { joinHolepunch, pairOfKeys } from "../src/holepunch.js";
import { newKeys, wordsKey } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { dayOf } from "../src/stamp.js";
import { creatorWith, crowd, follows } from "./crowd.mjs";
import { call, lineTo, ok, openPage, until, visitTo } from "./help.mjs";
import { meeting, readTwiceMore, topicOf, untilTold } from "./strangers.mjs";

const PORT = Number(process.env.PORT ?? 9100), cost = { parts: 2, bits: 3 };
const TALK = [{ ask: "message", text: "Buy this" }, { ask: "file", text: "", media: { id: randomUUID(), type: "application/octet-stream", size: 9, name: "Offer.pdf" } }, { ask: "passing", text: "Buy this", fade: 300_000 }, { ask: "fade", after: 300_000, at: Date.now() }, { ask: "groups", groups: [{ id: randomUUID(), name: "Offers", names: [] }] }];

async function onTopicAlone(t, port, limits) {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), topic = topicOf(`test-${randomUUID()}`), file = join(folder, "data.json"), one = { topic, saved: () => JSON.parse(readFileSync(file)) };
  writeFileSync(file, JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", pausedForNames: true, people: {}, page: { title: "", text: "Rowan's profile" }, topics: [topic] }));
  const net = await joinHolepunch();
  t.after(async () => { await Promise.all([one.site.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  one.start = async () => { one.site = await startSite({ folder, port, limits: { cost, ...limits } }); await openPage(one.site); await until(() => one.site.view().state === "online", "Rowan is online", 180); };
  one.restart = async (change) => { await one.site.stop(); const data = one.saved(); change(data); writeFileSync(file, JSON.stringify(data)); await one.start(); };
  await one.start();
  one.arrive = await meeting(t, net, topic, cost);
  return one;
}

test("people whose computer did the work come first, false work counts for nothing, and the day's limit holds", { timeout: 1_500_000 }, async (t) => {
  const rowan = await onTopicAlone(t, PORT, { asksADay: 4, plainAsks: 2 }), { arrive } = rowan, elsewhere = await wordsKey("another topic", "topic");
  const names = (list) => rowan.site.view()[list].map((o) => o.name), all = (list, wanted) => wanted.every((name) => names(list).includes(name));
  const [ash, briar] = await Promise.all([arrive("Ash"), arrive("Briar", randomBytes(32), (me) => me.earn())]);
  const [cole, dale, eden] = await Promise.all([
    arrive("Cole", randomBytes(32), (me) => { me.stamp = briar.stamp; }),
    arrive("Dale", randomBytes(32), (me) => me.earn(dayOf(), elsewhere)),
    arrive("Eden", randomBytes(32), (me) => me.earn(dayOf() - 2)),
  ]);
  await until(() => all("seen", ["Ash", "Briar", "Cole", "Dale", "Eden"]), "all five are listed, with or without the work", 360);
  assert.equal(names("seen")[0], "Briar", "the one who did the work is first");
  await cole.earn();
  await cole.say();
  await until(() => names("seen").slice(0, 2).sort().join() === "Briar,Cole", "once Cole's computer does its own work, Cole moves up beside Briar, so another's work, another topic's and an old day's had left the rest below", 360);

  await Promise.all([ash.tell({ type: "ask" }), dale.tell({ type: "ask", work: dale.work })]);
  await until(() => all("asking", ["Ash", "Dale"]), "two requests without the work are taken", 360);
  await eden.tell({ type: "ask" });
  await cole.tell({ type: "ask", work: briar.work });
  await Promise.all([readTwiceMore(rowan.site, eden), readTwiceMore(rowan.site, cole)]);
  assert.deepEqual(names("asking").sort(), ["Ash", "Dale"], "a third waits, and so does one that borrows another's work");
  await briar.tell({ type: "ask", work: briar.work });
  await until(() => all("asking", ["Briar"]), "a request with the work is taken", 360);
  assert.equal(names("asking")[0], "Briar", "and shows above the others");
  await cole.tell({ type: "ask", work: cole.work });
  await until(() => all("asking", ["Cole"]), "a second one is taken too, which makes four today", 360);
  const fern = await arrive("Fern", randomBytes(32), (me) => me.earn());
  await fern.tell({ type: "ask", work: fern.work });
  await readTwiceMore(rowan.site, fern);
  assert.equal(names("asking").length, 4, "the fifth waits, though it did the work");

  await rowan.restart((data) => { data.topics[0].today.day--; });
  await until(() => all("asking", ["Fern", "Eden"]), "the next day, the requests that waited are taken", 360);
  assert.equal(names("asking").length, 6);
});

test("made-up people can't hide a real one", { timeout: 900_000 }, async (t) => {
  const rowan = await onTopicAlone(t, PORT + 10, { lookedAt: 10, listedMax: 8, knownFirst: 6 }), listed = () => rowan.site.view().seen;
  await Promise.all(Array.from({ length: 30 }, (_, n) => rowan.arrive(`Ghost ${n + 1}`)));
  await until(() => listed().length === 8, "made-up people fill the list", 360);
  const mirren = await rowan.arrive("Mirren", randomBytes(32), (me) => me.earn());
  await until(() => listed()[0].name === "Mirren", "Mirren, whose computer did the work, comes first among 31", 360);
  await readTwiceMore(rowan.site, mirren);
  assert.deepEqual([listed()[0].name, listed().length], ["Mirren", 8], "and is still read each time");
});

test("only connections can message, whoever's copy is changed", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT + 20), { rowan, keys: [mallory, finn], creator } = await creatorWith(make, { followers: 2, openFollow: true }, { asksADay: 1 });
  const net = await joinHolepunch(), group = randomUUID(), lines = [];
  t.after(async () => { await Promise.all(lines.map((line) => line.stop())); await net.stop(); });
  const heard = [];
  let answers = false;
  const visit = async (who) => { const line = await visitTo(net, who, creator.pub, creator.visits, (value) => { heard.push(value.ask); return { ok: value.ask !== "connected" || answers }; }); lines.push(line); return line; };
  await untilTold(async () => { const socket = await net.call(Buffer.from(creator.visits, "base64url"), pairOfKeys(randomBytes(32))); socket?.destroy(); return socket; }, "Rowan can be reached", 180);
  const line = await visit(mallory), view = () => rowan.person(mallory.pub);
  await rowan.post("For followers");
  const refused = async (from) => (await Promise.all([...TALK, { ask: "group-post", group, text: "Buy this" }].map((value) => from.ask(value)))).map((r) => r.ok);
  assert.deepEqual(await refused(line), Array(6).fill(false), "a follower's changed copy can't send a message, a file, a disappearing message, a timer, a group or a group message");
  assert.equal((await line.ask({ ask: "comment", post: rowan.site.view().posts[0].id, id: randomUUID(), text: "Lovely" })).ok, true, "and can still comment");
  assert.equal(view(), undefined, "nothing of it is kept");
  assert.deepEqual([(await call(rowan.site, "message", { key: mallory.pub, text: "Hello" })).status, (await call(rowan.site, "group-create", { name: "Allotment", members: [mallory.pub] })).status], [403, 400], "nor can Rowan message a follower or put one in a group");

  assert.equal((await line.ask({ ask: "connected" })).ok, false, "a follower can't declare a connection nobody asked for");
  assert.equal((await line.ask({ ask: "connect" })).ok, true);
  assert.deepEqual(rowan.site.view().asking.map((o) => o.key), [mallory.pub], "a follower can ask to connect");
  assert.equal((await (await visit(finn)).ask({ ask: "connect" })).ok, false, "a second such request waits, past the day's limit");
  await rowan.do("connect-decline", { key: mallory.pub });
  assert.deepEqual([(await line.ask({ ask: "connect" })).ok, rowan.site.view().asking.length, view().follower], [true, 0, true], "once declined, asking again shows nothing");

  await rowan.do("connect", { key: mallory.pub });
  await until(() => heard.includes("connect"), "Rowan then asks the follower");
  assert.equal((await line.ask({ ask: "connect" })).ok, true);
  await until(() => heard.includes("connected"), "and, both having asked, tells them they are connected");
  assert.deepEqual([view().follower, (await line.ask(TALK[0])).ok], [true, false], "with that answer lost, they are not connected yet");
  answers = true;
  const direct = await lineTo(net, mallory, creator.pub);
  lines.push(direct);
  await until(() => view() && !view().follower, "over their own line Rowan tells them again, and they are connected", 270);
  await until(() => direct.open(), "the line is open", 120);
  assert.equal((await direct.ask(TALK[0])).ok, true, "now a message is taken");
  assert.equal(view().messages.at(-1).text, "Buy this");
});

test("someone followed can't message either, and each side can ask to connect", { timeout: 900_000 }, async (t) => {
  const make = await crowd(t, PORT + 30), { rowan, keys: [one, two], creator } = await creatorWith(make, { followers: 2, openFollow: true });
  const [mirren, fergus] = await Promise.all([make("Mirren", { me: one, ...follows(creator, { messages: [{ mine: true, id: "early", text: "Written before", at: 1, waiting: true, tried: false }] }), groups: { [randomUUID()]: { name: "Allotment", members: [creator.pub], messages: [] } } }), make("Fergus", { me: two, ...follows(creator) })]);
  await until(() => mirren.person(creator.pub).online && fergus.person(creator.pub).online, "both followers reach Rowan", 270);
  const refusals = await Promise.all([["message", { text: "Hello" }], ["message", { text: "Lovely", story: randomUUID() }], ["message-edit", { id: "early", mine: true, text: "Changed" }], ["fade", { after: 300_000 }]].map(([action, more]) => call(mirren.site, action, { key: creator.pub, ...more })));
  assert.deepEqual(refusals.map((r) => r.status), [403, 403, 403, 403], "a follower can't message, reply to a story, edit a message or set a timer");
  assert.deepEqual(Object.values(mirren.saved().groups)[0].members, [], "and someone followed has left a group made before this version");
  await mirren.do("connect", { key: creator.pub });
  await until(() => rowan.site.view().asking.length, "Mirren asks to connect");
  assert.equal(rowan.person(mirren.key).messages.length, 0, "what Mirren wrote before still waits");
  await rowan.do("connect", { key: mirren.key });
  await until(() => rowan.person(mirren.key)?.messages[0]?.text === "Written before", "once Rowan accepts, it arrives", 270);

  await rowan.do("connect", { key: fergus.key });
  await until(() => fergus.site.view().asking.length, "Rowan asks Fergus to connect", 270);
  await fergus.do("connect", { key: creator.pub });
  await until(() => [rowan.person(fergus.key), fergus.person(creator.pub)].every((p) => p?.online && !p.follower && !p.following), "Fergus accepts, and they are connected on both computers", 270);
  await rowan.do("message", { key: fergus.key, text: "Hello, Fergus" });
  await until(() => fergus.person(creator.pub).messages.at(-1)?.text === "Hello, Fergus", "a message arrives");
  assert.equal(rowan.site.view().followers, 0, "neither is a follower any more");
});

test("a 0.7.0 copy that follows can't message", { timeout: 600_000 }, async (t) => {
  const repository = fileURLToPath(new URL("..", import.meta.url)), older = mkdtempSync(join(tmpdir(), "moonlight-older-")), folder = join(older, "data");
  let fergus;
  t.after(async () => { await fergus?.stop(); rmSync(older, { recursive: true }); });
  execFileSync("tar", ["-x", "-C", older], { input: execFileSync("git", ["archive", "609ee09"], { cwd: repository, maxBuffer: 1 << 28 }) });
  symlinkSync(realpathSync(join(repository, "node_modules")), join(older, "node_modules"));
  assert.equal(JSON.parse(readFileSync(join(older, "package.json"))).version, "0.7.0");
  const make = await crowd(t, PORT + 40), { rowan, keys: [me], creator } = await creatorWith(make, { followers: 1, openFollow: true });
  await rowan.post("For followers");
  mkdirSync(folder);
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me, name: "Fergus", broadcast: true, people: { [creator.pub]: { name: "Rowan", text: "", mayPhoto: false, shares: true, messages: [], following: true } } }));
  fergus = await (await import(join(older, "src/site.js"))).startSite({ folder, port: PORT + 49 });
  await openPage(fergus);
  const view = () => fergus.view().people[0];
  await until(() => view().posts?.length, "the older copy gets the post", 270);
  await ok(fergus, "message", { key: creator.pub, text: "Buy this" });
  const kept = () => JSON.parse(readFileSync(join(folder, "data.json"))).people[creator.pub].messages[0];
  await until(() => kept().tried, "it tries to send a message");
  await rowan.post("Another");
  await until(() => view().posts.length === 2, "and still gets the next post", 270);
  assert.deepEqual([view().messages[0].waiting, rowan.person(me.pub)?.messages ?? []], [true, []], "the message is refused, and Rowan never sees it");
});
