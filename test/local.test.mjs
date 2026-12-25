import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ok } from "./help.mjs";

test("a page on another website can't use up sign-in tries or load Moonlight's files", { timeout: 180_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8915), at = `http://127.0.0.1:${port}`;
  const a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  await ok(a, "phone-passphrase", { passphrase: "ferry lantern orchard seven" });
  const tries = [];
  for (let i = 0; i < 11; i++) tries.push((await fetch(`${at}/api/pair`, { method: "POST", headers: { origin: "http://elsewhere.example" }, body: JSON.stringify({ code: `wrong guess ${i}` }) })).status);
  assert.deepEqual(tries, Array(11).fill(401), "this computer's own address takes no sign-in tries");

  const sent = [];
  for (const path of ["/", "/favicon.png", "/page.js", "/api/live"]) {
    const r = await fetch(at + path);
    sent.push([path, r.status, r.headers.get("cross-origin-resource-policy"), r.headers.get("x-content-type-options")]);
    await r.body.cancel();
  }
  assert.deepEqual(sent, [["/", 200, "same-origin", "nosniff"], ["/favicon.png", 200, "same-origin", "nosniff"], ["/page.js", 200, "same-origin", "nosniff"], ["/api/live", 401, "same-origin", "nosniff"]], "every answer tells browsers to keep it from other websites");
});

test("a photo that was uploaded and never posted is removed at the next start", { timeout: 180_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), port = Number(process.env.PORT ?? 8915) + 1, held = randomUUID();
  const [mirren, isla] = [await newKeys(), await newKeys()];
  mkdirSync(join(folder, "media"));
  writeFileSync(join(folder, "media", held), "a photo sent before Isla was blocked");
  writeFileSync(join(folder, "data.json"), JSON.stringify({
    ownerKey: randomUUID(), me: await newKeys(), name: "Rowan",
    people: { [mirren.pub]: { name: "Mirren", text: "", mayPhoto: false, messages: [] } },
    blocked: { [isla.pub]: { name: "Isla", text: "", at: 1, messages: [{ mine: true, id: randomUUID(), text: "", at: 1, media: { id: held, type: "image/jpeg", size: 36 } }] } },
  }));
  let a = await startSite({ folder, port });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const upload = async () => (await (await ok(a, "media", Buffer.from("a made-up photo"), "image/jpeg")).json()).id;
  const [posted, said, left] = [await upload(), await upload(), await upload()];
  await ok(a, "post-create", { text: "A walk by the river", media: [posted] });
  await ok(a, "message", { key: mirren.pub, text: "", media: said });
  const kept = () => [posted, said, held, left].map((id) => existsSync(join(folder, "media", id)));
  assert.deepEqual(kept(), [true, true, true, true]);
  await a.stop();
  a = await startSite({ folder, port });
  assert.deepEqual(kept(), [true, true, true, false], "the post's photo, the message's and a blocked person's stay, and the one never used is gone");
});
