import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openFrom } from "../src/sealed.js";
import { ok, step, until } from "./help.mjs";
import { town } from "./town.mjs";

const PORT = Number(process.env.PORT ?? 13900), HOLDERS = ["Hal", "Ivy", "Jon"];
const ready = (from, to, count) => until(() => from.file(to.name)?.holders.length === count && from.file(to.name).theirs.length >= 90, `${from.name} knows who holds for ${to.name}`);
const apart = async (from, to) => { await to.stop(); await until(() => !from.with(to.name).online, `${to.name} is offline`); };

test("a message reaches someone while its sender is offline, and the receipt comes back the same way", { timeout: 240_000 }, async (t) => {
  const all = await town(t, ["Ann", "Ben", ...HOLDERS, "Kit"], [["Ann", "Ben"], ["Ann", "Kit"], ...HOLDERS.map((one) => ["Ben", one])], PORT), { Ann, Ben, Kit } = all, holders = HOLDERS.map((one) => all[one]);
  await Promise.all([ready(Ann, Ben, 3), ready(Ben, Ann, 1)]);
  await apart(Ann, Ben);
  await Ann.say("Ben", "Meet at six by the harbour");
  await until(() => Ann.messages("Ben")[0].held && holders.filter((one) => one.waits("Ben").length).length >= 2, "two people hold it");
  assert.equal(Ann.messages("Ben")[0].waiting, true);
  const carrier = holders.find((one) => one.waits("Ben").length), inside = join(carrier.folder, "held", "in"), sealed = readFileSync(join(inside, readdirSync(inside)[0]));
  for (const secret of ["Meet at six", "Ann", Ann.key, Buffer.from(Ann.key, "base64url")]) assert.ok(carrier.files().every((file) => !file.includes(secret)), "a holder can read neither the words nor the sender");
  await Ann.stop();
  await Ben.start();
  await until(() => Ben.messages("Ann").length, "Ben reads it with Ann offline");
  await until(() => holders.every((one) => !one.waits("Ben").length), "every copy is deleted");
  await until(() => Kit.waits("Ann").length, "Kit holds Ben's receipt");
  assert.deepEqual(Ben.messages("Ann").map((m) => m.text), ["Meet at six by the harbour"]);
  assert.ok(holders.every((one) => !readdirSync(join(one.folder, "held", "in")).length));
  const kept = Object.values(Ben.file("Ann").mine);
  for (const secret of kept) await assert.rejects(openFrom({ mine: { pub: Ben.key, secret: Ben.secret }, theirPub: Ann.key, secret, bytes: sealed }));
  await Ben.stop();
  await Ann.start();
  await until(() => !Ann.messages("Ben")[0].waiting, "Ann sees it delivered with Ben offline");
  await Ben.start();
  await until(() => Ann.with("Ben").online, "both online");
  await Ann.say("Ben", "On my way");
  await until(() => Ben.messages("Ann").length === 2, "the next one comes directly");
  assert.deepEqual(Ben.messages("Ann").map((m) => m.text), ["Meet at six by the harbour", "On my way"]);
});

test("an edit and a deletion made before collection both count", { timeout: 240_000 }, async (t) => {
  const { Ann, Ben, Hal, Ivy } = await town(t, ["Ann", "Ben", "Hal", "Ivy"], [["Ann", "Ben"], ["Ben", "Hal"], ["Ben", "Ivy"]], PORT + 10);
  await ready(Ann, Ben, 2);
  await apart(Ann, Ben);
  for (const text of ["Bring bread", "Never mind", "See you"]) await Ann.say("Ben", text);
  await until(() => Ann.messages("Ben").every((m) => m.held), "all three held");
  const [bread, never] = Ann.messages("Ben");
  await ok(Ann.at, "message-edit", { key: Ben.key, id: bread.id, mine: true, text: "Bring two loaves" });
  await ok(Ann.at, "message-delete", { key: Ben.key, id: never.id, mine: true });
  await until(() => Hal.waits("Ben").length === 5 && Ivy.waits("Ben").length === 5, "the changes are held too");
  await Ann.stop();
  await Ben.start();
  await until(() => !Hal.waits("Ben").length && !Ivy.waits("Ben").length, "all collected");
  step(JSON.stringify(Ben.messages("Ann")));
  assert.deepEqual(Ben.messages("Ann").filter((m) => !m.gone).map((m) => m.text).sort(), ["Bring two loaves", "See you"]);
  assert.ok(!JSON.stringify(Ben.view()).includes("Never mind"));
  assert.ok(Ben.files().every((file) => !file.includes("Bring two loaves")), "no second copy of the words stays with the keys");
});
