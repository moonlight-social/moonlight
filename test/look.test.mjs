import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { openBrowser, step } from "./help.mjs";

const lookAtChat = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const labelled = (label) => find(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label), label);
  const height = (el) => Math.round(el.getBoundingClientRect().height);
  const photo = () => { const bubble = document.querySelector(".bub.pic"); return { bubble: height(bubble), picture: height(bubble.querySelector("img")), words: height(bubble.querySelector("span")) }; };
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Messages")), "the Messages button")).click();
  (await find(() => [...document.querySelectorAll(".row")].find((row) => row.textContent.includes("Mirren")), "Mirren's row")).click();
  await find(() => document.querySelector(".bub.pic img")?.naturalHeight, "the photo");
  await wait(300);
  const seen = { messages: document.querySelectorAll(".bub").length, timed: [...document.querySelectorAll(".bub")].filter((b) => { const at = b.parentElement.querySelector(".at"); return /\d{1,2}:\d{2}/.test(at?.textContent) && at.getBoundingClientRect().top >= b.getBoundingClientRect().bottom; }).length, plain: photo() };
  (await labelled("Emoji")).click();
  await wait(300);
  seen.emoji = photo();
  (await labelled("Emoji")).click();
  (await labelled("More")).click();
  await wait(300);
  seen.menu = photo();
  return seen;
};

test("a photo in a long chat shows whole, also with the emoji pane or the menu open", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925), mirren = await newKeys(), held = randomUUID();
  const picture = readFileSync(join(import.meta.dirname, "../public/dusk.webp"));
  const said = (i) => ({ mine: i % 2 === 0, id: randomUUID(), text: `Made-up message ${i + 1} about the walk on Sunday`, at: Date.now() - (40 - i) * 60_000 });
  mkdirSync(join(folder, "media"));
  writeFileSync(join(folder, "media", held), picture);
  writeFileSync(join(folder, "data.json"), JSON.stringify({
    ownerKey: randomUUID(), me: await newKeys(), name: "Rowan",
    people: { [mirren.pub]: { name: "Mirren", text: "", mayPhoto: true, messages: [...Array.from({ length: 30 }, (_, i) => said(i)), { ...said(30), text: "This was the view", media: { id: held, type: "image/webp", size: picture.length } }, said(31)] } },
  }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const open = await openBrowser(t, 390, 844);
  const seen = await open(`${a.url}/#key=${a.key}`, lookAtChat);
  step(`in a chat of ${seen.messages} messages: ${JSON.stringify(seen)}`);
  assert.equal(seen.timed, seen.messages, "every message shows its time under its bubble");
  const whole = ({ bubble, picture, words }) => picture > 100 && bubble >= picture + words;
  assert.deepEqual({ plain: whole(seen.plain), emoji: whole(seen.emoji), menu: whole(seen.menu) }, { plain: true, emoji: true, menu: true });
});

const lookAtFollowers = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const labelled = (label) => find(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label), label);
  const inNav = (name) => find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes(name)), `the ${name} button`);
  const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth;
  (await inNav("Privacy")).click();
  (await labelled("Settings")).click();
  const seen = { count: (await find(() => document.querySelector(".count"), "the number of followers")).textContent, settingsFit: fits() };
  (await inNav("Messages")).click();
  const listed = () => ({ title: document.querySelector(".main h1").textContent, names: [...document.querySelectorAll(".contact strong")].map((x) => x.textContent), connected: [...document.querySelectorAll(".contact")].filter((x) => x.querySelector("[aria-label=Connected]")).map((x) => x.querySelector("strong").textContent), fits: fits() });
  (await labelled("Contacts")).click();
  await find(() => document.querySelector(".contact"), "the contacts");
  seen.lists = [listed()];
  (await inNav("Profile")).click();
  (await find(() => [...document.querySelectorAll(".tally button")].find((b) => b.textContent === "2 Followers"), "the count on the profile")).click();
  seen.lists.push(listed());
  (await find(() => document.querySelector(".seg [aria-pressed=false]"), "Following")).click();
  seen.lists.push(listed());
  (await labelled("Back to Profile")).click();
  seen.back = document.querySelector(".main h1").textContent;
  return seen;
};

