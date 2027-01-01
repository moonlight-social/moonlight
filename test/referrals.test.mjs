import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { joinHolepunch } from "../src/holepunch.js";
import { lineTo, ok, openBrowser, call, until } from "./help.mjs";
import { meeting, untilTold } from "./strangers.mjs";
import { town } from "./town.mjs";

const PORT = Number(process.env.PORT ?? 14800), WANTED = "A bookkeeper who knows Shopify", WHY = "She sorted our accounts in a week";
const refs = (who) => who.view().referrals, state = (who) => refs(who).made.map((one) => one.state);
const greeted = (...pairs) => until(() => pairs.every(([a, b]) => a.with(b.name)?.takesReferrals && b.with(a.name)?.takesReferrals && a.with(b.name).online && b.with(a.name).online), "everyone is online");
const everyFile = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => readFileSync(join(one.parentPath, one.name)).toString("latin1")).join("\n");
const holdsNoneOf = (text, words) => { for (const word of words) assert.equal(text.includes(word), false, word); };
async function asks(from, to, text = WANTED) {
  await ok(from.at, "referral-ask", { text, to: [to.key] });
  const { id } = refs(from).asked[0], there = () => refs(to).received.find((one) => one.id === id);
  await until(there, `${to.name} has ${from.name}'s request`);
  return there();
}
async function introduces(by, request, to, reason = WHY) {
  await ok(by.at, "referral-introduce", { from: request.from, id: request.id, to: to.key, reason });
  await until(() => refs(to).arrived.some((one) => one.reason === reason), `${to.name} has the introduction`);
  return refs(to).arrived.find((one) => one.reason === reason);
}
const answers = (who, { by, id }, accepted) => ok(who.at, "referral-answer", { by, id, accepted });

