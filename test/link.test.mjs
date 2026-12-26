import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import HyperDHT from "hyperdht";
import { joinHolepunch, pairOfKeys } from "../src/holepunch.js";
import { until } from "./help.mjs";

function keepBusy(ms, times) {
  const turn = setInterval(() => {
    for (const end = Date.now() + ms; Date.now() < end; );
    if (--times === 0) clearInterval(turn);
  }, 0);
}

async function announceFarAwayOnce(dht, key) {
  const target = HyperDHT.hash(key), across = Buffer.from(target.map((byte) => byte ^ 255)), far = dht.findNode(across), findPeer = dht.findPeer;
  await far.finished();
  dht.findPeer = (sought, options) => {
    dht.findPeer = findPeer;
    return findPeer(sought, { ...options, nodes: far.closestNodes, onlyClosestNodes: true });
  };
}

test("two copies on one computer link up when the listener was too busy to find its own address", { timeout: 180_000 }, async (t) => {
  const [home, away] = await Promise.all([joinHolepunch(), joinHolepunch()]);
  t.after(() => Promise.all([home.stop(), away.stop()]));
  const listener = pairOfKeys(randomBytes(32)), caller = pairOfKeys(randomBytes(32)), opened = new Set();
  keepBusy(600, 3);
  const listening = home.link({ listens: true, listener, caller }, () => opened.add("listener"));
  t.after(() => listening.stop());
  const calling = away.link({ listens: false, listener, caller }, () => opened.add("caller"));
  t.after(() => calling.stop());
  await until(() => opened.size === 2, "both ends open", 90);
});

test("a listener whose first announcement went to the wrong computers is found soon after", { timeout: 180_000 }, async (t) => {
  const [home, away] = await Promise.all([joinHolepunch(), joinHolepunch()]);
  t.after(() => Promise.all([home.stop(), away.stop()]));
  const listener = pairOfKeys(randomBytes(32)), caller = pairOfKeys(randomBytes(32)), opened = new Set();
  await announceFarAwayOnce(home.dht, listener.publicKey);
  const listening = home.link({ listens: true, listener, caller }, () => opened.add("listener"));
  t.after(() => listening.stop());
  const calling = away.link({ listens: false, listener, caller }, () => opened.add("caller"));
  t.after(() => calling.stop());
  await until(() => opened.size === 2, "both ends open", 120);
});

test("a creator whose first announcement went to the wrong computers is found by a follower soon after", { timeout: 180_000 }, async (t) => {
  const [home, away] = await Promise.all([joinHolepunch(), joinHolepunch()]);
  let entered = false, trying = true;
  t.after(() => { trying = false; return Promise.all([home.stop(), away.stop()]); });
  const creator = pairOfKeys(randomBytes(32)), follower = pairOfKeys(randomBytes(32));
  await announceFarAwayOnce(home.dht, creator.publicKey);
  const door = await home.open(creator, { most: 1, waiting: 0, onCaller: () => (entered = true) });
  t.after(() => door.stop());
  (async () => { while (trying && !entered) (await away.call(creator.publicKey, follower))?.destroy(); })();
  await until(() => entered, "the follower gets in", 120);
});

test("a new follower finds a creator whose first announcement went to the wrong computers while another follower keeps visiting", { timeout: 180_000 }, async (t) => {
  const [home, near, away] = await Promise.all([joinHolepunch(), joinHolepunch(), joinHolepunch()]);
  let visits = 0, entered = false, trying = true;
  t.after(() => { trying = false; return Promise.all([home.stop(), near.stop(), away.stop()]); });
  const creator = pairOfKeys(randomBytes(32)), regular = pairOfKeys(randomBytes(32)), follower = pairOfKeys(randomBytes(32));
  await announceFarAwayOnce(home.dht, creator.publicKey);
  const door = await home.open(creator, { most: 2, waiting: 0, onCaller: (socket) => { if (socket.remotePublicKey.equals(follower.publicKey)) entered = true; else visits++; } });
  t.after(() => door.stop());
  const { relayAddresses } = [...home.dht.listening].find((server) => server.publicKey.equals(creator.publicKey));
  const first = near.dht.connect(creator.publicKey, { keyPair: regular, relayAddresses });
  first.on("error", () => {});
  await until(() => visits === 1, "the regular follower knows the way", 60);
  first.destroy();
  (async () => { while (trying && !entered) { (await near.call(creator.publicKey, regular))?.destroy(); await new Promise((r) => setTimeout(r, 5000)); } })();
  (async () => { while (trying && !entered) (await away.call(creator.publicKey, follower))?.destroy(); })();
  await until(() => entered, "the new follower gets in", 120);
  assert.ok(visits > 1, "the regular follower kept visiting");
});