test("contacts, followers and following each have a list, and a connection is in all three", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 1;
  const person = (name, more) => ({ name, text: "", mayPhoto: true, messages: [], ...more });
  writeFileSync(join(folder, "data.json"), JSON.stringify({
    ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", openFollow: true,
    people: { [(await newKeys()).pub]: person("Mirren", { follower: true }), [(await newKeys()).pub]: person("Isla", { following: true }), [(await newKeys()).pub]: person("Finn") },
  }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const open = await openBrowser(t, 390, 844);
  const seen = await open(`${a.url}/#key=${a.key}`, lookAtFollowers);
  step(`on the page: ${JSON.stringify(seen)}`);
  assert.deepEqual(seen, { count: "2 followers", settingsFit: true, back: "Profile", lists: [{ title: "Contacts", names: ["Finn"], connected: [], fits: true }, { title: "Followers", names: ["Finn", "Mirren"], connected: ["Finn"], fits: true }, { title: "Following", names: ["Finn", "Isla"], connected: ["Finn"], fits: true }] });
});

const lookAtLogo = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const name = (await find(() => document.querySelector("nav .wm"), "the name beside the menu")).cloneNode(true);
  await document.fonts.ready;
  const splash = document.body.appendChild(Object.assign(document.createElement("div"), { className: "splash" }));
  splash.append(name);
  for (const moving of splash.getAnimations({ subtree: true })) { moving.pause(); moving.currentTime = 1850; }
  const style = getComputedStyle(name), box = name.getBoundingClientRect(), brush = document.createElement("canvas").getContext("2d");
  const [over, , under] = style.clipPath.match(/-?[\d.]+(?=%|px)/g).map(Number);
  const line = name.appendChild(Object.assign(document.createElement("span"), { style: "display:inline-block" })).getBoundingClientRect().bottom;
  brush.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const ink = brush.measureText("Moonlight");
  return {
    clip: style.clipPath,
    above: Math.round(line - ink.actualBoundingBoxAscent - box.top - box.height * over / 100),
    below: Math.round(box.bottom - box.height * under / 100 - line - ink.actualBoundingBoxDescent),
  };
};

test("the loading screen shows every letter of the name whole", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 2;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: {} }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const open = await openBrowser(t, 1440, 900);
  const seen = await open(`${a.url}/#key=${a.key}`, lookAtLogo);
  step(`room round the letters, in pixels: ${JSON.stringify(seen)}`);
  assert.ok(seen.above >= 0 && seen.below >= 0, JSON.stringify(seen));
});

const lookAtThemes = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const paint = (color) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = color; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data]; };
  const light = (rgb) => rgb.slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  const faint = () => [...document.querySelectorAll("#app *")].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).flatMap((e) => {
    let under = e;
    while (under && paint(getComputedStyle(under).backgroundColor)[3] < 250) under = under.parentElement;
    const [low, high] = [light(paint(getComputedStyle(e).color)), light(paint(getComputedStyle(under ?? document.body).backgroundColor))].sort((a, b) => a - b), ratio = (high + 0.05) / (low + 0.05);
    return ratio < 4.5 ? [`${e.textContent.slice(0, 30)} ${ratio.toFixed(1)}`] : [];
  });
  const press = async (pick, what) => { (await find(pick, what)).click(); await wait(300); };
  const seen = {};
  for (const look of ["Light", "Dark"]) {
    await press(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Privacy")), "Privacy");
    await press(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Settings"), "Settings");
    await press(() => [...document.querySelectorAll(".looks button")].find((b) => b.textContent === look), look);
    seen[look] = { page: light(paint(getComputedStyle(document.body).backgroundColor)) > 0.5, faint: faint() };
    await press(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Messages")), "Messages");
    await press(() => [...document.querySelectorAll(".row")].find((row) => row.textContent.includes("Mirren")), "Mirren's row");
    seen[look].faint.push(...faint());
    await press(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.startsWith("Back")), "Back");
  }
  return seen;
};

test("Light and Dark change the page, and its words stay readable in both", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 2, id = randomUUID();
  writeFileSync(join(folder, "data.json"), JSON.stringify({
    ownerKey: randomUUID(), me: await newKeys(), name: "Rowan",
    people: { [(await newKeys()).pub]: { name: "Mirren", text: "", mayPhoto: true, messages: [{ mine: false, id, text: "Saturday at ten?", at: Date.now() - 60_000 }, { mine: true, id: randomUUID(), text: "Ten works", at: Date.now(), edited: true, re: { id, mine: false } }, { mine: false, id: randomUUID(), text: "", gone: true, at: Date.now() }] } },
  }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const seen = await (await openBrowser(t, 390, 844))(`${a.url}/#key=${a.key}`, lookAtThemes);
  assert.deepEqual(seen, { Light: { page: true, faint: [] }, Dark: { page: false, faint: [] } });
});

const lookAtContact = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const nav = async (name) => (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.startsWith(name)), name)).click();
  const row = () => find(() => [...document.querySelectorAll(".row")].find((r) => r.textContent.includes("Person 20")), "the row");
  const seen = {}, look = async (from) => {
    await wait(200);
    const here = document.querySelectorAll(".contact.here"), box = here[0]?.getBoundingClientRect(), main = document.querySelector(".main").getBoundingClientRect();
    seen[from] = [document.querySelector(".main h1")?.textContent, [...here].map((c) => c.querySelector("strong").textContent).join(), Boolean(box) && box.top >= main.top && box.bottom <= main.bottom];
  };
  await nav("Messages");
  (await row()).querySelector(".av").click();
  await look("picture in the list");
  await nav("Messages");
  (await row()).querySelector(".name").click();
  (await find(() => document.querySelector(".chat-head .who"), "the chat's header")).click();
  await look("chat header");
  await nav("Home");
  (await find(() => document.querySelector(".post .who"), "the post's author")).click();
  await look("post");
  await nav("Contacts");
  await wait(200);
  return { ...seen, plain: document.querySelectorAll(".contact.here").length };
};

