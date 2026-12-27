import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { openBrowser } from "./help.mjs";

const press = async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms)), frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const find = async (pick) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await wait(100); } throw new Error(`never: ${pick}`); };
  const { ico, NAMES } = await import("/icons.js");
  const empty = NAMES.filter((name) => { const e = ico(name); document.body.append(e); const box = e.querySelector("use").getBBox(), sound = box.width > 6 && box.height > (name === "minus" ? 1 : 4) && box.x > -2 && box.y > -2 && box.x + box.width < 26 && box.y + box.height < 26; e.remove(); return !sound; });
  const nav = (name) => find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes(name)));
  const now = () => [document.querySelectorAll(".spark").length, [...document.querySelectorAll("[data-wet]")].map((e) => e.dataset.drawing)];
  await wait(1200);
  (await nav("Search")).click();
  await frame();
  const pressed = now(), moved = (await nav("Search")).getAttribute("aria-current");
  await wait(900);
  const rested = now();
  document.querySelector(".hunt")?.click();
  document.querySelector("h1").click();
  await frame();
  return { count: NAMES.length, empty, pressed, moved, rested, elsewhere: now() };
};

test("every icon is drawn, and a pressed one is drawn again as the star lights", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: {} }));
  const site = await startSite({ folder, port: Number(process.env.PORT ?? 13700) });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const open = await openBrowser(t, 1100, 800), { count, ...seen } = await open(`${site.url}/#key=${site.key}`, press);
  assert.ok(count > 40, `${count} icons`);
  assert.deepEqual(seen, { empty: [], pressed: [1, ["find"]], moved: "page", rested: [0, []], elsewhere: [0, []] });
});
