import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { startSite } from "../src/site.js";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, lineTo, ok, openBrowser, openPage, step, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 8940), DAY = 86_400_000;
const PREVIEW = "/9j/4AAQSkZJRgABAQAAAQABAAD/wAALCAAIAAgBAREA/9k=";
const known = (name, more = {}) => ({ name, text: "", mayPhoto: true, shares: true, messages: [], ...more });
const said = async (r) => (await r.json()).error;
async function untilAsked(check, what, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) if (await check()) return step(what);
  assert.fail(`never: ${what}`);
}
const made = (folder, value) => writeFileSync(join(folder, "data.json"), JSON.stringify({ ownerKey: randomUUID(), people: {}, ...value }));

test("a paid post stays on the seller's computer until Stripe says it is paid", { timeout: 450_000 }, async (t) => {
  const folders = [0, 1].map(() => mkdtempSync(join(tmpdir(), "moonlight-test-"))), [rowan, mirren, mallory] = [await newKeys(), await newKeys(), await newKeys()], fake = await fakeStripe(t);
  made(folders[0], { me: rowan, name: "Rowan", people: { [mirren.pub]: known("Mirren"), [mallory.pub]: known("Mallory") } });
  made(folders[1], { me: mirren, name: "Mirren", people: { [rowan.pub]: known("Rowan") } });
  const start = (i) => startSite({ folder: folders[i], port: PORT + i, stripe: fake.url }), sites = [await start(0), await start(1)], net = await joinHolepunch(), line = await lineTo(net, mallory, rowan.pub);
  t.after(async () => { await line.stop(); await Promise.all([...sites.map((s) => s.stop()), net.stop()]); folders.forEach((f) => rmSync(f, { recursive: true })); });
  const a = sites[0], theirs = () => sites[1].view().people[0], file = (i) => readFileSync(join(folders[i], "data.json"), "utf8");
  await Promise.all(sites.map(openPage));

  assert.equal(await said(await call(a, "post-create", { text: "x", price: 300, title: "T" })), "Add your Stripe key in Settings first");
  const refused = async (key, currency = "gbp") => { const r = await call(a, "pay-key", { key, currency }); assert.equal(r.status, 400); return said(r); };
  assert.equal(await refused("sk_test_madeupforthistest01"), "Use a restricted key. It starts with rk_");
  assert.equal(await refused(KEY, "xyz"), "Choose a currency");
  assert.equal(await refused("rk_test_madeupbutunknown"), "Stripe doesn't recognise that key");
  for (const [path, why] of [["refunds", "That key can make refunds. Set Charges and Refunds to read."], ["payouts", "That key can reach payouts. Set Payouts to none."]]) { fake.reaches = [path]; assert.equal(await refused(KEY), why); }
  fake.reaches = [];
  fake.lacks = { path: "payment_links", right: "rak_payment_link_write" };
  assert.equal(await refused(KEY), "That key needs payment link set to write");
  fake.lacks = { path: "checkout/sessions", right: "rak_checkout_session_read" };
  assert.equal(await refused(KEY), "That key needs checkout session set to read");
  fake.lacks = null; fake.host = "https://pay.example.com/";
  assert.equal(await refused(KEY), "Turn off your custom domain for payment links in Stripe");
  fake.host = "https://buy.stripe.com/test_"; fake.down = true;
  assert.equal(await refused(KEY), "Stripe refused that. Try again.");
  fake.down = false;
  assert.equal(a.view().pay, null, "no refused key is kept");
  await ok(a, "pay-key", { key: KEY, currency: "gbp" });
  assert.deepEqual(a.view().pay, { currency: "gbp", test: true, trouble: null, least: 30, most: 100_000 });
  assert.ok(!JSON.stringify(a.view()).includes(KEY), "the page never gets the key back");
  assert.ok([...fake.links.values()].every((link) => !link.active), "each link made to check a key is off again");
  assert.ok(fake.calls.every((c) => c.version === "2026-09-30.endive"));
  assert.equal(await said(await call(a, "pay-key", { key: KEY, currency: "eur" })), "Remove the key you have first");

  for (const [price, title, why] of [[29, "T", "Set a price from 0.30 to 1000"], [100_001, "T", "Set a price from 0.30 to 1000"], [3.5, "T", "Set a price from 0.30 to 1000"], ["300", "T", "Set a price from 0.30 to 1000"], [300, " ", "Give it a title"]]) assert.equal(await said(await call(a, "post-create", { text: "x", price, title })), why);
  const shot = randomBytes(900_000), secret = `caption-${randomUUID()}`, media = (await (await ok(a, "media", shot, "image/jpeg")).json()).id;
  await ok(a, "post-create", { text: secret, media: [media], price: 300, title: "Estuary at dawn", preview: PREVIEW });
  const post = a.view().posts[0], own = () => a.view().posts.find((p) => p.id === post.id), seen = () => theirs().posts?.find((p) => p.id === post.id);
  await ok(a, "comment", { post: post.id, text: "comment-secret" });
  await until(() => theirs().online && seen() && line.open(), "the locked post reaches Mirren, and Mallory is connected");
  assert.deepEqual(seen(), { id: post.id, rev: post.rev, at: post.at, locked: true, price: { amount: 300, currency: "gbp" }, title: "Estuary at dawn", kind: "photo", preview: PREVIEW, text: "", media: [], likes: {}, liked: null, comments: [] });
  for (const hidden of [secret, media, "comment-secret", KEY]) assert.ok(!file(1).includes(hidden), "nothing locked is on Mirren's computer");

  const list = await line.ask({ ask: "posts" });
  assert.deepEqual(Object.keys(list.posts[0]).sort(), ["at", "id", "kind", "locked", "preview", "price", "rev", "title"], "changed software gets no more than that");
  for (const value of [{ ask: "media", media, from: 0 }, { ask: "react", post: post.id, emoji: "🔥" }, { ask: "comment", post: post.id, text: "hi" }, { ask: "uncomment", post: post.id, comment: own().comments[0].id }, { ask: "buy", post: randomUUID() }, { ask: "buy" }]) assert.equal((await line.ask({ id: randomUUID(), ...value })).ok, false, JSON.stringify(value));

  fake.down = true;
  assert.equal(await said(await call(sites[1], "unlock", { key: rowan.pub, post: post.id })), "Not on sale right now");
  fake.down = false;
  const [one, two] = await Promise.all([1, 2].map(async () => (await ok(sites[1], "unlock", { key: rowan.pub, post: post.id })).json()));
  assert.ok(one.url.startsWith("https://buy.stripe.com/test_"));
  assert.equal(two.url, one.url, "pressing twice opens one payment");
  const linkOf = (url) => [...fake.links.values()].find((link) => link.url === url), mine = linkOf(one.url);
  assert.deepEqual([mine.title, mine.amount, mine.currency, mine.active], ["Estuary at dawn", 300, "gbp", true]);
  const other = await line.ask({ ask: "buy", post: post.id });
  assert.notEqual(other.url, one.url, "each buyer has a link of their own");
  const asked = fake.calls.length;
  for (let n = 0; n < 200; n++) assert.equal((await line.ask({ ask: "buy", post: post.id })).url, other.url);
  assert.ok(fake.calls.length - asked < 12, `200 presses of Unlock cost Stripe ${fake.calls.length - asked} calls`);
  assert.ok(!JSON.stringify(fake.calls).includes(mirren.pub) && !JSON.stringify(fake.calls).includes("Mirren") && !JSON.stringify(fake.calls).includes(secret), "Stripe is told no buyer's key or name, and no caption");

  fake.pay(mine, "unpaid");
  const looks = () => fake.calls.filter((c) => c.path === "checkout/sessions").length, before = looks();
  await until(() => looks() > before + 3, "Moonlight asks Stripe again");
  assert.ok(own().sold === 0 && seen().locked, "a payment that hasn't gone through unlocks nothing");

  await sites[1].stop();
  fake.pay(mine);
  await until(() => own().sold === 1, "the sale is noticed while Mirren is offline");
  assert.equal((await line.ask({ ask: "media", media, from: 0 })).ok, false, "Mirren's payment opens nothing for Mallory");
  sites[1] = await start(1);
  await openPage(sites[1]);
  await until(() => seen()?.media[0]?.have, "the post reaches Mirren once they are back", 270);
  assert.deepEqual([seen().text, seen().bought, seen().locked], [secret, true, undefined]);
  const got = async () => Buffer.from(await (await ok(sites[1], "media-get", { key: rowan.pub, id: media })).arrayBuffer());
  assert.ok((await got()).equals(shot), "whole");
  assert.deepEqual(await (await ok(sites[1], "unlock", { key: rowan.pub, post: post.id })).json(), { paid: true });

  await ok(a, "share", { key: mallory.pub, on: false });
  await until(() => !linkOf(other.url).active, "taking Mallory's access away turns their link off");
  assert.equal((await line.ask({ ask: "buy", post: post.id })).ok, false);
  await ok(a, "share", { key: mallory.pub, on: true });
  assert.deepEqual([(await line.ask({ ask: "buy", post: post.id })).url, linkOf(other.url).active], [other.url, true], "and giving it back turns the same link on");

  await ok(a, "share", { key: mirren.pub, on: false });
  await until(() => theirs().shares === false, "Mirren loses access");
  assert.ok(seen()?.bought && (await got()).equals(shot), "and keeps what they paid for");
  await ok(a, "share", { key: mirren.pub, on: true });
  await ok(a, "post-delete", { id: post.id });
  await ok(a, "post-create", { text: "A free post" });
  await until(() => theirs().posts?.some((p) => p.text === "A free post"), "the post is deleted, and a new one arrives");
  await until(() => !linkOf(other.url).active, "deleting the post turns Mallory's link off");
  assert.ok(seen()?.bought && (await got()).equals(shot), "Mirren still has the one they paid for");
  assert.ok(!a.view().posts.some((p) => p.id === post.id) && existsSync(join(folders[0], "media", media)), "it is off Rowan's page, and its file waits for Mallory's open link");
  fake.pay(linkOf(other.url));
  let whole = Buffer.alloc(0);
  await untilAsked(async () => (await line.ask({ ask: "posts" })).posts.some((p) => p.id === post.id && !p.locked), "Mallory, already on Stripe's page, pays, and is given the deleted post");
  for (let from = 0; from < shot.length; from += 400_000) whole = Buffer.concat([whole, (await line.ask({ ask: "media", media, from })).bytes]);
  assert.ok(whole.equals(shot));
  await until(() => !existsSync(join(folders[0], "media", media)), "then its file is deleted");

  await ok(a, "post-create", { text: "Words for sale", price: 450, title: "An essay" });
  const essay = a.view().posts[0].id, third = (await line.ask({ ask: "buy", post: essay })).url;
  fake.down = true;
  assert.equal(await said(await call(a, "pay-remove")), "Stripe didn't answer. Try again.");
  assert.ok(a.view().pay && linkOf(third).active, "the key stays while its open links can't be turned off");
  fake.down = false;
  await ok(a, "pay-remove");
  assert.deepEqual([a.view().pay, linkOf(third).active, file(0).includes(KEY)], [null, false, false], "removing the key turns off open links and forgets it");
  assert.equal((await line.ask({ ask: "buy", post: essay })).ok, false);
  fake.pay(linkOf(third));
  await ok(a, "pay-key", { key: KEY, currency: "gbp" });
  await until(() => a.view().posts.find((p) => p.id === essay).sold === 1, "a payment made meanwhile counts once the key is back");
  assert.equal((await line.ask({ ask: "posts" })).posts.find((p) => p.id === essay).text, "Words for sale");
});

