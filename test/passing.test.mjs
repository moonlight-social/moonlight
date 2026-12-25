import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { newKeys } from "../src/seal.js";
import { joinHolepunch } from "../src/holepunch.js";
import { call, lineTo, ok, openBrowser, openPage, step, until } from "./help.mjs";

const MINUTES = 300_000, DAY = 86_400_000;
const known = (name) => ({ name, text: "", mayPhoto: true, shares: true, messages: [] });
async function pair(t, base, limits = {}) {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), [me, them] = [await newKeys(), await newKeys()];
  writeFileSync(join(folders[0], "data.json"), JSON.stringify({ ownerKey: randomUUID(), me, name: "Rowan", people: { [them.pub]: known("Mirren") } }));
  writeFileSync(join(folders[1], "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: them, name: "Mirren", people: { [me.pub]: known("Rowan") } }));
  const ports = [0, 1].map((i) => Number(process.env.PORT ?? 8990) + base + i), sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: ports[i], limits })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  await Promise.all(sites.map(openPage));
  const [a, b] = sites, A = () => a.view().people[0], B = () => b.view().people[0];
  await until(() => A().online && B().online, "Rowan and Mirren are connected", 270);
  const upload = async (bytes, type = "image/jpeg") => (await (await ok(a, "media", bytes, type)).json()).id;
  const send = (body) => ok(a, "message", { key: A().key, text: "", ...body });
  const files = (n, name) => (existsSync(join(folders[n], name)) ? readdirSync(join(folders[n], name), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length : 0);
  return { a, b, A, B, upload, send, files, folders };
}

test("a chat's messages vanish from both computers a set time after they are seen", { timeout: 450_000 }, async (t) => {
  const { a, b, A, B, upload, send, files, folders } = await pair(t, 0, { pace: 0.03 });
  await send({ text: "Stays" });
  await ok(a, "fade", { key: A().key, after: MINUTES });
  await until(() => B().fade === MINUTES, "the timer Rowan sets is set for Mirren too");
  assert.equal((await call(a, "fade", { key: A().key, after: 1000 })).status, 400, "a time not on the list is refused");
  await send({ text: "Goes" });
  await send({ media: await upload(randomBytes(4000)) });
  await until(() => B().messages.length === 3 && B().messages[2].media.have, "two messages arrive");
  await new Promise((r) => setTimeout(r, 12_000));
  assert.deepEqual([A().messages.length, B().messages.length], [3, 3], "unseen, they stay on both computers past their time");
  await ok(b, "read", { key: B().key });
  await until(() => A().messages.length === 1 && B().messages.length === 1, "once seen, they vanish from both", 40);
  assert.deepEqual([A().messages[0].text, B().messages[0].text, files(0, "media"), files(1, "said")], ["Stays", "Stays", 0, 0], "with the photo, and the message from before the timer stays");
  assert.ok(!folders.some((folder) => readFileSync(join(folder, "data.json"), "utf8").includes("Goes")), "and nothing of them is left in either computer's data");
  await ok(b, "fade", { key: B().key, after: 0 });
  await until(() => A().fade === 0, "either person can turn it off");
  await send({ text: "Stays too" });
  await until(() => B().messages.length === 2, "a later message arrives");
  await ok(b, "read", { key: B().key });
  await new Promise((r) => setTimeout(r, 15_000));
  assert.equal(B().messages.length, 2, "and stays");
});

