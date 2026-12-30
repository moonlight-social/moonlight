import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { behindVpn, vpnAt } from "../src/vpn.js";
import { openBrowser } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 9010);

test("a VPN is told apart from an ordinary network by the way out of the computer", async () => {
  const at = (address, mac, internal = false) => [{ address, mac, internal, family: "IPv4" }], home = at("192.168.1.20", "a4:83:e7:10:20:30");
  assert.equal(vpnAt("192.168.1.20", { en0: home, utun4: at("10.9.0.2", "00:00:00:00:00:00") }), false, "a VPN that is up but not used");
  assert.equal(vpnAt("10.9.0.2", { en0: home, utun4: at("10.9.0.2", "00:00:00:00:00:00") }), true, "Mac, Linux and WireGuard on Windows");
  assert.equal(vpnAt("10.8.0.6", { "Wi-Fi": home, "Ethernet 3": at("10.8.0.6", "00:ff:3c:11:22:33") }), true, "OpenVPN on Windows");
  assert.equal(vpnAt("10.8.0.6", { eth0: home, tap0: at("10.8.0.6", "7a:3c:11:22:33:44") }, (name) => name === "tap0"), true, "OpenVPN's other kind on Linux");
  assert.equal(vpnAt(null, { en0: home }), null, "no network");
  assert.equal(vpnAt("127.0.0.1", { lo0: at("127.0.0.1", "00:00:00:00:00:00", true) }), null, "no way out");
  if (Object.values(networkInterfaces()).flat().some((one) => !one.internal && one.family === "IPv4")) assert.equal(typeof (await behindVpn()), "boolean");
});

const lookAtPrivacy = async () => {
  const find = async (pick, what) => { for (let i = 0; i < 200; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`never: ${what}`); };
  (await find(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Privacy")), "Privacy")).click();
  const text = (await find(() => document.querySelector(".no-vpn"), "the note")).textContent;
  (await find(() => [...document.querySelectorAll("label")].find((label) => label.textContent.includes("Stay visible"))?.querySelector("input"), "the box that turns the made-up VPN on")).click();
  await find(() => !document.querySelector(".no-vpn"), "the note gone");
  return { text, still: Boolean([...document.querySelectorAll("h1")].find((h) => h.textContent === "Privacy")) };
};

test("Privacy says when no VPN is found, and stops once one is", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-"));
  let site = null;
  writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), me: await newKeys(), name: "Rowan", people: {} }));
  site = await startSite({ folder, port: PORT, limits: { vpn: async () => site?.view().broadcast === true } });
  t.after(async () => { await site.stop(); rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); });
  const open = await openBrowser(t, 390, 844);
  assert.deepEqual(await open(`${site.url}/#key=${site.key}`, lookAtPrivacy), { text: "No VPN found", still: true });
  assert.equal(site.view().vpn, true);
});