const acceptOnPage = async () => {
  const find = async (pick, what) => { for (let i = 0; i < 2400; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${what}`); };
  const button = (text) => find(() => [...document.querySelectorAll("button")].find((b) => b.textContent === text || b.getAttribute("aria-label") === text), text);
  (await button("Messages")).click();
  (await find(() => document.querySelector('.list [aria-label="Referrals"]'), "Referrals")).click();
  (await button("Accept")).click();
  const waiting = Boolean(await find(() => document.querySelector(".main").innerText.includes("Accepted, waiting to connect"), "the card waits"));
  const card = await find(() => document.querySelector(".thread .referral.met"), "the conversation");
  return { waiting, opened: card.innerText.split("\n").map((line) => line.replace(/ · .*/, "")).filter(Boolean) };
};

test("a request finds the right person, and accepting connects the two", { timeout: 400_000 }, async (t) => {
  const { Ana, Tom, Priya, Mei } = await town(t, ["Ana", "Tom", "Priya", "Mei"], [["Ana", "Tom"], ["Ana", "Priya"], ["Ana", "Mei"]], PORT, undefined, { referrals: { refresh: 500 } });
  await greeted([Ana, Tom], [Ana, Priya], [Ana, Mei]);
  await ok(Mei.at, "page-save", { title: "Bookkeeping", text: "Bookkeeper for Shopify sellers" });
  await ok(Priya.at, "page-save", { title: "", text: "Bookkeeper for online shops" });
  await ok(Ana.at, "note", { key: Priya.key, text: "Did our Shopify accounts" });
  await ok(Ana.at, "note", { key: Tom.key, text: "Wants a bookkeeper who knows Shopify" });
  const request = await asks(Tom, Ana);
  await until(() => refs(Ana).received[0].suggested.length === 2 && refs(Ana).received[0].suggested[0].says, "Ana's computer has both profiles");
  const { suggested } = refs(Ana).received[0];
  assert.deepEqual(suggested, [{ key: Priya.key, says: "Bookkeeper for online shops", note: "Did our Shopify accounts", made: 0, accepted: 0 }, { key: Mei.key, says: "Bookkeeper for Shopify sellers", note: "", made: 0, accepted: 0 }]);
  assert.equal((await call(Ana.at, "referral-introduce", { from: request.from, id: request.id, to: Tom.key, reason: WHY })).status, 400);
  assert.equal((await call(Ana.at, "referral-introduce", { from: request.from, id: request.id, to: Priya.key, reason: " " })).status, 400);
  const given = await introduces(Ana, request, Priya);
  assert.deepEqual([given.byName, given.asker, given.text, given.reason, given.state], ["Ana", "Tom", WANTED, WHY, "waiting"]);
  assert.equal((await call(Ana.at, "referral-introduce", { from: request.from, id: request.id, to: Priya.key, reason: WHY })).status, 409);
  const page = (await openBrowser(t, 390, 844))(`${Priya.url}/#key=${Priya.at.key}`, acceptOnPage);
  await until(() => refs(Priya).arrived[0].state === "connecting", "Priya accepts on her page");
  await until(() => Tom.with("Priya")?.introduced && Priya.with("Tom")?.introduced && state(Ana)[0] === "accepted", "Tom and Priya are connected, and Ana knows", 240);
  for (const [who, other] of [[Tom, "Priya"], [Priya, "Tom"]]) assert.deepEqual(who.with(other).introduced.map(({ name, text, reason }) => [name, text, reason]), [["Ana", WANTED, WHY]]);
  assert.deepEqual(refs(Tom).asked[0].given.map(({ name, byName, reason }) => [name, byName, reason]), [["Priya", "Ana", WHY]]);
  const seen = await page;
  assert.deepEqual([seen.waiting, seen.opened], [true, ["Introduced by Ana", "Request", WANTED, "Ana says", WHY]], "her page opens the conversation by itself");
  await Tom.say("Priya", "Hello Priya");
  await until(() => Priya.messages("Tom").length === 1, "Tom's message reaches Priya");
  await Priya.say("Tom", "Hello Tom");
  await until(() => Tom.messages("Priya").length === 2, "and hers reaches Tom");
  for (const who of [Tom, Priya]) await until(() => !JSON.parse(readFileSync(join(who.folder, "data.json"))).referrals.meetings.length, `${who.name}'s code is gone`);
  await ok(Ana.at, "referral-mark", { id: refs(Ana).made[0].id, mark: "helpful" });
  assert.equal(refs(Ana).made[0].mark, "helpful");
  assert.equal(Tom.view().topics.length, 0);

  const again = await asks(Tom, Ana, "Another Shopify bookkeeper");
  const second = await introduces(Ana, again, Priya, "You two know each other already");
  await answers(Priya, second, true);
  await until(() => Tom.with("Priya").introduced.length === 2 && Priya.with("Tom").introduced.length === 2 && state(Ana)[0] === "accepted", "two people already connected keep the conversation they have", 240);
  assert.deepEqual([Tom, Priya].map((who) => who.view().people.length), [2, 2]);
  assert.equal(Tom.messages("Priya").length, 2);
});

test("a decline, a closed request, a deletion, a stop and a block leave no trace with the person who asked", { timeout: 300_000 }, async (t) => {
  const { Ana, Tom, Priya } = await town(t, ["Ana", "Tom", "Priya"], [["Ana", "Tom"], ["Ana", "Priya"]], PORT + 10);
  await greeted([Ana, Tom], [Ana, Priya]);
  await ok(Ana.at, "note", { key: Priya.key, text: "Did our Shopify accounts" });
  const first = await asks(Tom, Ana);
  await answers(Priya, await introduces(Ana, first, Priya), false);
  await until(() => state(Ana)[0] === "declined", "Ana sees the decline");
  const later = async (what) => { await Ana.say("Tom", what); await until(() => Tom.messages("Ana").some((m) => m.text === what), "a later message reaches Tom"); };
  await later("After the decline");
  const clean = () => holdsNoneOf(everyFile(Tom.folder), ["Priya", Priya.key, WHY, "declined\":true", "Did our Shopify"]);
  clean();
  assert.deepEqual(refs(Tom).asked[0].given, []);

  const second = await asks(Tom, Ana, "Somebody for Shopify returns");
  await introduces(Ana, second, Priya, "Returns are her thing");
  await ok(Tom.at, "referral-close", { id: second.id });
  await until(() => !refs(Priya).arrived.some((one) => one.state === "waiting"), "closing the request withdraws it from Priya");
  assert.equal(refs(Ana).received.some((one) => one.id === second.id), false);
  assert.equal(state(Ana)[0], "none");

  await introduces(Ana, await asks(Tom, Ana, "A Shopify designer"), Priya, "She draws too");
  await ok(Ana.at, "referral-delete", { id: refs(Ana).made[0].id });
  await until(() => !refs(Priya).arrived.some((one) => one.state === "waiting"), "deleting it withdraws it from Priya");

  await ok(Priya.at, "referral-stop", { key: Ana.key, introductions: true });
  const third = await asks(Tom, Ana, "A Shopify tutor");
  await ok(Ana.at, "referral-introduce", { from: third.from, id: third.id, to: Priya.key, reason: "Patient and clear" });
  await Ana.say("Priya", "After the stop");
  await until(() => Priya.messages("Ana").length === 1 && !JSON.parse(readFileSync(join(Ana.folder, "data.json"))).people[Priya.key].refers, "a later message and the introduction have both arrived");
  assert.equal(refs(Priya).arrived.some((one) => one.state === "waiting"), false);
  assert.equal(state(Ana)[0], "waiting");
  await ok(Priya.at, "referral-stop", { key: Ana.key, introductions: false });
  await ok(Priya.at, "referral-settings", { introductions: false });
  await ok(Tom.at, "referral-close", { id: third.id });
  const fourth = await asks(Tom, Ana, "A Shopify expert");
  await until(() => Ana.with("Priya").takesReferrals.introductions === false, "Ana's computer knows Priya takes none");
  assert.deepEqual(refs(Ana).received[0].suggested, []);
  assert.equal((await call(Ana.at, "referral-introduce", { from: fourth.from, id: fourth.id, to: Priya.key, reason: WHY })).status, 409);
  await ok(Priya.at, "referral-settings", { introductions: true });
  await until(() => refs(Ana).received[0].suggested.length === 1, "and suggests her again");
  await introduces(Ana, fourth, Priya, "Back again");
  await later("Before the block");
  clean();
  await ok(Ana.at, "block", { key: Tom.key });
  await until(() => !refs(Priya).arrived.some((one) => one.state === "waiting"), "blocking Tom withdraws it from Priya");
  assert.deepEqual(refs(Ana).received, []);
  assert.equal(refs(Ana).made.length, 4);
});

test("a block between the two is never told, and no answer ends the introduction", { timeout: 400_000 }, async (t) => {
  const lasts = 100_000, names = ["Ana", "Tom", "Priya", "Mei", "Ben", "Katarina"];
  const { Ana, Tom, Priya, Mei, Ben, Katarina } = await town(t, names, [...names.slice(1).map((name) => ["Ana", name]), ["Tom", "Priya"], ["Tom", "Ben"]], PORT + 20, undefined, { referrals: { lasts } });
  await greeted(...[Tom, Priya, Mei, Ben, Katarina].map((one) => [Ana, one]), [Tom, Priya], [Tom, Ben]);
  await ok(Tom.at, "block", { key: Priya.key });
  await ok(Ben.at, "block", { key: Tom.key });
  const request = await asks(Tom, Ana);
  for (const [who, why] of [[Priya, "one"], [Ben, "two"], [Mei, "three"], [Katarina, "four"]]) { const given = await introduces(Ana, request, who, why); if (who !== Katarina) await answers(who, given, true); }
  await until(() => Mei.with("Tom")?.introduced && Tom.with("Mei")?.introduced, "the one nobody blocked connects", 110);
  for (const who of [Priya, Ben]) assert.equal(refs(who).arrived[0].state, "connecting");
  const states = () => Object.fromEntries(refs(Ana).made.map((one) => [one.toName, one.state]));
  await until(() => states().Mei === "accepted", "Ana knows");
  assert.deepEqual(states(), { Katarina: "waiting", Mei: "accepted", Ben: "waiting", Priya: "waiting" });
  await until(() => Object.values(states()).filter((one) => one === "none").length === 3, "the others end with no answer", 200);
  assert.deepEqual(states(), { Katarina: "none", Mei: "accepted", Ben: "none", Priya: "none" });
  await until(() => refs(Katarina).arrived[0].state === "none" && refs(Priya).arrived[0].state === "apart" && refs(Ben).arrived[0].state === "apart", "and so do their cards");
  assert.deepEqual([Tom.with("Priya"), Ben.with("Tom"), Priya.with("Tom").introduced, Tom.with("Ben").introduced, Tom.with("Katarina")], [undefined, undefined, undefined, undefined, undefined]);
  holdsNoneOf(everyFile(Tom.folder), ["Katarina", Katarina.key]);
  assert.deepEqual(refs(Tom).asked.flatMap((one) => one.given.map(({ name }) => name)), ["Mei"]);
});

test("an introduction and its answer reach people who are never online together", { timeout: 400_000 }, async (t) => {
  const { Ana, Tom, Priya, Hal } = await town(t, ["Ana", "Tom", "Priya", "Hal"], [["Ana", "Tom"], ["Ana", "Priya"], ["Priya", "Hal"], ["Ana", "Hal"], ["Tom", "Hal"]], PORT + 30);
  await greeted([Ana, Tom], [Ana, Priya], [Priya, Hal], [Ana, Hal]);
  const request = await asks(Tom, Ana);
  await until(() => Ana.file("Priya")?.holders.length && Priya.file("Ana")?.holders.length && Ana.file("Priya").theirs.length >= 90, "Ana and Priya know who holds");
  await Priya.stop();
  await until(() => !Ana.with("Priya").online, "Priya is offline");
  await ok(Ana.at, "referral-introduce", { from: request.from, id: request.id, to: Priya.key, reason: WHY });
  await until(() => Hal.waits("Priya").length, "Hal holds the introduction");
  holdsNoneOf(everyFile(Hal.folder), [WANTED, WHY]);
  await Ana.stop();
  await Priya.start();
  await until(() => refs(Priya).arrived.length, "Priya reads it with Ana offline");
  await answers(Priya, refs(Priya).arrived[0], false);
  await until(() => Object.values(Priya.state().outs).some((out) => out.key === Ana.key && !out.bare && out.with.length), "Hal holds her answer");
  await Priya.stop();
  await Ana.start();
  await until(() => state(Ana)[0] === "declined", "Ana reads it with Priya offline");
});

test("a computer can't answer, accept or meet for an introduction it has no part in", { timeout: 300_000 }, async (t) => {
  const { Ana, Tom, Priya } = await town(t, ["Ana", "Tom", "Priya"], [["Ana", "Tom"], ["Ana", "Priya"]], PORT + 40, undefined, { referrals: { keeps: 10 } });
  await greeted([Ana, Tom], [Ana, Priya]);
  await Tom.stop();
  await until(() => !Ana.with("Tom").online, "Tom's Moonlight has stopped");
  const net = await joinHolepunch(), heard = [], line = await lineTo(net, { pub: Tom.key, secret: Tom.secret }, Ana.key, (value) => { heard.push(value); return [{ ok: true }]; });
  t.after(async () => { await line.stop?.(); await net.stop(); });
  await until(() => Ana.with("Tom").online, "a bare computer stands in for him");
  const say = async (more) => { if (!line.open()) await until(line.open, "the bare computer is connected again"); return line.ask({ ask: "referral", ...more }); };
  const ids = Array.from({ length: 7 }, () => randomUUID());
  for (const ref of ids) assert.equal((await say({ kind: "request", ref, text: `Shopify ${"x".repeat(5000)}`, at: Date.now() + 1e9 })).ok, true);
  assert.equal(refs(Ana).received.length, 5);
  assert.ok(refs(Ana).received.every((one) => one.text.length === 300 && one.at <= Date.now()));
  for (const bad of [{ kind: "constructor" }, { kind: "request", ref: 5, text: "x" }, { kind: "request", ref: randomUUID(), text: "" }, { kind: "introduce", ref: "__proto__", text: "x", reason: "y" }]) assert.equal((await say(bad)).ok, false);
  const request = refs(Ana).received.at(-1);
  await introduces(Ana, request, Priya);
  const { id } = refs(Ana).made[0];
  const code = "A".repeat(43);
  for (const more of [{ kind: "answer", ref: id, accepted: true }, { kind: "met", ref: id }, { kind: "meet", ref: id, code, request: request.id, reason: "x" }, { kind: "known", code }, { kind: "withdraw", ref: id }]) await say(more);
  assert.equal(state(Ana)[0], "waiting");
  assert.deepEqual(JSON.parse(readFileSync(join(Ana.folder, "data.json"))).referrals.meetings, []);
  await answers(Priya, refs(Priya).arrived[0], false);
  await until(() => state(Ana)[0] === "declined", "Priya's own answer counts");
  const soon = "A later message";
  await Ana.say("Tom", soon);
  await until(() => heard.some((value) => value.text === soon), "a later message reaches the bare computer");
  holdsNoneOf(JSON.stringify(heard), ["Priya", Priya.key, WHY]);
  assert.deepEqual(heard.filter((value) => value.ask === "referral"), []);

  const meetings = () => JSON.parse(readFileSync(join(Ana.folder, "data.json"))).referrals.meetings.length, mine = async () => { await ok(Ana.at, "referral-ask", { text: "A joiner", to: [Tom.key] }); return refs(Ana).asked[0].id; };
  const meet = (to) => say({ kind: "meet", ref: randomUUID(), code: randomBytes(32).toString("base64url"), at: Date.now(), request: to, reason: "x" });
  const open = await mine();
  await meet(open);
  await until(() => meetings() === 1, "a code for an open request is used");
  await ok(Ana.at, "referral-close", { id: open });
  await until(() => meetings() === 0, "closing the request drops it");
  const shut = await mine();
  await ok(Ana.at, "referral-close", { id: shut });
  await meet(shut);
  await meet(await mine());
  await until(() => meetings() > 0, "a later code for another request is used");
  assert.equal(meetings(), 1);

  const month = 30 * 24 * 60 * 60_000, late = async (names) => { for (const name of names) await say({ kind: "introduce", ref: randomUUID(), text: "x", name, reason: "y", at: Date.now() - month + 1500 }); await until(() => refs(Ana).arrived.length && refs(Ana).arrived.every((one) => one.state === "none"), "introductions sent almost a month late end at once", 90); };
  await late(["1", "2", "3", "4", "5", "6", "7", "8"]);
  await late(["9", "10", "11", "12", "13", "14", "15", "16"]);
  assert.deepEqual(refs(Ana).arrived.map((one) => one.asker), ["16", "15", "14", "13", "12", "11", "10", "9", "8", "7"]);
});

test("an introduction accepted after the request has ended by itself still connects the two", { timeout: 500_000 }, async (t) => {
  const lasts = 160_000, { Ana, Tom, Priya } = await town(t, ["Ana", "Tom", "Priya"], [["Ana", "Tom"], ["Ana", "Priya"]], PORT + 50, undefined, { referrals: { lasts } });
  await greeted([Ana, Tom], [Ana, Priya]);
  const request = await asks(Tom, Ana), { at } = refs(Tom).asked[0];
  await new Promise((done) => setTimeout(done, at + lasts - 25_000 - Date.now()));
  const given = await introduces(Ana, request, Priya);
  await until(() => !refs(Tom).asked.length, "Tom's request ends by itself");
  await answers(Priya, given, true);
  await until(() => Tom.with("Priya")?.introduced && Priya.with("Tom")?.introduced && state(Ana)[0] === "accepted", "Tom and Priya are connected, and Ana knows", lasts / 1000);
  assert.deepEqual(refs(Tom).asked.map((one) => [Boolean(one.closed), one.given.map(({ name }) => name)]), [[true, ["Priya"]]]);
  await ok(Priya.at, "block", { key: Tom.key });
  await ok(Priya.at, "unblock", { key: Tom.key });
  assert.equal(Priya.with("Tom").introduced?.[0].reason, WHY, "the introduction is still in the conversation after a block is undone");
  await Ana.stop();
  await until(() => !Tom.with("Ana").online, "Ana's Moonlight has stopped");
  const net = await joinHolepunch(), line = await lineTo(net, { pub: Ana.key, secret: Ana.secret }, Tom.key), { id, closed } = refs(Tom).asked[0];
  t.after(async () => { await line.stop?.(); await net.stop(); });
  await until(() => Tom.with("Ana").online, "a bare computer stands in for her");
  const meet = async () => { if (!line.open()) await until(line.open, "the bare computer is connected again"); return line.ask({ ask: "referral", kind: "meet", ref: randomUUID(), code: randomBytes(32).toString("base64url"), at: Date.now(), request: id, reason: "x" }); };
  const meetings = () => JSON.parse(readFileSync(join(Tom.folder, "data.json"))).referrals.meetings.length;
  await meet();
  assert.equal(meetings(), 1, "a code is taken for one more stretch after the request ends");
  await new Promise((done) => setTimeout(done, closed + lasts + 1000 - Date.now()));
  await meet();
  assert.equal(meetings(), 1, "and refused after that, though the request is still listed");
});

test("a changed introducer can't fill a computer with meetings, contacts or names", { timeout: 400_000 }, async (t) => {
  const { Ana, Tom, Priya } = await town(t, ["Ana", "Tom", "Priya"], [["Ana", "Tom"], ["Ana", "Priya"]], PORT + 60);
  await greeted([Ana, Tom], [Ana, Priya]);
  await Promise.all([Tom.stop(), Priya.stop()]);
  await until(() => !Ana.with("Tom").online && !Ana.with("Priya").online, "both have stopped");
  const net = await joinHolepunch(), lineAs = (who) => lineTo(net, { pub: who.key, secret: who.secret }, Ana.key), lines = { Tom: await lineAs(Tom), Priya: await lineAs(Priya) };
  t.after(async () => { for (const line of Object.values(lines)) await line.stop?.(); await net.stop(); });
  await until(() => Ana.with("Tom").online && Ana.with("Priya").online, "bare computers stand in for both");
  const say = async (name, more) => { if (!lines[name].open()) await until(lines[name].open, `${name}'s bare computer is connected again`); return lines[name].ask({ ask: "referral", ...more }); };
  const kept = () => JSON.parse(readFileSync(join(Ana.folder, "data.json"))), given = () => refs(Ana).asked[0].given.length;
  await ok(Ana.at, "referral-ask", { text: "A joiner", to: [Tom.key] });
  const request = refs(Ana).asked[0].id, meet = (code, at = Date.now()) => say("Tom", { kind: "meet", ref: randomUUID(), code, at, request, reason: "x".repeat(500) });
  for (let i = 0; i < 30; i++) { const code = randomBytes(32).toString("base64url"); await meet(code); await say("Priya", { kind: "known", code }); }
  assert.deepEqual([given(), kept().referrals.meetings.length], [20, 0], "one person's introductions for one request stop at 20");

  await ok(Ana.at, "referral-ask", { text: "A plasterer", to: [Tom.key] });
  const second = refs(Ana).asked[0].id, code = randomBytes(32).toString("base64url");
  await say("Tom", { kind: "meet", ref: randomUUID(), code: randomBytes(32).toString("base64url"), at: Date.now() - 31 * 24 * 60 * 60_000, request: second, reason: "x" });
  assert.equal(kept().referrals.meetings.length, 0, "a code for an introduction over 30 days old is refused");
  await say("Tom", { kind: "meet", ref: randomUUID(), code, at: Date.now(), request: second, reason: "x" });
  const mine = () => kept().referrals.meetings[0], names = async () => { await ok(Ana.at, "note", { key: Priya.key, text: "" }); return Object.values(kept().via ?? {}).filter((via) => via === mine().keys.pub).length; };
  const arrive = await meeting(t, net, { word: code, keys: mine().keys }, 1, "referral ");
  for (let i = 0; i < 25; i++) await arrive(`Name ${i}`);
  await untilTold(async () => (await names()) >= 10, "names on the code are read", 120);
  await new Promise((done) => setTimeout(done, 20_000));
  assert.equal(await names(), 10, "no more than 10 names on one code are kept");
});
