import http from "node:http";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { call, ok, until } from "./help.mjs";

test("a phone is let in only with a code or the passphrase, and can be removed", { timeout: 180_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  const s = await startSite({ folder, port: Number(process.env.PORT ?? 8893) });
  t.after(async () => { await s.stop(); rmSync(folder, { recursive: true }); });
  assert.equal(s.phonePort(), undefined, "phones are off until the owner lets them in");
  assert.equal((await call(s, "phone-code")).status, 400);

  await ok(s, "phone-switch", { on: true });
  await until(() => s.view().link?.address, "Tor made an address");
  const HOST = s.view().link.address, port = s.phonePort();
  assert.match(HOST, /^[a-z2-7]{56}\.onion$/);
  const ask = (path, { host = HOST, key, body, live } = {}) => new Promise((resolve, no) => {
    const r = http.request({ port, host: "127.0.0.1", path, method: body ? "POST" : "GET", headers: { host, ...(key && { authorization: `Bearer ${key}` }) } }, (res) => {
      let text = "";
      const ended = new Promise((e) => res.on("end", () => e(true)));
      res.on("data", (d) => { text += d; if (live) resolve({ status: res.statusCode, first: JSON.parse(text.split("\n")[0]), ended }); });
      res.on("end", () => resolve({ status: res.statusCode, text, json: () => JSON.parse(text) }));
    });
    r.on("error", no); r.end(body && JSON.stringify(body));
  });
  const enter = (code) => ask("/api/pair", { body: { code } });

  assert.equal((await ask("/")).status, 200);
  for (const host of ["evil.example.com", "localhost:8893", new URL(s.url).host]) assert.equal((await ask("/", { host })).status, 403, `${host} is refused`);
  assert.equal((await ask("/api/live")).status, 401, "a phone with no key");
  assert.equal((await ask("/api/live", { key: s.key })).status, 401, "the computer's own key doesn't work from outside it");
  assert.equal((await enter("00000000")).status, 403, "no code is showing");

  await ok(s, "phone-code");
  const first = s.view().code;
  assert.match(first, /^\d{8}$/);
  const wrong = first === "11111111" ? "22222222" : "11111111";
  for (let i = 0; i < 5; i++) assert.equal((await enter(wrong)).status, 403);
  assert.equal((await enter(first)).status, 403, "the right code, after five wrong ones");

  await ok(s, "phone-code");
  const { code } = s.view(), { key } = (await enter(`${code.slice(0, 4)} ${code.slice(4)}`)).json();
  assert.equal((await enter(code)).status, 403, "a code works once");
  assert.ok(!readFileSync(join(folder, "data.json"), "utf8").includes(key), "the phone's key isn't kept on the computer");

  await ok(s, "phone-code");
  const live = await ask("/api/live", { key, live: true });
  assert.deepEqual([live.status, live.first.phone, live.first.code], [200, true, null], "a phone sees the page, and never a code");
  assert.equal((await ask("/api/broadcast", { key, body: { on: true } })).status, 200, "a phone can use the site");
  assert.equal(s.view().broadcast, true);
  for (const action of ["phone-code", "phone-switch", "phone-passphrase", "phone-remove", "call-start", "call-answer", "call-audio", "call-video", "call-media", "moonlight-delete", "pay-key", "pay-remove", "update-install", "update-cancel", "update-restart"]) assert.equal((await ask(`/api/${action}`, { key, body: {} })).status, 403, `${action} is for the computer`);
  const photo = (await (await ok(s, "media", Buffer.from("made-up"), "image/jpeg")).json()).id;
  await ok(s, "post-create", { text: "", media: [photo] });
  const { url } = (await ask("/api/media-link", { key, body: { id: photo } })).json(), own = (await (await ok(s, "media-link", { id: photo })).json()).url;
  assert.notEqual(url, own, "each device has its own play link");
  assert.equal((await fetch(s.url + url)).status, 200);
  await ok(s, "phone-remove", { id: s.view().phones[0].id });
  assert.deepEqual([(await fetch(s.url + url)).status, (await fetch(s.url + own)).status], [404, 200], "a removed phone's play link stops working");
  assert.equal(await live.ended, true, "removing a phone closes its page");
  assert.equal((await ask("/api/broadcast", { key, body: { on: false } })).status, 401, "and its key stops working");

  const PASS = "copper lantern orbit willow";
  assert.equal((await enter(PASS)).status, 403, "no passphrase is set");
  for (const passphrase of ["short", "1234567890123"]) assert.equal((await call(s, "phone-passphrase", { passphrase })).status, 400, passphrase);
  await ok(s, "phone-passphrase", { passphrase: PASS });
  assert.ok(!readFileSync(join(folder, "data.json"), "utf8").includes(PASS), "the passphrase isn't kept");
  const signedIn = (await enter(PASS)).json().key, page = await ask("/api/live", { key: signedIn, live: true });
  assert.equal(page.status, 200);
  for (let i = 0; i < 9; i++) assert.equal((await enter(PASS)).status, 200);
  assert.equal(s.view().phones.length, 10);
  assert.equal((await ask("/api/broadcast", { key: signedIn, body: { on: false } })).status, 200, "it stays signed in");
  await enter(PASS);
  assert.equal(s.view().phones.length, 10, "sign-ins don't pile up");
  assert.equal(await page.ended, true, "the oldest gives way");
  const last = await ask("/api/live", { key: (await enter(PASS)).json().key, live: true });

  const tries = (await Promise.all(Array.from({ length: 14 }, (_, i) => enter(`wrong passphrase ${i}`)))).map((r) => r.status);
  assert.deepEqual([tries.filter((x) => x === 403).length, tries.filter((x) => x === 429).length], [10, 4], "ten wrong tries, even all at once");
  assert.equal((await enter(PASS)).status, 429, "then not even the right one");
  await ok(s, "phone-passphrase", { passphrase: "another set of words" });
  assert.equal(await last.ended, true, "changing the passphrase signs its phones out");
  assert.equal((await enter(PASS)).status, 403, "the old one is finished");
  assert.equal((await enter("another set of words")).status, 200);

  await ok(s, "phone-switch", { on: false });
  assert.equal(s.phonePort(), undefined);
  await assert.rejects(ask("/"), "switched off, nothing answers");
});