test("a link left unpaid for a day is turned off, and a payment made meanwhile still counts", { timeout: 120_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [rowan, early, late, gone, away] = await Promise.all([1, 2, 3, 4, 5].map(() => newKeys())), fake = await fakeStripe(t), id = randomUUID(), now = Date.now();
  const linkFor = (name, active) => { const link = { id: `plink_${name}`, url: `https://buy.stripe.com/test_${name}`, active }; fake.links.set(link.id, link); return link; }, sale = (link, hours) => ({ once: randomUUID(), link: link.id, url: link.url, at: now - hours * 3_600_000 });
  const [unpaid, paid, old, weekend] = [linkFor("unpaid", true), linkFor("paid", true), linkFor("old", false), linkFor("weekend", true)];
  fake.pay(paid); paid.active = true;
  made(folder, { me: rowan, name: "Rowan", pay: { key: KEY, currency: "gbp", test: true }, posts: [{ id, at: now - 3 * DAY, text: "x", media: [], price: { amount: 300, currency: "gbp" }, title: "T", preview: null, sales: { [early.pub]: sale(unpaid, 25), [late.pub]: sale(paid, 25), [gone.pub]: { ...sale(old, 50), off: now - 26 * 3_600_000 }, [away.pub]: sale(weekend, 60) } }] });
  const a = await startSite({ folder, port: PORT + 2, stripe: fake.url });
  t.after(async () => { await a.stop(); rmSync(folder, { recursive: true }); });
  const kept = () => JSON.parse(readFileSync(join(folder, "data.json"), "utf8")).posts[0];
  await until(() => a.view().posts[0].sold === 1 && !unpaid.active && !weekend.active && !kept().sales[gone.pub], "the paid one is sold, the unpaid one is off, and the oldest is forgotten", 60);
  assert.deepEqual([Object.keys(kept().sold), Object.keys(kept().sales).sort()], [[late.pub], [early.pub, away.pub].sort()], "one open while the computer was off for 60 hours is still watched for a day");
});

