import test from "node:test";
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
