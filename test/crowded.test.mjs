import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { lineTo, openBrowser, step, until } from "./help.mjs";
import { creatorWith, crowd, film, follows } from "./crowd.mjs";

const PORT = Number(process.env.PORT ?? 12160);

const openContacts = async () => {
  const find = async (pick, what) => { for (let i = 0; i < 1000; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 10)); } throw new Error(`never: ${what}`); };
  const button = (label) => find(() => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label), label);
  (await button("Profile")).click();
  (await button("100,000 Followers")).click();
  const count = (await find(() => document.querySelector(".followers") && document.querySelector(".seg [aria-pressed=true]"), "the followers")).textContent, rows = () => document.querySelectorAll(".followers .contact").length, first = rows(), opened = performance.now();
  (await button("Show more")).click();
  await find(() => rows() > first, "more followers");
  const search = document.querySelector("[data-keep=followers]"), more = rows();
  search.value = "Walker 99999";
  search.dispatchEvent(new Event("input"));
  await find(() => rows() === 1, "the one searched for");
  return { count, first, more, found: document.querySelector(".followers strong").textContent, supporters: document.querySelector(".supporters h2").textContent, opened };
};

test("with 100,000 followers Moonlight starts and opens Followers in under 3 seconds", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), day = Math.floor(Date.now() / 86_400_000);
  const days = Object.fromEntries(Array.from({ length: 14 }, (_, n) => [day - n, 40_000 + n]));
  writeFileSync(join(folder, "followers.json"), JSON.stringify(Object.fromEntries(Array.from({ length: 100_000 }, (_, n) => [randomBytes(32).toString("base64url"), { name: `Walker ${n}`, at: 1, days, ...(n % 1000 === 0 && { helps: true, picks: "11" }) }]))));
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: {} }));
  const open = await openBrowser(t, 1100, 800), began = Date.now(), a = await startSite({ folder, port: PORT }), started = Date.now() - began;
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const { opened, ...seen } = await open(`${a.url}/#key=${a.key}`, openContacts);
  step(`started in ${started} ms, and Followers was open ${Math.round(opened)} ms after the page was asked for`);
  assert.deepEqual(seen, { count: "Followers 100,000", first: 50, more: 100, found: "Walker 99999", supporters: "100 supporters" });
  assert.ok(started + opened < 3000);
});

test("followers on the version before are served over their own link, in turns", { timeout: 600_000 }, async (t) => {
  const make = await crowd(t, PORT + 1), { rowan, keys } = await creatorWith(make, { followers: 2, places: 1 }, { turn: 20_000 }), video = film(900_000), net = await joinHolepunch();
  const id = await rowan.post("The harbour", video), lines = await Promise.all(keys.map((me) => lineTo(net, me, rowan.key)));
  t.after(async () => { await Promise.all(lines.map((line) => line.stop())); await net.stop(); });
  for (const which of [0, 1]) {
    await until(() => lines.some((line) => line.open() && !line.served), `follower ${which + 1} has a turn`, 240);
    const line = lines.find((one) => one.open() && !one.served), { posts } = await line.ask({ ask: "posts", stories: true });
    assert.ok(lines.filter((one) => one.open()).length === 1, "one place, so one at a time");
    assert.equal(posts[0].text, "The harbour");
    assert.ok((await line.ask({ ask: "media", media: id, from: 0 })).bytes.equals(video.subarray(0, 400_000)));
    line.served = true;
  }
});

test("someone who follows a creator on the version before gets their posts over the link", { timeout: 300_000 }, async (t) => {
  const make = await crowd(t, PORT + 5), creator = await newKeys(), video = film(300_000), id = randomUUID(), net = await joinHolepunch();
  const post = { id: randomUUID(), at: Date.now(), text: "The harbour", media: [{ id, type: "video/webm", size: video.length }], likes: {}, liked: null, comments: [] };
  const mirren = await make("Mirren", follows({ pub: creator.pub }));
  const line = await lineTo(net, creator, mirren.key, ({ ask }) => (ask === "posts" ? [{ ok: true, posts: [post], stories: [] }] : ask === "media" ? [{ ok: true }, video] : [{ ok: ask === "hello" }]));
  t.after(async () => { await line.stop(); await net.stop(); });
  await until(() => line.open(), "Mirren's copy links to the creator's");
  assert.equal((await line.ask({ ask: "hello", name: "Rowan", shares: true })).ok, true);
  await until(() => mirren.has(creator.pub, "The harbour"), "Mirren has the post");
  assert.ok((await mirren.file(creator.pub, id)).equals(video), "whole");
  assert.equal(mirren.person(creator.pub).canHelp, undefined, "and isn't offered Help share yet");
});

const helpOut = async () => {
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${what}`); };
  const button = (label) => find(() => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label), label);
  const box = (label) => find(() => [...document.querySelectorAll("label")].find((l) => l.textContent.startsWith(label))?.querySelector("input"), label);
  const helping = () => [...document.querySelectorAll("h2")].some((h) => h.textContent === "Helping share");
  (await button("Settings")).click();
  const places = await box("Direct sharing"), before = helping();
  places.value = "120";
  places.dispatchEvent(new Event("change"));
  (await button("Profile")).click();
  (await button("1 Following")).click();
  const rows = () => [...document.querySelectorAll(".contact")], row = (await find(() => rows().find((r) => r.textContent.includes("Mirren")), "Mirren")), kind = () => rows().find((r) => r.textContent.includes("Mirren"))?.querySelector(".kind")?.textContent ?? "";
  const unticked = kind();
  row.querySelector("[aria-label=More]").click();
  (await button("More")).click();
  const tick = await box("Help share"), words = tick.closest("label").innerText.split("\n"), off = tick.checked;
  tick.click();
  (await button("Profile")).click();
  (await button("1 Following")).click();
  await find(() => kind() === "Supporting", "Supporting");
  (await button("Settings")).click();
  const upload = await box("Upload a day, GB");
  upload.value = "3";
  upload.dispatchEvent(new Event("change"));
  return { before, unticked, words, off, places: (await box("Direct sharing")).value, after: helping() };
};

test("a follower ticks Help share, and Settings changes what is shared", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), mirren = await newKeys(), visits = (await newKeys()).pub;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", openFollow: true, people: { [mirren.pub]: { name: "Mirren", text: "", messages: [], following: true, visits } } }));
  const open = await openBrowser(t, 1100, 800), a = await startSite({ folder, port: PORT + 8 });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const seen = await open(`${a.url}/#key=${a.key}`, helpOut);
  step(`on the page: ${JSON.stringify(seen)}`);
  assert.deepEqual(seen, { before: false, unticked: "", words: ["Help share", "Mirren's followers can see your internet address"], off: false, places: "120", after: true });
  await until(() => a.view().sharing.upload === 3, "Settings keeps the day's upload", 15);
  assert.deepEqual([a.view().people[0].helps, a.view().sharing], [true, { places: 120, upload: 3, disk: 5, kept: 5 }]);
});
