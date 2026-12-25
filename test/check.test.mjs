import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { call, ok, openBrowser, openPage, step, until } from "./help.mjs";

const seeded = (me, name, people) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me, name, broadcast: false, looking: null, asked: {}, asking: {}, accepted: {}, met: {}, photoType: null, people: Object.fromEntries(people.map(([key, called]) => [key, { name: called, text: "", mayPhoto: false, messages: [] }])) }));
  return folder;
};
const codeOf = async (site, key) => (await (await ok(site, "security-code", { key })).json()).code;

test("two people who are connected see the same security code, and someone standing in for one of them shows another", { timeout: 360_000 }, async (t) => {
  const port = Number(process.env.PORT ?? 8935), [rowan, mirren, other] = [await newKeys(), await newKeys(), await newKeys()];
  const folders = [seeded(rowan, "Rowan", [[mirren.pub, "Mirren"], [other.pub, "Mirren"]]), seeded(mirren, "Mirren", [[rowan.pub, "Rowan"]]), seeded(other, "Mirren", [[rowan.pub, "Rowan"]])];
  const sites = await Promise.all(folders.map((folder, i) => startSite({ folder, port: port + i })));
  t.after(async () => { await Promise.all(sites.map((s) => s.stop())); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const [, b, c] = sites, theirs = (site, key) => site.view().people.find((p) => p.key === key);
  for (const site of sites) await openPage(site);
  await until(() => theirs(sites[0], mirren.pub).online && theirs(b, rowan.pub).online, "Rowan and Mirren are online to each other");

  const seen = { rowan: await codeOf(sites[0], mirren.pub), mirren: await codeOf(b, rowan.pub), rowanOfOther: await codeOf(sites[0], other.pub), other: await codeOf(c, rowan.pub) };
  step(`codes: ${JSON.stringify(seen)}`);
  assert.match(seen.rowan, /^(\d{4} ){5}\d{4}$/, "24 digits in six groups of four");
  assert.equal(seen.mirren, seen.rowan, "both ends of one connection show the same code");
  assert.equal(seen.other, seen.rowanOfOther, "and so do both ends of the other connection");
  assert.notEqual(seen.rowanOfOther, seen.rowan, "a second Mirren with another key shows another code");
  assert.equal((await call(sites[0], "security-code", { key: (await newKeys()).pub })).status, 404, "nobody else has a code");

  const marks = () => [mirren.pub, other.pub].map((key) => theirs(sites[0], key)?.checked === true);
  await ok(sites[0], "checked", { key: mirren.pub, on: true });
  assert.deepEqual(marks(), [true, false], "only the person Rowan ticked is marked");
  await sites[0].stop();
  sites[0] = await startSite({ folder: folders[0], port });
  assert.deepEqual(marks(), [true, false], "the mark is still there after a restart");
  await ok(sites[0], "block", { key: mirren.pub, forget: false });
  await ok(sites[0], "unblock", { key: mirren.pub });
  assert.deepEqual(marks(), [true, false], "and after Mirren is blocked and unblocked");
  await ok(sites[0], "checked", { key: mirren.pub, on: false });
  assert.deepEqual(marks(), [false, false], "unticking removes it");
});

const openCode = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${what}`); };
  const button = (label) => find(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === label || b.textContent === label), label);
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Messages")), "the Messages button")).click();
  (await find(() => [...document.querySelectorAll(".row")].find((row) => row.textContent.includes("Mirren")), "Mirren's row")).click();
  (await button("More")).click();
  (await button("Security code")).click();
  const digits = await find(() => document.querySelector(".digits span") && document.querySelector(".digits"), "the code"), menu = document.querySelector(".menu");
  const seen = { code: [...digits.children].map((group) => group.textContent).join(" "), label: document.querySelector(".code label").textContent, fits: menu.scrollWidth <= menu.clientWidth, markBefore: document.querySelectorAll(".chat-head .sure").length };
  document.querySelector(".code input").click();
  await find(() => document.querySelector(".chat-head .sure"), "the mark beside Mirren's name");
  return { ...seen, markAfter: document.querySelector(".chat-head .sure").getAttribute("aria-label") };
};

test("the page shows a person's security code and marks them once it is ticked", { timeout: 270_000 }, async (t) => {
  const port = Number(process.env.PORT ?? 8935) + 3, mirren = await newKeys(), folder = seeded(await newKeys(), "Rowan", [[mirren.pub, "Mirren"]]);
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const open = await openBrowser(t, 390, 844);
  const seen = await open(`${a.url}/#key=${a.key}`, openCode);
  await ok(a, "checked", { key: mirren.pub, on: false });
  const split = await (await openBrowser(t, 900, 844))(`${a.url}/#key=${a.key}`, openCode);
  assert.deepEqual([split.code, split.fits], [seen.code, true], "the whole code also shows in a window 900 pixels wide");
  step(`on the page: ${JSON.stringify(seen)}`);
  assert.deepEqual(seen, { code: await codeOf(a, mirren.pub), label: "Same as Mirren's", fits: true, markBefore: 0, markAfter: "Code checked" });
  assert.equal(a.view().people[0].checked, true, "the tick is stored");
});
