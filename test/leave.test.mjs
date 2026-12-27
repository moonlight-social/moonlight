import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newKeys } from "../src/seal.js";
import { crowd } from "./crowd.mjs";
import { fakeCloudflare, TOKEN } from "./fake-cloudflare.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, openBrowser, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 15400), ROOT = join(import.meta.dirname, ".."), PAGE = "https://billing.stripe.com/p/login/test_madeup";
const about = { page: { title: "", text: "Photographs of harbours" }, topics: [], broadcast: false }, DAY = 86_400_000;
const places = [], downloads = () => { const at = mkdtempSync(join(tmpdir(), "moonlight-downloads-")); places.push(at); return at; };
after(() => { for (const at of places) rmSync(at, { recursive: true, force: true }); });
const leave = async (one, more = {}) => { const r = await call(one.site, "moonlight-delete", { name: "Rowan", ...more }); return [r.status, await r.json()]; };
const isShut = (one) => fetch(one.site.url).then(() => false, () => true);
const takes = (key, more = {}) => ({ key, id: `sub_${key}`, amount: 500, currency: "gbp", page: PAGE, state: "active", paid: Date.now(), renews: Date.now() + 30 * DAY, ends: Date.now() + 33 * DAY, checked: Date.now(), tried: Date.now(), open: true, ...more });

