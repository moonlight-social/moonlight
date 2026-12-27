import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ok, openBrowser, openPage, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 13300);

const whoIsHere = async () => {
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${pick}`); };
  const item = (name) => find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes(name)));
  const rows = (of) => [...document.querySelectorAll(of)].map((row) => [row.querySelector("strong").textContent, Boolean(row.querySelector("[aria-label=Online]")), Boolean(row.querySelector("[aria-label=Connected]"))]);
  const seen = {};
  (await item("Contacts")).click();
  await find(() => document.querySelector(".contact"));
  seen.contacts = rows(".contact");
  (await item("Profile")).click();
  (await find(() => [...document.querySelectorAll(".tally button")].find((b) => b.textContent === "2 Followers"))).click();
  await find(() => document.querySelector(".contact"));
  seen.followers = rows(".contact");
  (await item("Search")).click();
  await find(() => document.querySelector(".topic"));
  seen.search = rows(".topic .plain");
  return seen;
};

test("a connection has a small icon, and a dot shows who is online", { timeout: 300_000 }, async (t) => {
  const [me, mirren, isla] = await Promise.all([newKeys(), newKeys(), newKeys()]), word = `test-${randomUUID()}`, knows = (name, more) => ({ name, text: "", mayPhoto: true, messages: [], ...more });
  const make = async (i, name, keys, people) => {
    const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
    writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: keys, name, openFollow: true, people }));
    const site = await startSite({ folder, port: PORT + i });
    let running = true;
    const stop = async () => { if (running) { running = false; await site.stop(); } };
    t.after(async () => { await stop(); rmSync(folder, { recursive: true }); });
    await openPage(site);
    return { ...site, stop };
  };
  const a = await make(0, "Rowan", me, { [mirren.pub]: knows("Mirren"), [isla.pub]: knows("Isla", { follower: true }) });
  const b = await make(1, "Mirren", mirren, { [me.pub]: knows("Rowan") }), c = await make(2, "Isla", isla, { [me.pub]: knows("Rowan", { following: true }) });
  const here = (name) => [...a.view().people, ...a.view().newest].some((p) => p.name === name && p.online);
  await until(() => here("Mirren") && here("Isla"), "both are online to Rowan", 150);
  await ok(a, "look", { words: word, text: "Photographs" });
  await ok(b, "look", { words: word, text: "Bookbinder" });
  await until(() => a.view().met[0]?.bond === "connected", "Rowan's search finds Mirren", 150);
  const open = await openBrowser(t, 1100, 900), look = () => open(`${a.url}/#key=${a.key}`, whoIsHere);
  assert.deepEqual(await look(), { contacts: [["Mirren", true, false]], followers: [["Mirren", true, true], ["Isla", true, false]], search: [["Mirren", true, true]] });
  await Promise.all([b.stop(), c.stop()]);
  await until(() => !here("Mirren") && !here("Isla"), "both are gone", 120);
  const gone = await look();
  assert.deepEqual([gone.contacts, gone.followers], [[["Mirren", false, false]], [["Mirren", false, true], ["Isla", false, false]]]);
});