test("a buyer's copy opens only Stripe's own page, and keeps only what its owner bought", { timeout: 300_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [mirren, mallory] = [await newKeys(), await newKeys()], price = { amount: 300, currency: "gbp" }, ids = [1, 2, 3, 4, 5].map(() => randomUUID()), at = Date.now();
  let serve = () => [{ ok: false }], url = "https://buy.stripe.com.example.com/x", posts = [
    { id: ids[0], at, locked: true, price, title: "Locked\u202e", kind: "photo", preview: Buffer.from("<svg onload=alert(1)>").toString("base64"), text: "smuggled", media: [{ id: ids[4], type: "image/jpeg", size: 9 }] },
    { id: ids[1], at, locked: true, price: { amount: -5, currency: "gbp" }, title: "Negative", kind: "photo" },
    { id: ids[2], at, locked: true, price, title: "Odd kind", kind: "<b>" },
    { id: ids[3], at, text: "Never bought", media: [], price, title: "Pushed", bought: true },
  ];
  made(folder, { me: mirren, name: "Mirren", people: { [mallory.pub]: known("Mallory") } });
  const b = await startSite({ folder, port: PORT + 3 }), net = await joinHolepunch(), line = await lineTo(net, mallory, mirren.pub, (value) => [value.ask === "posts" ? { ok: true, posts } : value.ask === "buy" ? { ok: true, url } : value.ask === "media" ? null : { ok: true }].flatMap((head) => (head ? [head] : serve(value))));
  t.after(async () => { await line.stop(); await Promise.all([b.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  await openPage(b);
  const shown = () => b.view().people[0].posts ?? [];
  await until(() => line.open() && b.view().people[0].online, "Mallory is connected", 270);
  await line.ask({ ask: "news" });
  await until(() => shown().length, "their posts arrive");
  assert.deepEqual(shown().map((p) => [p.id, p.title, p.text, p.bought]).sort(), [[ids[0], "Locked", "", undefined], [ids[3], "Pushed", "Never bought", undefined]].sort());
  assert.deepEqual([shown().find((p) => p.locked).media, shown().find((p) => p.locked).preview], [[], null], "a preview that isn't a tiny JPEG is dropped");
  for (url of ["https://buy.stripe.com.example.com/x", "https://buy.stripe.com@example.com/", "http://buy.stripe.com/x", "javascript:alert(1)//https://buy.stripe.com/", "https://example.com/?https://buy.stripe.com/", null]) assert.equal((await call(b, "unlock", { key: mallory.pub, post: ids[0] })).status, 409, String(url));
  url = "https://buy.stripe.com/test_ok";
  const clip = randomBytes(1000), films = Array.from({ length: 11 }, (_, i) => ({ id: randomUUID(), at: at + 10 + i, locked: true, price, title: `Film ${i}`, kind: "video" })), small = { id: randomUUID(), at: at + 1, locked: true, price, title: "Small", kind: "photo" }, shot = { id: randomUUID(), type: "image/jpeg", size: clip.length };
  posts = [...films, small];
  await line.ask({ ask: "news" });
  await until(() => shown().length === 12, "twelve locked posts arrive");
  for (const post of posts) await ok(b, "unlock", { key: mallory.pub, post: post.id });
  posts = [...films.map(({ id, at, title }) => ({ id, at, price, title, text: "", media: [1, 2, 3, 4, 5].map(() => ({ id: randomUUID(), type: "video/mp4", size: 50_000_000 })) })), { id: small.id, at: small.at, price, title: "Small", text: "Mine", media: [shot] }];
  posts.push(...posts.map((post) => ({ ...post, media: [{ id: randomUUID(), type: "video/mp4", size: 50_000_000 }] })));
  serve = (value) => (value.media === shot.id ? [{ ok: true }, clip] : [{ ok: false }]);
  await line.ask({ ask: "news" });
  const mine = () => shown().find((p) => p.id === small.id);
  await until(() => mine()?.media[0]?.have, "a bought photo arrives after eleven films that can't be fetched");
  assert.deepEqual(shown().filter((p) => p.bought).map((p) => p.media.length).sort(), [1, ...films.map(() => 4)], "and every bought film is still on the list, past the 500 MB kept for one person, with four files each however often and however many are sent");
  assert.equal(shown().length, 12);
  posts = [{ id: small.id, at: small.at, text: "gone", media: [] }, { id: ids[0], at, text: "Marker", media: [] }];
  await line.ask({ ask: "news" });
  await until(() => shown().some((p) => p.text === "Marker"), "changed software tries to take the photo back");
  assert.deepEqual([mine().text, mine().title, mine().bought], ["Mine", "Small", true]);
  await ok(b, "block", { key: mallory.pub });
  await ok(b, "unblock", { key: mallory.pub });
  assert.ok(Buffer.from(await (await ok(b, "media-get", { key: mallory.pub, id: shot.id })).arrayBuffer()).equals(clip), "blocking and unblocking keeps it");
  assert.equal(shown().filter((p) => !p.bought).length, 0);
  await until(() => line.open() && b.view().people[0].online, "Mallory is connected again", 270);
  await line.ask({ ask: "hello", name: "Mallory", shares: true });
  posts = [{ id: ids[1], at, text: "Later", media: [] }];
  await line.ask({ ask: "news" });
  await until(() => shown().some((p) => p.text === "Later"), "the next list arrives");
  assert.deepEqual(shown().filter((p) => !p.bought).map((p) => p.id), [ids[1]], "nothing Mirren didn't buy is kept from the last one");
});

test("the page shows a locked post, its price and what happens after Unlock", { timeout: 300_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), [mirren, them] = [await newKeys(), await newKeys()], url = "https://buy.stripe.com/test_x";
  const post = { id: randomUUID(), at: Date.now(), locked: true, price: { amount: 350, currency: "gbp" }, title: "Estuary at dawn", kind: "photo", preview: PREVIEW };
  made(folder, { me: mirren, name: "Mirren", people: { [them.pub]: known("Rowan", { posts: [{ ...post, text: "", media: [], likes: {}, liked: null, comments: [] }] }) } });
  const b = await startSite({ folder, port: PORT + 4 }), open = await openBrowser(t, 390, 844), net = await joinHolepunch();
  let line = null;
  t.after(async () => { await line?.stop(); await Promise.all([b.stop(), net.stop()]); rmSync(folder, { recursive: true }); });
  const seeing = open(`${b.url}/#key=${b.key}`, async () => {
    const find = async (ready) => { for (let i = 0; i < 2700; i++) { const found = ready(); if (found) return found; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`never: ${ready}`); };
    const first = await find(() => document.querySelector(".locked button")), offline = [first.textContent, first.disabled], told = [];
    await fetch("/api/name", { method: "POST", headers: { authorization: `Bearer ${localStorage.getItem("key")}` }, body: '{"name":"Looking"}' });
    const button = await find(() => document.querySelector(".locked button:enabled")), online = button.textContent;
    window.open = () => ({ opener: window, location: { replace: (to) => told.push(to) }, close: () => told.push("closed") });
    button.click();
    const pressed = document.querySelector(".locked button").textContent, again = await find(() => [...document.querySelectorAll(".locked button:enabled")].find((b) => b.textContent === "Open Stripe")), box = document.querySelector(".post").getBoundingClientRect();
    const waiting = document.querySelector(".locked [role=status]").textContent;
    window.open = () => null;
    again.click();
    const link = await find(() => document.querySelector(".locked a"));
    return { title: document.querySelector(".priced h2").textContent, offline, online, pressed, told, waiting, link: [link.href, link.rel], fits: box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth, talk: Boolean(document.querySelector(".post .react")) };
  });
  await until(() => b.view().name === "Looking", "the page shows the post while Rowan is offline", 60);
  line = await lineTo(net, them, mirren.pub, (value) => [value.ask === "posts" ? { ok: true, posts: [post] } : value.ask === "buy" ? { ok: true, url } : { ok: true }]);
  assert.deepEqual(await seeing, { title: "Estuary at dawn", offline: ["£3.50 when online", true], online: "Unlock £3.50", pressed: "Opening Stripe…", told: [url], waiting: "Waiting for payment", link: [url, "noopener noreferrer"], fits: true, talk: false });
});

test("Paywall without a Stripe key points to Settings, can be dismissed, and keeps the draft", { timeout: 60_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "moonlight-test-")), fake = await fakeStripe(t);
  made(folder, { me: await newKeys(), name: "Mirren", hidden: true });
  const b = await startSite({ folder, port: PORT + 5, stripe: fake.url }), open = await openBrowser(t, 320, 700);
  t.after(async () => { await b.stop(); rmSync(folder, { recursive: true }); });
  const seen = await open(`${b.url}/#key=${b.key}`, async () => {
    const find = async (ready) => { for (let i = 0; i < 200; i++) { const found = ready(); if (found) return found; await new Promise((r) => setTimeout(r, 50)); } throw new Error(`never: ${ready}`); };
    const one = (css) => document.querySelector(css), press = (words) => [...document.querySelectorAll("button")].find((b) => b.textContent === words && b.offsetParent).click(), type = (box, words) => { box.value = words; box.dispatchEvent(new Event("input")); }, out = {};
    await find(() => one(".head .btn.red"));
    press("New post"); press("Post text only");
    type(one(".maker textarea"), "Kept words");
    one(".pricing input").click();
    out.need = one(".need").textContent;
    out.lines = one(".need span").getClientRects().length === 1 && one(".need span").offsetHeight < 30;
    press("Share");
    out.refused = one(".maker .note").textContent;
    one(".need [aria-label=Dismiss]").click();
    out.dismissed = [one(".need"), one(".maker .note"), one(".pricing input").checked, one(".maker textarea").value];
    one(".pricing input").click();
    press("Settings");
    out.settings = [one(".maker").open, document.activeElement.name];
    one("[name=stripe]").value = "rk_test_madeupforthistest01";
    press("Save key");
    await find(() => one(".maker").open);
    out.back = [one(".maker textarea").value, one(".pricing input").checked, one(".need")];
    press("Share");
    out.priceless = one(".maker .note").textContent;
    const [, price, title] = document.querySelectorAll(".pricing input");
    type(price, "4.50"); type(title, "An essay");
    press("Share");
    out.shared = (await find(() => one(".priced h2"))).textContent;
    return out;
  });
  assert.deepEqual(seen, { need: "Add Stripe key in Settings", lines: true, refused: "Paywall needs your Stripe key", dismissed: [null, null, false, "Kept words"], settings: [false, "stripe"], back: ["Kept words", true, null], priceless: "Enter a price like 3 or 3.50", shared: "An essay" });
  assert.deepEqual(b.view().posts.map((p) => [p.text, p.price.amount]), [["Kept words", 450]]);
});