test("a contact's picture or name opens them in Contacts", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 6, people = {};
  for (let i = 1; i <= 24; i++) people[(await newKeys()).pub] = { name: `Person ${i}`, text: "", messages: [{ mine: false, id: randomUUID(), text: "Hello", at: Date.now() }], ...(i === 20 && { shares: true, posts: [{ id: randomUUID(), at: Date.now(), text: "A post", media: [], likes: {}, comments: [] }] }) };
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const there = ["Contacts", "Person 20", true];
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    const seen = await (await openBrowser(t, width, height))(`${a.url}/#key=${a.key}`, lookAtContact);
    step(`${width} wide: ${JSON.stringify(seen)}`);
    assert.deepEqual(seen, { "picture in the list": there, "chat header": there, post: there, plain: 0 });
  }
});

const lookAtAlerts = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const told = [], tags = new Set();
  let closed = 0;
  window.Notification = class { static permission = "default"; static answer = "denied"; static async requestPermission() { return (this.permission = this.answer); } constructor(title, { body, tag }) { told.push(`${title}: ${body}`); tags.add(tag); } close() { closed++; } };
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent === "Settings"), "the Settings button")).click();
  const row = () => [...document.querySelectorAll("label")].find((l) => l.textContent.includes("Message alerts")), look = () => [row().querySelector(".soft").textContent, row().querySelector("input").checked, told.length];
  await find(row, "the alerts row");
  const seen = [look()];
  for (const answer of ["denied", "granted"]) { Notification.answer = answer; row().querySelector("input").click(); await wait(300); seen.push(look()); }
  row().querySelector("input").click();
  await wait(300);
  seen.push(look());
  row().querySelector("input").click();
  await wait(300);
  return { seen, told, tags: tags.size, closed };
};

test("turning on alerts sends one at once and says where the computer allows them", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 5;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), name: "Rowan", hidden: true, people: {} }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const { seen, told, tags, closed } = await (await openBrowser(t, 1280, 900))(`${a.url}/#key=${a.key}`, lookAtAlerts), off = "Only while Moonlight is open in your browser";
  for (const line of seen) step(JSON.stringify(line));
  assert.deepEqual([seen[0], seen[1], seen[3]], [[off, false, 0], [off, false, 0], [off, false, 1]]);
  assert.match(seen[2][0], /^Allow your browser in /);
  assert.deepEqual([seen[2].slice(1), told], [[true, 1], ["Moonlight: Alerts are on", "Moonlight: Alerts are on"]]);
  assert.deepEqual([tags, closed], [2, 1], "a second alert takes the first one's place under a tag of its own, since macOS shows nothing for a tag it already holds");
});

