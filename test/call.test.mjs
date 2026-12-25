import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, openPage, step, until } from "./help.mjs";

async function media(site) {
  const stop = new AbortController(), r = await fetch(`${site.url}/api/call-media`, { method: "POST", headers: { authorization: `Bearer ${site.key}` }, body: "{}", signal: stop.signal });
  const got = { status: r.status, frames: [], ended: false, stop: () => stop.abort() };
  if (!r.ok) return got;
  (async () => {
    let rest = Buffer.alloc(0);
    for await (const chunk of r.body) {
      rest = Buffer.concat([rest, chunk]);
      for (let size; rest.length >= 5 && rest.length - 5 >= (size = rest.readUInt32BE(1)); rest = rest.subarray(5 + size)) got.frames.push([rest[0], [...rest.subarray(5, 5 + size)]]);
    }
  })().catch(() => {}).finally(() => { got.ended = true; });
  return got;
}
const frame = (wide, tall) => [0xff, 0xc0, 0x00, 0x11, 0x08, tall >> 8, tall & 255, wide >> 8, wide & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
const picture = (wide, tall, lead = []) => Buffer.from([0xff, 0xd8, ...lead, ...frame(wide, tall), 0xff, 0xd9]);
const padded = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, ...frame(8000, 8000)]), Buffer.alloc(49156 - 22), Buffer.from(frame(320, 240)), Buffer.from([0xff, 0xd9])]);

