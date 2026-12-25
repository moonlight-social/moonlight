import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { call, lineTo, ok, openPage, until } from "./help.mjs";

test("messages are answered, edited and deleted, and posts are edited, on every computer that holds them", { timeout: 720_000 }, async (t) => {
  const folders = [0, 1, 2].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), port = Number(process.env.PORT ?? 8976);
  let sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: port + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const word = `test-${randomUUID()}`, [a, , c] = sites, b = () => sites[1];
  await ok(a, "name", { name: "Rowan" }); await ok(b(), "name", { name: "Mirren" }); await ok(c, "name", { name: "Isla" });
  await Promise.all(sites.map(openPage));
  for (const site of sites) await ok(site, "look", { words: word, text: "profile" });
  await until(() => a.view().seen.length === 2 && b().view().seen.length && c.view().seen.length, "A sees B and C", 270);
  for (const seen of a.view().seen) await ok(a, "ask", { pub: seen.pub });
  await until(() => b().view().asking.length && c.view().asking.length, "B and C are asked", 270);
  await ok(b(), "accept", { pub: b().view().asking[0].pub }); await ok(c, "accept", { pub: c.view().asking[0].pub });
  await until(() => a.view().people.length === 2 && a.view().people.every((p) => p.online && p.name) && b().view().people[0]?.online && c.view().people[0]?.online, "A is connected to B and to C", 270);
  const A = () => a.view().people.find((p) => p.name === "Mirren"), B = () => b().view().people[0], key = A().key;

  await ok(a, "message", { key, text: "Saturday at tne?" });
  await until(() => B().messages.length === 1, "A's message arrives");
  const first = A().messages[0].id;
  await ok(b(), "message", { key: B().key, text: "Ten?", re: { id: first, mine: false } });
  await until(() => A().messages.length === 2, "B's reply arrives");
  assert.deepEqual([B().messages[1].re, A().messages[1].re], [{ id: first, mine: false }, { id: first, mine: true }], "each side has the reply point at the same message, as theirs or its own");
  await ok(a, "message-edit", { key, id: first, mine: true, text: "Saturday at ten?" });
  await until(() => B().messages[0].edited, "A's edit reaches B");
  assert.deepEqual([B().messages[0].text, A().messages[0].text, A().messages[0].waiting], ["Saturday at ten?", "Saturday at ten?", false]);
  assert.equal((await call(a, "message-edit", { key, id: A().messages[1].id, mine: true, text: "Not mine" })).status, 404, "A can't edit what B wrote");

  const media = (await (await ok(a, "media", Buffer.alloc(300_000, 7), "image/jpeg")).json()).id;
  await ok(a, "message", { key, text: "The view", media });
  await until(() => B().messages[2]?.media?.have, "a photo reaches B");
  assert.ok(readdirSync(folders[1], { recursive: true }).some((name) => name.endsWith(media)), "B's computer holds the photo");
  await ok(a, "message-delete", { key, id: A().messages[2].id, mine: true });
  await until(() => B().messages[2].gone, "A deletes it, and it goes from B");
  assert.deepEqual([B().messages[2].text, B().messages[2].media, existsSync(join(folders[0], "media", media)), readdirSync(folders[1], { recursive: true }).some((name) => name.includes(media))], ["", undefined, false, false], "with its words, and its file from both computers");
  await ok(b(), "message-delete", { key: B().key, id: first, mine: false });
  assert.deepEqual([B().messages.length, A().messages.length, A().messages[0].text], [2, 3, "Saturday at ten?"], "B deleting A's message removes B's copy alone");

  const G = (site) => site.view().groups[0];
  await ok(a, "group-create", { name: "Darkroom", members: a.view().people.map((p) => p.key) });
  await until(() => G(b()) && G(c), "a group reaches B and C");
  await ok(a, "group-message", { group: G(a).id, text: "Hello al" });
  await until(() => G(b()).messages.length === 1 && G(c).messages.length === 1, "A's message reaches the group");
  const hello = G(a).messages[0].id;
  await ok(b(), "group-message", { group: G(b()).id, text: "Hi", re: hello });
  await until(() => G(a).messages.length === 2 && G(c).messages.length === 2, "B's reply reaches the group");
  assert.deepEqual([G(a), G(b()), G(c)].map((g) => g.messages[1].re.id), [hello, hello, hello], "every member has the reply point at A's message");
  await ok(a, "group-message-edit", { group: G(a).id, id: hello, text: "Hello all" });
  await ok(b(), "group-message-edit", { group: G(b()).id, id: G(b()).messages[1].id, text: "Hi there" });
  await until(() => [G(a), G(b()), G(c)].every((g) => g.messages.every((m) => m.edited)), "both edits reach every member");
  assert.deepEqual([G(a), G(b()), G(c)].map((g) => g.messages.map((m) => m.text)), Array(3).fill(["Hello all", "Hi there"]));
  assert.equal((await call(c, "group-message-edit", { group: G(c).id, id: hello, text: "Changed" })).status, 404, "C can't edit what A wrote");
  await ok(a, "group-message-delete", { group: G(a).id, id: G(a).messages[1].id });
  await until(() => G(b()).messages[1].gone && G(c).messages[1].gone, "the person who made the group deletes B's message for everyone");

  await ok(a, "post-create", { text: "First ligt" });
  await until(() => B().posts?.length === 1, "a post reaches B");
  await ok(a, "post-edit", { id: a.view().posts[0].id, text: "First light" });
  await until(() => B().posts[0].text === "First light", "its edit reaches B");
  assert.equal(B().posts[0].edited, true);
  assert.equal((await call(a, "post-edit", { id: a.view().posts[0].id, text: " " })).status, 400, "a post can't be left empty");

  await b().stop();
  await until(() => !A().online, "B stops");
  await ok(a, "message-edit", { key, id: first, mine: true, text: "Sunday at ten?" });
  assert.equal(A().messages[0].waiting, true, "an edit waits for B");
  await ok(a, "message", { key, text: "tpyo" });
  await ok(a, "message-edit", { key, id: A().messages.at(-1).id, mine: true, text: "Bring a coat" });
  assert.equal(A().messages.at(-1).edited, undefined, "a message no one has had yet is changed without a mark");
  await ok(a, "message", { key, text: "Never mind" });
  await ok(a, "message-delete", { key, id: A().messages.at(-1).id, mine: true });
  assert.equal(A().messages.length, 4, "and one deleted before it went is gone");
  await ok(a, "message-delete", { key, id: A().messages[0].id, mine: true });
  sites[1] = await startSite({ folder: folders[1], port: port + 1 });
  await openPage(b());
  await until(() => A().online && A().messages.every((m) => !m.waiting), "B is back and has every change", 270);
  assert.deepEqual(B().messages.map((m) => m.text), ["Ten?", "", "Bring a coat"], "B gets the message as it was last written, and none of what was deleted");
});

