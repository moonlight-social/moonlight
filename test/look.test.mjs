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
  const seen = { messages: document.querySelectorAll(".bub").length, plain: photo() };
  (await labelled("Emoji")).click();
  await wait(300);
  seen.emoji = photo();
  (await labelled("Emoji")).click();
  (await labelled("More")).click();
  await wait(300);
  seen.menu = photo();
  const spinner = document.body.appendChild(Object.assign(document.createElement("span"), { className: "spin" }));
  seen.spinner = [getComputedStyle(spinner).animationName, getComputedStyle(spinner).animationDuration];
  return seen;
};

test("a photo in a long chat shows whole, also with the emoji pane or the menu open, and the spinner turns", { timeout: 270_000 }, async (t) => {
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
  const whole = ({ bubble, picture, words }) => picture > 100 && bubble >= picture + words;
  assert.deepEqual({ plain: whole(seen.plain), emoji: whole(seen.emoji), menu: whole(seen.menu), spinner: seen.spinner }, { plain: true, emoji: true, menu: true, spinner: ["turn", "0.8s"] });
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
  (await labelled("Contacts")).click();
  await find(() => document.querySelector(".contact"), "the contacts");
  seen.contacts = [...document.querySelectorAll(".contact")].map((row) => [row.querySelector("strong").textContent, row.querySelector(".kind")?.textContent ?? ""]);
  seen.contactsFit = fits();
  return seen;
};

test("Settings shows how many people follow, and Contacts marks who follows whom", { timeout: 270_000 }, async (t) => {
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
  assert.deepEqual(seen, { count: "1 of 500 followers", settingsFit: true, contacts: [["Finn", ""], ["Isla", "Following"], ["Mirren", "Follower"]], contactsFit: true });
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
