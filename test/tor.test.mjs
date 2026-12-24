// The owner's page opened through the live Tor network, by a second Tor that knows only the address.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startSite } from "../src/site.js";
import { ok, until } from "./help.mjs";

test("a phone opens the page through Tor, at the same address after a restart", { timeout: 400_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "p2p_host-test-")), port = Number(process.env.PORT ?? 8896), socks = port + 1;
  writeFileSync(join(folder, "empty"), "");
  let phone, log, times = 0;
  const openBrowser = () => {
    const home = join(folder, `phone${++times}`);
    mkdirSync(home, { mode: 0o700 });
    log = "";
    phone = spawn("tor", ["-f", join(folder, "empty"), "--defaults-torrc", join(folder, "empty"), "--DataDirectory", home, "--SocksPort", `127.0.0.1:${socks}`, "--__OwningControllerProcess", `${process.pid}`]);
    phone.stdout.on("data", (d) => (log += d));
  };
  const closeBrowser = async () => { phone.kill(); if ((phone.exitCode ?? phone.signalCode) === null) await new Promise((r) => phone.once("close", r)); };
  openBrowser();
  let s = await startSite({ folder, port });
  t.after(async () => { await closeBrowser(); await s.stop(); rmSync(folder, { recursive: true }); });
  // `body` is sent from standard input, so any bytes will do.
  const curl = (path, { key, body, out } = {}) => new Promise((done) => {
    const c = spawn("curl", ["-s", "--max-time", "40", "--socks5-hostname", `127.0.0.1:${socks}`, "-w", "\n%{http_code} %{time_total}", ...(out ? ["-o", out] : []), ...(key ? ["-H", `authorization: Bearer ${key}`] : []), ...(body ? ["--data-binary", "@-", "-H", `content-type: ${Buffer.isBuffer(body) ? "image/jpeg" : "application/json"}`] : []), `http://${address}${path}`]);
    let text = ""; c.stdout.on("data", (d) => (text += d));
    c.on("close", () => { const lines = text.split("\n"), [status, took] = lines.pop().split(" "); done({ status: Number(status), took: Number(took), text: lines.join("\n") }); });
    c.stdin.on("error", () => {}); c.stdin.end(body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)));
  });
  const opens = async (seconds = 180) => { const from = Date.now(); for (;;) { const r = await curl("/"); if (r.status === 200) { t.diagnostic(`opened ${Math.round((Date.now() - from) / 1000)} s after both joined Tor`); return r; } assert.ok(Date.now() - from < seconds * 1000, "never opened"); await new Promise((r) => setTimeout(r, 1000)); } };

  await ok(s, "phone-switch", { on: true });
  await until(() => s.view().link?.state === "on" && log.includes("Bootstrapped 100%"), "both are on Tor", 60);
  const address = s.view().link.address;
  assert.match((await opens()).text, /<title>p2p_host<\/title>/);

  await ok(s, "phone-code");
  const { key } = JSON.parse((await curl("/api/pair", { body: { code: s.view().code } })).text);
  const quick = await curl("/api/broadcast", { key, body: { on: false } });
  assert.equal(quick.status, 200);
  const photo = await curl("/api/photo", { key, body: Buffer.alloc(900_000, 7) });
  assert.equal(photo.status, 200, photo.text);
  assert.deepEqual(readFileSync(join(folder, "photo")), Buffer.alloc(900_000, 7), "a photo arrives whole");
  t.diagnostic(`a press took ${quick.took} s, a 900 KB photo ${photo.took} s`);

  await s.stop();
  assert.notEqual((await curl("/")).status, 200, "stopped, nothing answers");
  s = await startSite({ folder, port });
  // A Tor that was connected before the restart can take minutes to notice, so the phone's browser is opened again.
  await closeBrowser(); openBrowser();
  await until(() => s.view().link?.state === "on" && log.includes("Bootstrapped 100%"), "both are back on Tor", 60);
  assert.equal(s.view().link.address, address, "the address stays the same");
  await opens();
  assert.equal((await curl("/api/broadcast", { key, body: { on: false } })).status, 200, "and the phone is still let in");
});