const lookAtEditing = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const labelled = (label) => find(() => [...document.querySelectorAll(".main button")].filter((b) => (b.getAttribute("aria-label") ?? b.textContent) === label).at(-1), label);
  const box = () => document.querySelector(".composer [data-keep]"), focused = () => document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent, seen = {};
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Messages")), "Messages")).click();
  (await find(() => [...document.querySelectorAll(".row")].find((row) => row.textContent.includes("Mirren")), "Mirren's row")).click();
  await find(box, "the message box");
  box().value = "Half a thought";
  const press = async (label) => { const button = await labelled(label); button.focus(); button.click(); await wait(200); };
  await press("Message options"); seen.options = focused();
  await press("Delete"); seen.sure = focused();
  await press("Keep"); seen.kept = focused();
  await press("Message options"); await press("Edit"); seen.edit = [box().value, document.activeElement === box()];
  box().value = "Eleven works"; await press("Save");
  await find(() => [...document.querySelectorAll(".bub")].at(-1).textContent.includes("Eleven works"), "the edited message");
  await find(() => box().value === "Half a thought", "the message being written before");
  return seen;
};

test("editing a message keeps the one being written, and the keyboard keeps its place", { timeout: 270_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 3;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: { [(await newKeys()).pub]: { name: "Mirren", text: "", mayPhoto: true, messages: [{ mine: true, id: randomUUID(), text: "Ten works", at: Date.now() }] } } }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const seen = await (await openBrowser(t, 390, 844))(`${a.url}/#key=${a.key}`, lookAtEditing);
  assert.deepEqual(seen, { options: "Message options", sure: "Keep", kept: "Message options", edit: ["Ten works", true] });
});

const searchPosts = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  const out = [];
  await find(() => document.querySelectorAll(".post").length === 3);
  for (const word of ["tide", "(made-up)", "<b>", "nowhere", ""]) {
    const box = document.querySelector("[data-keep=query]");
    box.value = word;
    box.dispatchEvent(new Event("input"));
    out.push([[...document.querySelectorAll(".post .body")].map((x) => x.textContent), [...document.querySelectorAll(".post mark")].map((x) => x.textContent)]);
  }
  return { hint: document.querySelector("[data-keep=query]").placeholder, out };
};

test("searching posts keeps the ones that match, and marks the words", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8925) + 9, post = (text, at) => ({ id: randomUUID(), at, text, media: [], likes: {}, comments: [] }), now = Date.now();
  const [tide, odd, theirs] = ["Tide at six. The tide turns early.", "What? <b>A (made-up) price</b>", "Low water"];
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", posts: [post(tide, now - 1000), post(odd, now - 2000)], people: { [(await newKeys()).pub]: { name: "Tidewell", text: "", messages: [], shares: true, posts: [post(theirs, now - 3000)] } } }));
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  assert.deepEqual(await (await openBrowser(t, 1100, 900))(`${a.url}/#key=${a.key}`, searchPosts), {
    hint: "Search posts",
    out: [[[tide, theirs], ["Tide", "tide", "Tide"]], [[odd], ["(made-up)"]], [[odd], ["<b>"]], [[], []], [[tide, odd, theirs], []]],
  });
});