test("a view-once photo opens a single time, and then both computers delete it", { timeout: 300_000 }, async (t) => {
  const { a, b, A, B, upload, send, files, folders } = await pair(t, 4), photo = randomBytes(5000);
  assert.equal((await call(a, "message", { key: A().key, text: "Only words", once: true })).status, 400, "only a photo or video can be view once");
  await send({ text: "For your eyes", media: await upload(photo), once: true });
  await until(() => B().messages[0]?.media.have, "it arrives");
  const m = B().messages[0];
  assert.deepEqual([m.once, m.kind, m.opened], [true, "photo", false]);
  for (const [site, person] of [[a, A], [b, B]]) {
    assert.equal((await call(site, "media-get", { key: person().key, id: m.media.id, said: true })).status, 404, "no other route opens it");
    assert.equal((await call(site, "file-open", { key: person().key, id: m.media.id })).status, 404);
  }
  assert.equal((await call(a, "once-open", { key: A().key, id: A().messages[0].id })).status, 404, "nor can its sender");
  assert.equal((await call(a, "message-edit", { key: A().key, id: A().messages[0].id, mine: true, text: "Changed" })).status, 404, "nor change it");
  const [one, two] = await Promise.all([1, 2].map(() => call(b, "once-open", { key: B().key, id: m.id })));
  assert.deepEqual([one.status, two.status].sort(), [200, 404], "asked for twice at once, it opens once");
  assert.ok(Buffer.from(await (one.ok ? one : two).arrayBuffer()).equals(photo));
  await until(() => A().messages[0].opened, "Rowan sees it was opened");
  assert.deepEqual([files(0, "media"), files(1, "said"), A().messages[0].text, B().messages[0].text, B().messages[0].media], [0, 0, "", "", undefined], "and it is gone from both computers, with its words");
  assert.ok(!folders.some((folder) => readFileSync(join(folder, "data.json"), "utf8").includes("For your eyes")));
});

test("a story reaches connections, can be answered, and is gone from every computer when its day ends", { timeout: 300_000 }, async (t) => {
  const { a, b, A, B, upload, files } = await pair(t, 8, { storyLasts: 40_000 }), photo = randomBytes(6000);
  await ok(a, "story-create", { text: "First light", media: await upload(photo) });
  await ok(a, "story-create", { text: "Words alone" });
  await until(() => B().stories.length === 2 && B().stories[0].media[0]?.have, "both stories reach Mirren");
  assert.deepEqual([B().stories.map((x) => x.text), (B().posts ?? []).length, a.view().posts.length], [["First light", "Words alone"], 0, 0], "apart from posts");
  const got = await ok(b, "media-get", { key: B().key, id: B().stories[0].media[0].id });
  assert.ok(Buffer.from(await got.arrayBuffer()).equals(photo));
  await ok(b, "story-read", { key: B().key, id: B().stories[1].id });
  assert.equal(B().storyAt, B().stories[1].at);
  await ok(b, "message", { key: B().key, text: "Lovely", story: B().stories[0].id });
  await until(() => A().messages[0]?.text === "Lovely", "Mirren's reply arrives as a message");
  assert.equal(A().messages[0].story, true, "marked as a reply to a story");
  await ok(a, "story-delete", { id: a.view().stories[1].id });
  await until(() => B().stories.length === 1, "a story deleted early goes from Mirren's computer");
  await ok(b, "hide", { on: true });
  await until(() => B().stories.length === 0 && a.view().stories.length === 0, "the other ends on both, though Mirren is offline", 60);
  assert.deepEqual([files(0, "media"), files(1, "kept")], [0, 0], "with its photo");
  await ok(b, "hide", { on: false });
  await until(() => B().online, "Mirren returns", 270);
  for (let n = 0; n < 20; n++) await ok(a, "story-create", { text: `Story ${n}` });
  assert.equal((await call(a, "story-create", { text: "One more" })).status, 400, "20 stories at a time");
  await until(() => B().stories.length === 20, "all 20 arrive");
  await ok(a, "share", { key: A().key, on: false });
  await until(() => B().stories.length === 0, "and go when Rowan takes Mirren's access away");
});

