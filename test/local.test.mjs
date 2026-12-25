import { randomUUID } from "node:crypto";
import { connect } from "node:net";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { ok, until } from "./help.mjs";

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

test("a request left unfinished is closed, and a signed-in upload may take longer", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), site = await startSite({ folder, port: Number(process.env.PORT ?? 8890) + 6, limits: { askWithin: 1500, idle: 3000 } });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true }); });
  const { hostname, port } = new URL(site.url), began = Date.now();
  const open = (head) => {
    const socket = connect(Number(port), hostname), seen = { text: "", closed: 0 };
    socket.on("data", (part) => (seen.text += part)).on("error", () => {}).on("close", () => (seen.closed = Date.now() - began));
    socket.write(head);
    return { seen, socket };
  };
  const head = (path, more, length) => `POST ${path} HTTP/1.1\r\nHost: ${new URL(site.url).host}\r\n${more}Content-Length: ${length}\r\n\r\n`;
  const headers = open("POST /api/pair HTTP/1.1\r\nHost: "), body = open(head("/api/pair", "", 1000)), stranger = open(head("/api/media", "Content-Type: application/octet-stream\r\n", 1000));
  const live = (await fetch(`${site.url}/api/live`, { headers: { authorization: `Bearer ${site.key}` } })).body.getReader(), lines = { count: 0, ended: false };
  (async () => { for (;;) { const { done } = await live.read(); if (done) break; lines.count++; } })().catch(() => {}).finally(() => (lines.ended = true));
  t.after(() => live.cancel().catch(() => {}));
  const upload = open(head("/api/media", `Authorization: Bearer ${site.key}\r\nContent-Type: application/octet-stream\r\n`, 10)), stalled = open(head("/api/media", `Authorization: Bearer ${site.key}\r\nContent-Type: application/octet-stream\r\n`, 10));
  const drip = setInterval(() => { for (const { socket } of [headers, body, stranger, upload]) if (socket.writable) socket.write("x"); }, 500);
  t.after(() => { clearInterval(drip); for (const { socket } of [headers, body, stranger, upload, stalled]) socket.destroy(); });
  await until(() => headers.seen.closed && body.seen.closed && stranger.seen.closed, "requests sent a byte at a time are closed", 20);
  await until(() => upload.seen.text.includes("200 OK"), "a signed-in upload that took five seconds is kept", 20);
  await until(() => stalled.seen.closed, "and one that stopped sending is closed", 20);
  assert.equal(readdirSync(join(folder, "media")).length, 1, "leaving nothing behind");
  assert.equal(lines.ended, false, "while the open page keeps its live connection");
});
