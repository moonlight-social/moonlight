import { randomBytes } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { firstFrame } from "../src/flock.js";
import { joinHolepunch, pairOfKeys } from "../src/holepunch.js";
import { unb64 } from "../src/seal.js";
import { sealTo } from "../src/sealed.js";
import { ok, until } from "./help.mjs";
import { town } from "./town.mjs";

const PORT = Number(process.env.PORT ?? 13950), DAY = 86_400_000;
const pack = (value, bytes) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head, bytes]); };
const apart = async (from, to) => { await to.stop(); await until(() => !from.with(to.name).online, `${to.name} is offline`); };

test("a holder takes only sealed messages that carry a ticket still in force", { timeout: 240_000 }, async (t) => {
  const { Ann, Ben, Hal, Cat } = await town(t, ["Ann", "Ben", "Hal", "Cat"], [["Ann", "Ben"], ["Ben", "Hal"], ["Cat", "Ben"]], PORT), net = await joinHolepunch();
  t.after(() => net.stop());
  const held = (one) => one.file("Ben")?.holders.length === 2 && one.file("Ben").theirs.length >= 90;
  await until(() => held(Ann) && held(Cat), "Ann and Cat know who holds for Ben");
  const door = Object.entries(Ben.state().holders).find(([key]) => key === Hal.key)[1].door, ticketOf = (one) => one.file("Ben").holders.find((holder) => holder.door === door).ticket;
  const mine = { pub: Ann.key, secret: Ann.secret }, single = Ann.file("Ben").theirs.at(-1), good = await sealTo({ mine, theirPub: Ben.key, single, value: { call: { id: "tried", ask: "message", text: "Hello" } } });
  const leave = async (ticket, bytes) => {
    const socket = await net.call(unb64(door), pairOfKeys(randomBytes(32)));
    const answered = firstFrame(socket, 20_000);
    socket.resume();
    socket.write(pack({ ticket }, bytes));
    const frame = await answered;
    socket.destroy();
    return frame ? JSON.parse(frame.subarray(4, 4 + frame.readUInt32BE(0))).ok : null;
  };
  const wrong = Buffer.from(good), cat = ticketOf(Cat), ann = ticketOf(Ann);
  wrong[900] ^= 1;
  await apart(Ann, Ben);
  assert.equal(await leave(randomBytes(32).toString("base64url"), good), false);
  assert.equal(await leave(ann, Buffer.from("plain words")), false);
  assert.equal(await leave(ann, wrong), true);
  const inside = join(Hal.folder, "held", "in"), only = readdirSync(inside);
  assert.equal(await leave(ann, await sealTo({ mine, theirPub: Ben.key, single: Ann.file("Ben").theirs.at(-2), value: null })), true);
  rmSync(join(inside, only[0]));
  const file = join(Ben.folder, "data.json"), kept = JSON.parse(readFileSync(file));
  kept.people[Cat.key].messages = Array.from({ length: 500 }, (_, i) => ({ mine: false, id: `unread ${i}`, text: `Note ${i}`, at: Date.now() }));
  writeFileSync(file, JSON.stringify(kept));
  assert.equal(await leave(cat, await sealTo({ mine: { pub: Cat.key, secret: Cat.secret }, theirPub: Ben.key, single: Cat.file("Ben").theirs.at(-1), value: { call: { id: "one more", ask: "message", text: "Over the limit" } } })), true);
  assert.equal(await leave(ann, await sealTo({ mine, theirPub: Ben.key, single: Ann.file("Ben").theirs.at(-3), value: { call: { id: "behind", ask: "message", text: "Behind the others" } } })), true);
  await Ben.start();
  await until(() => Hal.waits("Ben").length === 1, "only the one from someone with 500 unread stays");
  assert.deepEqual(Ben.messages("Ann").map((m) => m.text), ["Behind the others"]);
  await until(() => Ben.with("Cat").online && Ben.with("Hal").online, "Ben is back");
  await ok(Ben.at, "block", { key: Cat.key });
  await until(async () => (await leave(cat, good)) === false, "a blocked person's ticket ends");
  assert.equal(await leave(ann, good), true);
  await until(() => Ben.messages("Ann").length === 2, "Ann's still works");
});

test("one person can leave 100 with a holder, and the rest wait with the sender", { timeout: 300_000 }, async (t) => {
  const { Ann, Ben, Hal } = await town(t, ["Ann", "Ben", "Hal"], [["Ann", "Ben"], ["Ben", "Hal"]], PORT + 10);
  await until(() => Ann.file("Ben")?.holders.length === 1 && Ann.file("Ben").theirs.length === 100, "Ann is ready");
  await apart(Ann, Ben);
  for (let n = 1; n <= 101; n++) await Ann.say("Ben", `Note ${n}`);
  await until(() => Hal.waits("Ben").length === 100, "Hal holds 100");
  await until(() => Ann.messages("Ben").filter((m) => m.held).length === 100, "Ann's marks say so");
  await Ben.start();
  await until(() => Ben.messages("Ann").length === 101, "all 101 arrive");
  assert.equal(new Set(Ben.messages("Ann").map((m) => m.text)).size, 101);
  await until(() => Ann.messages("Ben").every((m) => !m.waiting), "all delivered");
});

test("held messages go after 30 days, or when their holder turns holding off", { timeout: 240_000 }, async (t) => {
  let ahead = 0;
  const { Ann, Ben, Hal, Ivy } = await town(t, ["Ann", "Ben", "Hal", "Ivy"], [["Ann", "Ben"], ["Ben", "Hal"], ["Ben", "Ivy"]], PORT + 20, { after: 1500, again: 4000, every: 500, now: () => Date.now() + ahead });
  await until(() => Ann.file("Ben")?.holders.length === 2, "Ann knows both");
  assert.equal(Hal.view().holdsMessages, true);
  await apart(Ann, Ben);
  await Ann.say("Ben", "Hello");
  await until(() => Hal.waits("Ben").length && Ivy.waits("Ben").length, "both hold it");
  await ok(Hal.at, "hold-messages", { on: false });
  assert.equal(Hal.state().holds[Ben.key], undefined);
  assert.equal(Hal.view().holdsMessages, false);
  await Ann.stop();
  ahead = 31 * DAY;
  await until(() => !Ivy.waits("Ben").length, "Ivy's copy goes after 30 days");
  ahead = 0;
  await Ben.start();
  await until(() => Ben.state().holders[Ivy.key] && !Ben.state().holders[Hal.key], "Ben stops choosing Hal");
  await ok(Hal.at, "hold-messages", { on: true });
  await until(() => Ben.state().holders[Hal.key], "Ben chooses Hal again");
});
