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

const NOBODY = "A".repeat(43);

test("a stranger can't crash a site, claim someone else's key or speak for their outline", { timeout: 100_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), broadcast: false, looking: null, asked: {}, asking: {}, accepted: {}, met: {}, photoType: null, people: { [NOBODY]: { text: "bad key", mayPhoto: false, messages: [] } } }));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8890) }), net = await joinHolepunch();
  t.after(async () => { await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  const word = `test-${randomUUID()}`, [topic, outline] = [await wordsKey(word, "topic"), await wordsKey(word, "outline")];
  await ok(a, "look", { words: word, text: "outline A" });
  await until(() => a.view().state === "online", "A is online, with an unusable key among its people");

  const victim = await newKeys(), honest = await newKeys();
  const stranger = async (text, extra) => {
    const note = pairOfKeys(randomBytes(32)), me = { note, text, extra, keys: keysFrom(sealingPub(note.publicKey), sealingSecret(note.secretKey)) };
    me.say = async () => { await net.leave(note, await seal(outline, { text, at: Date.now(), ...extra })); await net.announce(topic, note); };
    await me.say();
    return me;
  };
  const people = await Promise.all(["honest", "nobody", "claims", "guesses"].map((name) => stranger(name)));
  const spoof = await stranger("spoofed", { pub: people[0].keys.pub, name: "Ro\u202ewan" });
  const again = setInterval(() => [...people, spoof].forEach((p) => p.say().catch(() => {})), 20_000);
  t.after(() => clearInterval(again));
  await until(() => a.view().seen.length === 5, "A sees all five");
  assert.equal(a.view().seen.find((o) => o.pub === people[0].keys.pub).text, "honest", "an outline shows only its own writer's words");
  assert.equal(a.view().seen.find((o) => o.text === "spoofed").name, "Ro wan", "and a name sent with a character that reverses text is shown without it");

  const inA = JSON.parse(readFileSync(join(folder, "data.json"))).topics[0].keys.pub;
  const tell = async (p, note) => {
    const secret = await shared(p.keys, inA), name = `${p.keys.pub} ${inA}`;
    await net.leave(pairOfKeys(await derive(secret, `note ${name}`)), await seal(await derive(secret, `seal ${name}`), note));
  };
  const proof = async (lasting, p) => b64(await derive(await shared(lasting, inA), `holds ${lasting.pub} ${p.keys.pub} ${inA}`));
  await Promise.all(people.map((p) => tell(p, { type: "ask" })));
  await until(() => a.view().asking.length === 4, "four ask to meet");
  for (const p of people) await ok(a, "accept", { pub: p.keys.pub });

  const [real, nobody, claims, guesses] = people;
  await tell(nobody, { type: "accept", key: NOBODY, proof: b64(randomBytes(32)) });
  await tell(claims, { type: "accept", key: victim.pub });
  await tell(guesses, { type: "accept", key: victim.pub, proof: await proof(honest, guesses) });
  await new Promise((r) => setTimeout(r, 12_000));
  assert.deepEqual(a.view().people.map((p) => p.key), [NOBODY], "none of the three is let in");
  step("three false keys refused, and A is still running");
  await tell(real, { type: "accept", key: honest.pub, proof: await proof(honest, real) });
  await until(() => a.view().people.some((p) => p.key === honest.pub), "the one who holds their key is let in");
  assert.equal(a.view().people.length, 2);
});
