import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { openBrowser } from "./help.mjs";

const lookAtMarks = async () => {
  const find = async (pick, what) => { for (let i = 0; i < 150; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${what}`); };
  const inNav = (name) => find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes(name) && b.getClientRects().length), `the ${name} button`);
  (await inNav("Messages")).click();
  (await find(() => [...document.querySelectorAll(".row")].find((row) => row.textContent.includes("Mirren")), "Mirren's row")).click();
  await find(() => document.querySelectorAll(".bub").length === 4, "the messages");
  const marks = [...document.querySelectorAll(".turn")].map((turn) => { const mark = turn.querySelector(".sent-mark"); return mark && mark.querySelector("svg").getBoundingClientRect().width > 0 ? mark.getAttribute("aria-label") : null; });
  (await inNav("Settings")).click();
  const box = () => [...document.querySelectorAll("label")].find((label) => label.textContent.includes("Hold messages for connections"))?.querySelector("input");
  const first = (await find(box, "the switch")).checked;
  box().click();
  await find(() => box() && !box().checked, "the switch turned off");
  return { marks, first };
};

test("a message shows whether it waits, is held or was delivered, and holding is on until it is turned off", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), mirren = await newKeys(), said = (text, more) => ({ mine: true, id: randomUUID(), text, at: Date.now(), ...more });
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: { [mirren.pub]: { name: "Mirren", text: "", mayPhoto: true, messages: [said("Are you about?"), said("After five", { mine: false }), said("Meet at six", { waiting: true, tried: true, held: true }), said("Bring a coat", { waiting: true, tried: true })] } } }));
  const site = await startSite({ folder, port: Number(process.env.PORT ?? 8990) });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); });
  const open = await openBrowser(t, 1100, 844);
  assert.deepEqual(await open(`${site.url}/#key=${site.key}`, lookAtMarks), { marks: ["Delivered", null, "Sent", "Waiting"], first: true });
  assert.equal(site.view().holdsMessages, false);
});
