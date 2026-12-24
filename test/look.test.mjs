import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { step } from "./help.mjs";

const BROWSERS = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

async function openBrowser(t, width, height) {
  const program = BROWSERS.find((path) => path && existsSync(path));
  assert.ok(program, "Chrome or Chromium is installed, or CHROME names one");
  const profile = mkdtempSync(join(tmpdir(), "moonlight-look-"));
  const chrome = spawn(program, ["--headless=new", "--mute-audio", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  t.after(async () => { const gone = new Promise((done) => chrome.once("exit", done)); chrome.kill(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); });
  const address = await new Promise((found, failed) => {
    let said = "";
    chrome.stderr.on("data", (part) => { said += part; const at = said.match(/DevTools listening on (ws:\S+)/); if (at) found(at[1]); });
    chrome.once("exit", () => failed(new Error(`the browser stopped: ${said}`)));
  });
  const line = new WebSocket(address), asked = new Map(), awaited = new Map();
  await new Promise((open) => line.addEventListener("open", open, { once: true }));
  line.addEventListener("message", (event) => { const answer = JSON.parse(event.data); (answer.id ? asked.get(answer.id) : awaited.get(answer.sessionId + answer.method))?.(answer); });
  const happens = (sessionId, method) => new Promise((done) => awaited.set(sessionId + method, done));
  const send = (method, params, sessionId) => new Promise((done, failed) => {
    const id = asked.size + 1;
    asked.set(id, (answer) => (answer.error ? failed(new Error(answer.error.message)) : done(answer.result)));
    line.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return async (url, inPage) => {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send("Page.enable", {}, sessionId);
    const loaded = happens(sessionId, "Page.loadEventFired");
    await send("Page.navigate", { url }, sessionId);
    await loaded;
    const ran = await send("Runtime.evaluate", { expression: `(${inPage})()`, awaitPromise: true, returnByValue: true }, sessionId);
    assert.equal(ran.exceptionDetails, undefined, ran.exceptionDetails?.exception?.description);
    return ran.result.value;
  };
}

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

test("a photo in a long chat shows whole, also with the emoji pane or the menu open, and the spinner turns", { timeout: 90_000 }, async (t) => {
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
