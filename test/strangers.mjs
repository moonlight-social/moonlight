import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { pairOfKeys, sealingPub, sealingSecret } from "../src/holepunch.js";
import { b64, derive, keysFrom, seal, shared, unseal, wordsKey } from "../src/seal.js";
import { dayOf, onTopic, startStamps, toPerson } from "../src/stamp.js";
import { step, until } from "./help.mjs";

export const keysOf = (seed) => { const pair = pairOfKeys(seed); return keysFrom(sealingPub(pair.publicKey), sealingSecret(pair.secretKey)); };
export const topicOf = (word) => { const seed = randomBytes(32); return { word, on: true, seed: b64(seed), keys: keysOf(seed) }; };

export async function meeting(t, net, { word, keys: { pub: host } }, cost, kind = "") {
  const [topic, outline] = [await wordsKey(word, `${kind}topic`), await wordsKey(word, `${kind}outline`)], here = [], stamps = startStamps(cost);
  const again = setInterval(() => here.forEach((p) => p.say().catch(() => {})), 20_000);
  t.after(async () => { clearInterval(again); await stamps.stop(); });
  return async (name, seed = randomBytes(32), before) => {
    const note = pairOfKeys(seed), keys = keysOf(seed), secret = await shared(keys, host);
    const place = async (from, to) => ({ keys: pairOfKeys(await derive(secret, `note ${from} ${to}`)), key: await derive(secret, `seal ${from} ${to}`) });
    const [toHost, fromHost] = [await place(keys.pub, host), await place(host, keys.pub)], me = { pub: keys.pub, name, text: `${name}'s profile` };
    me.say = async (text = me.text) => { me.text = text; await net.leave(note, await seal(outline, { name, text, at: Date.now(), stamp: me.stamp })); await net.announce(topic, note); };
    me.tell = async (value) => net.leave(toHost.keys, await seal(toHost.key, value));
    me.told = async () => { const bytes = await net.read(fromHost.keys.publicKey); return bytes?.length ? unseal(fromHost.key, bytes) : null; };
    me.prove = async (lasting) => ({ type: "met", key: lasting.pub, proof: b64(await derive(await shared(lasting, host), `holds ${lasting.pub} ${keys.pub} ${host}`)) });
    me.earn = async (day = dayOf(), at = topic) => { me.stamp = { day, work: await stamps.make(onTopic(at, keys.pub, day)) }; me.work = await stamps.make(toPerson(keys.pub, host)); };
    await before?.(me);
    await me.say();
    here.push(me);
    return me;
  };
}
export async function readTwiceMore(site, who) {
  for (const text of [`${who.name}, read again`, `${who.name}, read a third time`]) {
    await who.say(text);
    await until(() => site.view().seen.some((o) => o.pub === who.pub && o.text === text), `Rowan's site reads "${text}"`, 360);
  }
}
export async function untilTold(check, what, seconds = 360) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) if (await check()) return step(what);
  assert.fail(`never: ${what}`);
}