test("a hostile connection changes only its own messages, and none that were deleted come back", { timeout: 450_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()], [mine, group, away] = [randomUUID(), randomUUID(), randomUUID()], [second, early] = [randomUUID(), randomUUID()], isla = (await newKeys()).pub, at = Date.now();
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan",
    people: { [mallory.pub]: { name: "Mallory", text: "", mayPhoto: true, messages: [{ mine: true, id: mine, text: "Rowan's own", at }] }, [isla]: { name: "Isla", text: "", messages: [] } },
    joined: { [`${mallory.pub}:${away}`]: { host: mallory.pub, id: away, name: "Darkroom", names: [], messages: [{ id: mine, mine: true, name: "Rowan", text: "Rowan's own", at }] } },
    groups: { [group]: { name: "Allotment", members: [mallory.pub], messages: [{ id: mine, by: "me", text: "Rowan's own", at, left: [] }, { id: second, by: "me", text: "Second", at, left: [] }] }, [randomUUID()]: { name: "Walkers", members: [isla], messages: [{ id: early, by: "me", text: "Said before Mallory joined", at, left: [] }] } } }));
  const a = await startSite({ folder, port: Number(process.env.PORT ?? 8976) + 3 }), net = await joinHolepunch(), heard = [], line = await lineTo(net, mallory, rowan.pub, (value) => { heard.push(value); return [{ ok: value.message !== second }]; });
  t.after(async () => { await line.stop(); await Promise.all([a.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(a);
  await until(() => a.view().people[0].online && line.open(), "Mallory's line to Rowan is open", 270);
  const chat = () => a.view().people[0].messages, own = () => a.view().groups.find((g) => g.name === "Allotment").messages, theirs = () => a.view().groups.find((g) => g.name === "Darkroom").messages, key = mallory.pub;

  for (const value of [{ text: "Changed" }, { gone: true }]) { await line.ask({ ask: "revise", message: mine, ...value }); await line.ask({ ask: "group-revise", group, message: mine, ...value }); }
  await line.ask({ ask: "group-fix", group: away, message: mine, own: true, text: "Changed" });
  await line.ask({ ask: "group-fix", group: away, message: mine, text: "Changed" });
  assert.deepEqual([chat(), own(), theirs()].map(([m]) => [m.text, m.gone, m.edited]), Array(3).fill(["Rowan's own", undefined, undefined]), "Rowan's own words can't be rewritten or deleted by Mallory");

  const id = randomUUID();
  await line.ask({ ask: "message", text: "Unwanted" }, id);
  assert.equal(chat().length, 2, "Mallory's message arrives");
  await ok(a, "message-delete", { key, id, mine: false });
  assert.equal((await line.ask({ ask: "message", text: "Unwanted" }, id)).ok, true, "sent again, it is answered as already received");
  assert.equal(chat().length, 1, "and stays deleted");

  const say = (stamp, text) => line.ask({ ask: "group-say", group: away, message: { id, stamp, name: "Isla", text } });
  await say("first", "From Isla");
  await say("second", "Not from Isla");
  await line.ask({ ask: "group-fix", group: away, message: id, stamp: "second", text: "Not from Isla" });
  assert.equal(theirs()[1].text, "From Isla", "a later message under the same id can't rewrite the first");
  await line.ask({ ask: "group-fix", group: away, message: id, stamp: "first", text: "From Isla, corrected" });
  assert.deepEqual([theirs()[1].text, theirs()[1].edited], ["From Isla, corrected", true], "and the first can still be corrected");

  for (const value of [{ message: { id: 1 } }, { message: id, text: { a: 1 } }, { message: null, gone: true }, { message: id, text: 7 }]) await line.ask({ ask: "revise", ...value });
  await line.ask({ ask: "message", text: "Still here", re: { id: { a: 1 }, mine: "x" } });
  assert.deepEqual([chat().length, chat().at(-1).text, chat().at(-1).re], [2, "Still here", undefined], "odd types are ignored");

  const groupId = (name) => a.view().groups.find((g) => g.name === name).id;
  await ok(a, "group-message-edit", { group: groupId("Allotment"), id: second, text: "Refused" });
  await ok(a, "group-message-edit", { group: groupId("Allotment"), id: mine, text: "Corrected" });
  await until(() => heard.some((v) => v.ask === "group-fix" && v.text === "Corrected"), "one refused edit doesn't hold up the next");
  await ok(a, "group-members", { group: groupId("Walkers"), members: [isla, key] });
  await ok(a, "group-message-edit", { group: groupId("Walkers"), id: early, text: "Said before Mallory joined, edited" });
  for (const text of ["Welcome", "Welcome again"]) {
    await ok(a, "group-message", { group: groupId("Walkers"), text });
    await until(() => heard.some((v) => v.ask === "group-say" && v.message.text === text), `Mallory gets "${text}"`);
  }
  assert.ok(!JSON.stringify(heard).includes("Said before"), "a new member is never sent what was said before they joined");
});
