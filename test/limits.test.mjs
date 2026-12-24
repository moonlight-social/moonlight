import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch, pairOfKeys, sealingPub, sealingSecret } from "../src/holepunch.js";
import { b64, derive, keysFrom, newKeys, seal, shared, wordsKey } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ok, openPage, step, until } from "./help.mjs";

const pack = (value) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head]); };

async function lineTo(net, mine, theirPub) {
  const secret = await shared(mine, theirPub), keys = async (label) => pairOfKeys(await derive(secret, label)), waiting = new Map();
  let socket = null;
  const link = net.link({ listens: mine.pub < theirPub, listener: await keys("listener"), caller: await keys("caller") }, (opened) => {
    socket = opened;
    opened.on("data", (frame) => {
      const end = 4 + frame.readUInt32BE(0), value = JSON.parse(frame.subarray(4, end));
      if (value.type === "call") opened.write(pack({ type: "answer", id: value.id, ok: true }));
      else if (value.type === "answer") waiting.get(value.id)?.({ ...value, size: frame.length - end });
    });
  });
  return {
    stop: () => link.stop(),
    ask: (value) => new Promise((answered) => { const id = randomUUID(); waiting.set(id, answered); socket.write(pack({ ...value, type: "call", id })); }),
  };
}

test("a connection can't fill a site with unread messages or with answers it never collects", { timeout: 200_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()];
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", people: { [mallory.pub]: { name: "Mallory", text: "", mayPhoto: true, messages: [] } } }));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8920) }), net = await joinHolepunch();
  const line = await lineTo(net, mallory, rowan.pub);
  t.after(async () => { await line.stop(); await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  await ok(a, "photo", randomBytes(1_000_000), "image/jpeg");
  await until(() => a.view().people[0].online, "Mallory's line to Rowan is open", 90);

  const said = await Promise.all(Array.from({ length: 520 }, (_, n) => line.ask({ ask: "message", text: `Message ${n + 1}` })));
  assert.deepEqual([said.filter((r) => r.ok).length, a.view().people[0].unread], [500, 500], "500 unread messages are kept from one person, and the rest are refused");
  step("520 messages sent, 500 kept");
  await ok(a, "read", { key: mallory.pub });
  assert.equal((await line.ask({ ask: "message", text: "Sent after Rowan read the others" })).ok, true, "once they are read, the next one is taken");

  const asked = await Promise.all(Array.from({ length: 200 }, () => line.ask({ ask: "photo" })));
  const whole = asked.filter((r) => r.size === 1_000_000).length, busy = asked.filter((r) => r.busy === true).length;
  step(`200 asks for the photo at once: ${whole} answered with it, ${busy} told to wait`);
  assert.ok(whole >= 1 && whole <= 16 && whole + busy === 200, `${whole} of 200 asks sent at once were answered with the photo, and ${busy} were told to wait`);
  assert.equal((await line.ask({ ask: "photo" })).size, 1_000_000, "an ask made after those have gone is answered");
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