describe("deleting Moonlight", { concurrency: 4 }, () => {
  test("the page deletes everything on the computer and at Cloudflare, and names the folder to put in the bin", { timeout: 120_000 }, async (t) => {
    const fake = await fakeCloudflare(t), into = downloads(), make = await crowd(t, PORT, undefined, { cloudflare: fake.url, pagesFrom: `${fake.url}/site`, pagesIn: into, root: "/made/up/moonlight" }), rowan = await make("Rowan", about);
    await rowan.do("username-reserve", { name: "rowan", token: TOKEN, page: true });
    await until(() => rowan.site.view().username.state === "on", "the page is online");
    const seen = await (await openBrowser(t, 390, 844))(`${rowan.site.url}/#key=${rowan.site.key}`, `async () => {
      const find = async (pick, what) => { for (let i = 0; i < 200; i++) { const found = pick(); if (found) return found; await new Promise((done) => setTimeout(done, 100)); } throw new Error("never: " + what); };
      const button = (label) => find(() => [...document.querySelectorAll("button")].find((b) => b.getClientRects().length && [b.textContent.trim(), b.getAttribute("aria-label")].includes(label)), label);
      (await button("Privacy")).click();
      (await button("Settings")).click();
      (await button("Delete Moonlight")).click();
      const sheet = await find(() => document.querySelector("dialog[open]"), "the pop-up"), go = sheet.querySelector(".red"), name = sheet.querySelector("[name=confirm]"), type = (text) => { name.value = text; name.dispatchEvent(new Event("input")); return go.disabled; };
      const seen = { goes: [...sheet.querySelectorAll("li")].map((one) => one.textContent), shut: [go.disabled, type("rowan"), type("Rowan")] };
      go.click();
      await find(() => /Moonlight is deleted/.test(document.body.innerText), "the end");
      seen.bin = [...document.querySelectorAll(".box .any")].map((one) => one.textContent);
      seen.kept = localStorage.length;
      return seen;
    }`);
    step(JSON.stringify(seen));
    assert.deepEqual(seen, { goes: ["Your messages, posts, contacts and keys", "Your public page", "@rowan, which anyone can then take", "Access from your other devices"], shut: [true, true, false], bin: ["/made/up/moonlight"], kept: 0 });
    assert.deepEqual([existsSync(rowan.folder), fake.projects.size, readdirSync(into)], [false, 0, []]);
    await new Promise((r) => setTimeout(r, 1000));
    assert.ok(await isShut(rowan), "nothing answers at its address");
  });

  test("a copy brings the person back with their username", { timeout: 120_000 }, async (t) => {
    const fake = await fakeCloudflare(t), into = downloads(), make = await crowd(t, PORT + 10, undefined, { cloudflare: fake.url, pagesFrom: `${fake.url}/site`, pagesIn: into }), rowan = await make("Rowan", { ...about, phones: [{ id: "one", hash: "made-up", at: 1 }] });
    await rowan.do("username-reserve", { name: "rowan", token: TOKEN, page: true });
    await rowan.post("Low tide", null, { public: true });
    await until(() => fake.get("moonlight-rowan", "/").bytes.includes("Low tide"), "the post is on the page", 60);
    fake.lost = "old";
    assert.deepEqual(await leave(rowan, { keep: true, keepNames: true }), [400, { error: "Cloudflare didn't answer. Try again." }], "an old copy of the page with the post on it is still up");
    assert.ok(fake.projects.get("moonlight-rowan").deployments.length > 1 && existsSync(rowan.folder));
    fake.lost = "right";
    assert.deepEqual((await leave(rowan, { keep: true, keepNames: true }))[1].left.map((one) => one.text), ["Delete moonlight-rowan in Cloudflare"], "a refusal part way is named, never passed over");
    fake.lost = null;
    await rowan.do("web-token", { token: TOKEN });
    const [status, told] = await leave(rowan, { keep: true, keepNames: true });
    assert.equal(fake.projects.get("moonlight-rowan").deployments.length, 1, "only the small page is left");
    assert.deepEqual([status, told.copy, told.rest], [200, join(into, "Moonlight copy"), null]);
    assert.equal(existsSync(rowan.folder), false);
    assert.equal(statSync(told.copy).mode & 0o777, 0o700, "only the person can open the copy");
    assert.match(readFileSync(join(told.copy, "How to come back.txt"), "utf8"), /Rename this folder to \.moonlight/);
    assert.deepEqual([[...fake.projects.keys()], fake.get("moonlight-rowan", "/").bytes.includes("Low tide")], [["moonlight-rowan"], false], "the username stays, the posts go from the web");
    while (!(await isShut(rowan))) await new Promise((r) => setTimeout(r, 100));
    renameSync(told.copy, rowan.folder);
    await rowan.start();
    const back = rowan.site.view();
    assert.deepEqual([back.name, back.username.name, back.posts.map((post) => post.text), rowan.saved().me.pub, rowan.saved().phones], ["Rowan", "rowan", ["Low tide"], rowan.key, []]);
  });

  test("a username Cloudflare refuses doesn't leave posts up at the other one", { timeout: 120_000 }, async (t) => {
    const fake = await fakeCloudflare(t), make = await crowd(t, PORT + 15, undefined, { cloudflare: fake.url, pagesFrom: `${fake.url}/site`, pagesIn: downloads() }), rowan = await make("Rowan", about);
    await rowan.do("username-reserve", { name: "harbour-rowan", token: TOKEN });
    await rowan.do("username-reserve", { name: "rowan", page: true });
    await rowan.post("Low tide", null, { public: true });
    await until(() => ["rowan", "harbour-rowan"].every((name) => fake.get(`moonlight-${name}`, "/").bytes.includes("Low tide")), "the post is at both addresses", 90);
    await rowan.stop();
    const saved = rowan.saved(), old = saved.username.held.find((one) => one.name === "harbour-rowan");
    Object.assign(old, { token: "a-made-up-token-cloudflare-refuses", kind: "token", trouble: "Cloudflare doesn't recognise that token" });
    writeFileSync(join(rowan.folder, "data.json"), JSON.stringify(saved));
    await rowan.start();
    assert.equal((await call(rowan.site, "web-off", { forget: true })).status, 200);
    assert.ok(fake.get("moonlight-harbour-rowan", "/").bytes.includes("Low tide"), "the page is off, and the refused address still shows the post");
    const [status, told] = await leave(rowan, { keep: true, keepNames: true });
    assert.deepEqual([status, told.left.map((one) => one.text)], [409, ["Delete moonlight-harbour-rowan in Cloudflare"]]);
    assert.equal((await leave(rowan, { keep: true, keepNames: true, done: told.left.map((one) => one.text) }))[0], 200);
    assert.equal(fake.get("moonlight-rowan", "/").bytes.includes("Low tide"), false);
  });

  test("nothing on the computer goes until Cloudflare and Stripe have answered", { timeout: 120_000 }, async (t) => {
    const fake = await fakeCloudflare(t), stripe = await fakeStripe(t), make = await crowd(t, PORT + 20, stripe.url, { cloudflare: fake.url, pagesFrom: `${fake.url}/site`, pagesIn: downloads() }), one = await newKeys();
    const rowan = await make("Rowan", { ...about, pay: { key: KEY, currency: "gbp", test: true, needs: [] }, subscriptions: [takes(one.pub)] });
    stripe.subscriptions.set(`sub_${one.pub}`, { id: `sub_${one.pub}`, status: "canceled", start_date: 1, items: { data: [{ current_period_start: 1, current_period_end: 2 }] } });
    await rowan.do("username-reserve", { name: "rowan", token: TOKEN });
    writeFileSync(join(rowan.folder, "mine.txt"), "not Moonlight's");
    assert.deepEqual(await leave(rowan, { name: "rowan" }), [400, { error: "Type your name to delete Moonlight" }]);
    fake.down = true;
    assert.deepEqual(await leave(rowan), [400, { error: "Cloudflare didn't answer. Try again." }]);
    fake.down = false; stripe.down = true;
    assert.deepEqual(await leave(rowan), [502, { error: "Stripe didn't answer. Try again." }]);
    stripe.down = false;
    assert.deepEqual([fake.projects.size, rowan.saved().name, rowan.site.view().username.name], [1, "Rowan", "rowan"], "all is as it was");
    const [status, told] = await leave(rowan);
    assert.deepEqual([status, told.rest, readdirSync(rowan.folder)], [200, rowan.folder, ["mine.txt"]], "a file Moonlight didn't make stays");
  });

  test("subscriptions end first, and what Moonlight can't end is named", { timeout: 120_000 }, async (t) => {
    const stripe = await fakeStripe(t), make = await crowd(t, PORT + 30, stripe.url, { pagesIn: downloads() }), [one, two, mirren, isla, fergus] = await Promise.all([1, 2, 3, 4, 5].map(newKeys)), pay = { key: KEY, currency: "gbp", test: true, needs: [] };
    for (const { pub } of [one, two]) { const start = Math.floor(Date.now() / 1000); stripe.subscriptions.set(`sub_${pub}`, { id: `sub_${pub}`, status: "active", start_date: start, items: { data: [{ current_period_start: start, current_period_end: start + 86_400 * 30 }] } }); }
    const link = { id: "plink_madeup", url: "https://buy.stripe.com/test_madeup", active: true, title: "Low tide" };
    stripe.links.set(link.id, link);
    const post = { id: "11111111-1111-4111-8111-111111111111", at: Date.now(), text: "", media: [], sale: { title: "Low tide", amount: 300, currency: "gbp" }, sales: { [one.pub]: { link: link.id, url: link.url, at: Date.now() } } };
    const rowan = await make("Rowan", { ...about, pay, posts: [post], subscriptions: [takes(one.pub), takes(two.pub)], people: Object.fromEntries([[mirren, "Mirren", "active"], [isla, "Isla", "held"], [fergus, "Fergus", "ending"]].map(([{ pub }, name, state]) => [pub, { name, text: "", mayPhoto: false, shares: true, messages: [], subscription: { state, until: Date.now() + DAY, amount: 500, currency: "gbp", page: PAGE } }])) });
    const mine = { text: "Cancel your subscription to Mirren", url: PAGE }, held = { text: "Cancel your subscription to Isla", url: PAGE }, done = [mine.text, held.text], theirs = { text: "End 2 subscriptions in Stripe", url: "https://dashboard.stripe.com/subscriptions" };
    assert.deepEqual(await leave(rowan), [409, { error: "Do these first", left: [mine, held] }], "one on hold may still be charged, and one that is ending isn't listed");
    assert.equal(link.active, true, "nothing has ended yet");
    assert.deepEqual(await leave(rowan, { done }), [409, { error: "Do these first", left: [mine, held, theirs] }]);
    assert.equal(link.active, false, "the open payment link is off");
    assert.equal(rowan.saved().name, "Rowan");
    stripe.subscriptions.get(`sub_${one.pub}`).status = "canceled";
    assert.deepEqual((await leave(rowan, { done }))[1].left[2].text, "End 1 subscription in Stripe");
    const running = stripe.subscriptions.get(`sub_${two.pub}`);
    stripe.mayEnd = true;
    stripe.subscriptions.delete(running.id);
    assert.equal((await leave(rowan, { done }))[1].left[2].text, "End 1 subscription in Stripe", "one this key can't see may be in another Stripe account");
    stripe.subscriptions.set(running.id, running);
    assert.equal((await leave(rowan, { done }))[0], 200);
    assert.equal(running.status, "canceled", "a key that may end it does");
    assert.equal(existsSync(rowan.folder), false);
  });

  test("Moonlight started as a person starts it stops by itself once it is deleted", { timeout: 60_000 }, async () => {
    const folder = join(downloads(), "home"), child = spawn(process.execPath, ["start.mjs", folder, String(PORT + 40)], { cwd: ROOT, env: { ...process.env, MOONLIGHT_OPEN: "", CLAUDECODE: "" } }), ended = new Promise((done) => child.once("exit", done));
    const key = await new Promise((found) => { let said = ""; child.stdout.on("data", (part) => { said += part; const at = said.match(/#key=(\S+)/); if (at) found(at[1]); }); }), site = { url: `http://localhost:${PORT + 40}`, key };
    await call(site, "name", { name: "Rowan" });
    const [status, told] = await leave({ site });
    assert.deepEqual([status, told, await ended, existsSync(folder)], [200, { root: ROOT, copy: null, rest: null }, 0, false]);
  });
});