test("an older Moonlight never gets a passing message, and a hostile one can't misuse them", { timeout: 300_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, mallory] = [await newKeys(), await newKeys()];
  let site, net, line;
  t.after(async () => { await line?.stop(); await Promise.all([site?.stop(), net?.stop()]); rmSync(folder, { recursive: true, force: true }); });
  const kept = { mine: true, id: randomUUID(), text: "Rowan's own", at: Date.now() };
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: rowan, name: "Rowan", people: { [mallory.pub]: { ...known("Mallory"), messages: [kept] } } }));
  site = await startSite({ folder, port: Number(process.env.PORT ?? 8990) + 12, limits: { pace: 0.00001 } });
  net = await joinHolepunch();
  const heard = [];
  let future = Date.now() + 10 * DAY;
  line = await lineTo(net, mallory, rowan.pub, (sent) => { heard.push(sent); return [sent.ask === "posts" ? { ok: true, posts: [], stories: [{ id: randomUUID(), at: future, text: "From next week" }, { id: randomUUID(), at: Date.now() - 2 * DAY, text: "Long over" }, { id: "../x", at: Date.now(), text: "Bad" }] } : { ok: ["message", "hello", "news"].includes(sent.ask) }]; });
  await openPage(site);
  const M = () => site.view().people[0];
  await until(() => M().online && line.open(), "an older copy is connected to Rowan", 270);
  await ok(site, "fade", { key: M().key, after: MINUTES });
  await ok(site, "message", { key: M().key, text: "Should vanish" });
  await until(() => M().messages[1].old, "the message waits for Mallory to update");
  await ok(site, "fade", { key: M().key, after: 0 });
  await ok(site, "message", { key: M().key, text: "Ordinary" });
  await until(() => !M().messages[2].waiting, "an ordinary one still arrives");
  assert.ok(!heard.some((sent) => sent.ask === "message" && sent.text === "Should vanish"), "and the passing one was never sent as an ordinary one");
  await line.ask({ ask: "seen", messages: [kept.id, M().messages[2].id] });
  await new Promise((r) => setTimeout(r, 6000));
  assert.deepEqual(M().messages.filter((m) => !m.waiting).map((m) => m.text), ["Rowan's own", "Ordinary"], "saying an ordinary message was seen deletes nothing");
  for (const bad of [{ after: 5 }, { after: "300000" }, { after: MINUTES, at: "now" }]) assert.equal((await line.ask({ ask: "fade", at: Date.now(), ...bad })).ok, false);
  assert.equal((await line.ask({ ask: "passing", once: true, text: "No photo" })).ok, false);
  assert.equal((await line.ask({ ask: "posts" })).stories, undefined, "a copy that doesn't ask for stories isn't sent any");
  await line.ask({ ask: "hello", name: "Mallory", shares: true });
  await until(() => M().stories.length === 1, "of three stories, only the one in date is kept");
  assert.ok(M().stories[0].at <= Date.now(), "and it can't be dated ahead to last longer");
  step("done");
});

async function useThem() {
  const wait = async (find, seconds = 10) => { for (let n = 0; n < seconds * 20; n++) { const found = find(); if (found) return found; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`waited for ${find}`); };
  const button = (name) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent).startsWith(name)), viewer = () => document.querySelector("dialog.viewer[open]"), out = {};
  (await wait(() => button("Rowan's story, new"))).click();
  out.story = (await wait(() => viewer()?.querySelector(".told"))).textContent;
  await wait(() => !viewer(), 12);
  out.seen = Boolean(await wait(() => button("Rowan's story") && !button("Rowan's story, new")));
  location.hash = "";
  [...document.querySelectorAll("nav button")].find((b) => b.textContent.startsWith("Messages")).click();
  (await wait(() => document.querySelector(".row"))).click();
  (await wait(() => button("View photo"))).click();
  out.photo = (await wait(() => viewer()?.querySelector(".scene img")?.naturalWidth && viewer().querySelector(".scene img"))).naturalWidth;
  out.words = viewer().querySelector(".says").textContent;
  viewer().querySelector('[aria-label="Close"]').click();
  await wait(() => document.querySelector(".bub")?.textContent.includes("Opened"));
  await wait(() => !document.body.textContent.includes("Just for you"));
  out.left = [Boolean(viewer()), Boolean(button("View photo"))];
  return out;
}
test("the page plays a story to its end and shows a view-once photo a single time", { timeout: 300_000 }, async (t) => {
  const { a, b, B, upload, send } = await pair(t, 14);
  await ok(a, "story-create", { text: "Open tonight" });
  await send({ text: "Just for you", media: await upload(readFileSync(new URL("../public/favicon.png", import.meta.url)), "image/png"), once: true });
  await until(() => B().stories.length === 1 && B().messages[0]?.media?.have, "both reach Mirren");
  const seen = await (await openBrowser(t, 390, 844))(`${b.url}/#key=${b.key}`, useThem);
  assert.ok(seen.photo > 0);
  assert.deepEqual({ ...seen, photo: 0 }, { story: "Open tonight", seen: true, photo: 0, words: "Just for you", left: [false, false] });
});