test("a call rings, is answered, carries sound and picture both ways, and ends", { timeout: 900_000 }, async (t) => {
  const folders = [0, 1, 2].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-")));
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: Number(process.env.PORT ?? 8930) + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [a, b, c] = sites, word = `test-${randomUUID()}`;
  await ok(a, "name", { name: "Rowan" }); await ok(b, "name", { name: "Mirren" }); await ok(c, "name", { name: "Isla" });
  await Promise.all(sites.map(openPage));
  await ok(a, "open-follow", { on: true });
  for (const site of sites) await ok(site, "look", { words: word, text: "profile" });
  await until(() => b.view().seen.length === 2 && c.view().seen.some((x) => x.open), "B sees A and C, and C sees that A may be followed", 270);
  for (const seen of b.view().seen) await ok(b, "ask", { pub: seen.pub });
  await until(() => a.view().asking.length && c.view().asking.length, "A and C are asked", 270);
  await ok(a, "accept", { pub: a.view().asking[0].pub }); await ok(c, "accept", { pub: c.view().asking[0].pub });
  await ok(c, "follow", { pub: c.view().seen.find((x) => x.open).pub });
  const P = (site, name) => site.view().people.find((p) => p.name === name);
  await until(() => P(a, "Mirren")?.online && P(b, "Rowan")?.online && P(b, "Isla")?.online && P(c, "Mirren")?.online && P(c, "Rowan")?.following && P(c, "Rowan").online && P(a, "Isla")?.follower, "A and B are connected, B and C are connected, and C follows A", 270);

  assert.equal(a.view().call, null, "no call yet");
  assert.equal((await media(a)).status, 409, "no call to listen to yet");
  assert.equal((await call(c, "call-start", { key: P(c, "Rowan").key })).status, 403, "someone who only follows can't call");
  assert.equal((await call(a, "call-start", { key: "nobody" })).status, 403, "nor can anyone call a stranger");

  await ok(a, "call-start", { key: P(a, "Mirren").key });
  assert.deepEqual([a.view().call.key, a.view().call.state], [P(a, "Mirren").key, "out"]);
  await until(() => b.view().call?.state === "in", "B's computer rings");
  assert.equal(b.view().call.key, P(b, "Rowan").key, "and names A");
  const busy = await call(c, "call-start", { key: P(c, "Mirren").key });
  assert.deepEqual([busy.status, (await busy.json()).error, c.view().call], [409, "They're on another call", null], "a second caller is told B is on another call");
  assert.equal((await call(a, "call-start", { key: P(a, "Mirren").key })).status, 409, "A can't start a second call");
  const fromB = await media(a), fromA = await media(b), ringing = b.view().call.id;
  assert.deepEqual([fromB.status, fromA.status, a.view().call.id], [200, 200, ringing], "each page may listen while it rings, and both computers name the call alike");
  assert.equal((await media(b)).status, 409, "one page at a time listens to a call");
  await ok(a, "call-audio", Buffer.from([9, 9, 9]), "application/octet-stream");
  await ok(b, "call-audio", Buffer.from([8, 8]), "application/octet-stream");
  assert.equal((await call(a, "call-answer", { call: ringing })).status, 404, "A can't answer their own call");
  assert.deepEqual([(await call(b, "call-answer", { call: randomUUID() })).status, (await call(b, "call-answer")).status, b.view().call.state], [404, 404, "in"], "B answers the call it names, and no other");

  const twice = await Promise.all([call(b, "call-answer", { call: ringing }), call(b, "call-answer", { call: ringing })]);
  assert.deepEqual(twice.map((r) => r.status), [200, 200], "Answer pressed twice answers once");
  await until(() => a.view().call?.state === "on" && b.view().call?.state === "on", "B answers and both are on the call");
  assert.equal((await call(b, "call-answer", { call: ringing })).status, 200, "and a third press changes nothing");
  await ok(b, "call-end", { call: randomUUID() });
  const sound = Buffer.from(Array.from({ length: 960 }, (_, i) => i % 251)), small = picture(320, 240), usual = picture(640, 480, [0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xdb, 0x00, 0x03, 0x00]);
  await ok(a, "call-audio", sound, "application/octet-stream");
  await ok(b, "call-audio", Buffer.from([1, 2, 3, 4]), "application/octet-stream");
  await ok(b, "call-video", small, "application/octet-stream");
  await ok(b, "call-video", picture(4000, 240), "application/octet-stream");
  await ok(b, "call-video", Buffer.from("not a picture"), "application/octet-stream");
  await ok(b, "call-video", padded, "application/octet-stream");
  await ok(b, "call-video", usual, "application/octet-stream");
  await ok(b, "call-audio", Buffer.from([5, 6]), "application/octet-stream");
  await until(() => fromA.frames.length === 1 && fromB.frames.length === 4, "sound reaches B, and sound and pictures reach A");
  assert.deepEqual(fromA.frames, [[1, [...sound]]], "B hears exactly what A sent, and nothing from before the answer");
  assert.deepEqual(fromB.frames, [[1, [1, 2, 3, 4]], [2, [...small]], [2, [...usual]], [1, [5, 6]]], "A gets B's sound and the two pictures, and neither the oversized one, the one that hides its size, nor the bytes that aren't a picture");
  assert.deepEqual([a.view().call?.state, b.view().call?.state], ["on", "on"], "the call is still on, since ending some other call ends nothing");
  assert.ok(!JSON.stringify(c.view()).includes('"call":{'), "C is told nothing of the call");

  await ok(a, "call-end", { call: ringing });
  await until(() => !a.view().call && !b.view().call && fromA.ended && fromB.ended, "A ends the call, and both pages stop listening");

  await ok(a, "call-start", { key: P(a, "Mirren").key });
  await until(() => b.view().call?.state === "in", "A calls again");
  await ok(b, "call-end", { call: b.view().call.id });
  await until(() => !a.view().call && !b.view().call, "B declines, and the call ends for A");

  await ok(b, "call-start", { key: P(b, "Rowan").key });
  const page = await media(b);
  await until(() => a.view().call?.state === "in", "B calls A");
  await ok(a, "call-answer", { call: a.view().call.id });
  await media(a);
  await until(() => b.view().call?.state === "on", "A answers");
  page.stop();
  await until(() => !a.view().call && !b.view().call, "B's page closes, and the call ends for both");

  const rowan = P(c, "Rowan").key;
  await c.stop();
  const file = join(folders[2], "data.json"), saved = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(saved.people[rowan].following, true, "C's own record says it only follows A");
  delete saved.people[rowan].following;
  writeFileSync(file, JSON.stringify(saved));
  const changed = (sites[2] = await startSite({ folder: folders[2], port: Number(process.env.PORT ?? 8930) + 2 }));
  await openPage(changed);
  await until(() => P(changed, "Rowan")?.online && !P(changed, "Rowan").following, "a changed copy of C, which no longer holds that record, reaches A", 360);
  const refused = await call(changed, "call-start", { key: P(changed, "Rowan").key });
  assert.deepEqual([refused.status, (await refused.json()).error, a.view().call, changed.view().call], [409, "They can't take calls yet", null, null], "A's computer refuses its ring, and nothing rings");
  const isla = P(a, "Isla").key;
  await ok(a, "block", { key: isla });
  await ok(a, "unblock", { key: isla });
  assert.equal(P(a, "Isla").follower, true, "blocked and unblocked, C is still someone who only follows");

  await ok(a, "call-start", { key: P(a, "Mirren").key });
  await until(() => b.view().call?.state === "in", "A calls once more");
  await ok(a, "hide", { on: true });
  await until(() => !a.view().call && !b.view().call, "A goes offline, and the call ends for both");
});