const lookAtReferrals = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const button = (text, within = document) => find(() => [...within.querySelectorAll("button")].find((b) => b.textContent === text || b.getAttribute("aria-label") === text), text);
  const fits = () => document.documentElement.scrollWidth <= document.documentElement.clientWidth && [...document.querySelectorAll(".referral, .referral *")].every((e) => e.getBoundingClientRect().right <= document.documentElement.clientWidth);
  const card = (label) => find(() => document.querySelector(`[aria-label="${label}"]`), label), typed = (area, text) => { area.value = text; };
  const aside = [...document.querySelectorAll("nav button")].find((b) => b.textContent.startsWith("Referrals") && b.offsetParent);
  if (!aside) (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.startsWith("Messages")), "Messages")).click();
  const way = aside ?? (await find(() => [...document.querySelectorAll(".list .acts button")].find((b) => b.getAttribute("aria-label") === "Referrals"), "Referrals"));
  const seen = { news: way.querySelector(".badge")?.textContent };
  way.click();
  await card("Tom's request");
  seen.parts = [...document.querySelectorAll(".main h2")].map((x) => x.textContent);
  seen.suggested = [...document.querySelectorAll(".suggested strong")].map((x) => x.textContent);
  seen.whole = document.querySelector(".main").innerText.includes("[object");
  seen.fits = [fits()];
  (await button("Introduce", await card("Tom's request"))).click();
  await button("Use their profile");
  seen.empty = document.querySelector("textarea").value;
  (await button("Use their profile")).click();
  seen.starter = document.querySelector("textarea").value;
  seen.both = (await card("Tom's request")).innerText.includes("Tom and Priya will both read this");
  seen.fits.push(fits());
  typed(document.querySelector("textarea"), "She sorted our accounts");
  (await button("Introduce Priya")).click();
  await card("Priya to Tom");
  await wait(300);
  seen.left = [...document.querySelectorAll(".suggested strong")].map((x) => x.textContent);
  (await button("Ask")).click();
  (await button("Choose")).click();
  seen.cannot = [...document.querySelectorAll(".picks label")].filter((x) => x.innerText.includes("Can't receive requests")).map((x) => [x.innerText.split("\n")[0], x.querySelector("input").disabled]);
  seen.fits.push(fits());
  (await button("All connections")).click();
  typed(document.querySelector("textarea"), "A kiln repairer");
  (await button("Send")).click();
  await find(() => document.querySelectorAll('[aria-label="Your request"]').length === 1, "her own request");
  (await button("Decline", await card("Introduction to Kiran"))).click();
  await find(() => !document.querySelector('[aria-label="Introduction to Kiran"]'), "the card goes once declined");
  seen.past = [...document.querySelectorAll(".main .plain")].map((x) => x.innerText.replace(/\s*·[^·]*$/, "").split("\n"));
  return seen;
};

test("the Referrals screen fits a phone and a wide window, and carries a request through", { timeout: 270_000 }, async (t) => {
  for (const [i, width] of [375, 1600].entries()) {
    const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [tom, priya, mei, ben] = (await Promise.all(Array.from({ length: 4 }, newKeys))).map(({ pub }) => pub), at = Date.now();
    const person = (name, more) => ({ name, text: "", mayPhoto: true, shares: true, messages: [], takesReferrals: { introductions: true }, ...more });
    writeFileSync(join(folder, "data.json"), JSON.stringify({
      ownerKey: randomUUID(), me: await newKeys(), name: "Ana", hidden: true,
      people: { [tom]: person("Tom"), [priya]: person("Priya", { note: "Did our Shopify accounts", profile: { title: "", text: "Bookkeeper for online shops", at } }), [mei]: person("Mei", { profile: { title: "Shopify themes", text: "", at } }), [ben]: person("Ben", { takesReferrals: undefined }) },
      referrals: { received: [{ id: randomUUID(), from: tom, text: "A bookkeeper who knows Shopify", at, changed: at }], arrived: [{ id: randomUUID(), by: mei, byName: "Mei", asker: "Kiran", text: "Forty mugs for a café", reason: `Hers are the ones I drink from ${"every single day ".repeat(20)}`, at, state: "waiting", changed: at }] },
    }));
    const a = await startSite({ folder, port: Number(process.env.PORT ?? 8925) + 5 + i });
    t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
    const seen = await (await openBrowser(t, width, 900))(`${a.url}/#key=${a.key}`, lookAtReferrals);
    step(`${width}: ${JSON.stringify(seen)}`);
    assert.deepEqual(seen, {
      news: "2", parts: ["Requests", "Introductions to you"], suggested: ["Priya", "Mei"], whole: false, empty: "", starter: "Bookkeeper for online shops", both: true, left: ["Mei"],
      cannot: [["Ben", true]], fits: [true, true, true], past: [["Kiran", "Mei · Declined"]],
    });
    assert.deepEqual(a.view().referrals.made.map(({ to, reason }) => [to, reason]), [[priya, "She sorted our accounts"]]);
    assert.deepEqual(a.view().referrals.asked.map(({ text, to }) => [text, [...to].sort()]), [["A kiln repairer", [tom, priya, mei].sort()]]);
  }
});
