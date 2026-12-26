import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { joinHolepunch } from "../src/holepunch.js";
import { newKeys } from "../src/seal.js";
import { readAnswer } from "../src/subscriptions.js";
import { creatorWith, crowd, film, follows } from "./crowd.mjs";
import { fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, lineTo, openBrowser, until, visitTo } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 9100), DAY = 86_400_000, PAGE = "https://billing.stripe.com/p/login/test_madeup";
const PAY = { key: KEY, currency: "gbp", test: true };
const said = async (r) => (await r.json()).error;
const known = (name, more = {}) => ({ name, text: "", mayPhoto: true, shares: true, messages: [], ...more });
const everything = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
const holds = (folder, words) => everything(folder).some((path) => existsSync(path) && readFileSync(path).includes(words));
const linkOf = (fake, url) => [...fake.links.values()].find((link) => link.url === url);
const subscribed = async (fake, one, creator) => fake.subscribe(linkOf(fake, (await (await one.do("subscribe", { key: creator })).json()).url));
const looks = (one, creator, ready, what) => { const again = setInterval(() => one.do("subscription-look", { key: creator }).catch(() => {}), 2000); return until(ready, what, 90).finally(() => clearInterval(again)); };

test("a subscription opens old and new posts, and a missed payment closes them after 3 days", { timeout: 400_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT, fake.url), net = await joinHolepunch();
  t.after(() => net.stop());
  const { rowan, keys, creator } = await creatorWith(make, { followers: 3, pay: PAY }), mallory = keys[2], shot = film(400_000);
  await rowan.do("pay-monthly", { on: true, amount: 500, page: PAGE });
  await rowan.post("Older, with a film", shot, { subscribers: true });
  await rowan.post("Older, in words", null, { subscribers: true });
  await rowan.post("For everyone", null);
  await rowan.do("post-create", { text: "The whole essay", price: 300, title: "An essay" });
  const mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), fergus = await make("Fergus", { me: keys[1], ...follows(creator, { helps: true }) });
  const at = rowan.key, posts = (one) => one.person(at)?.posts ?? [], own = (text) => rowan.site.view().posts.find((post) => post.text === text), hidden = [...["Older, with a film", "Older, in words"].map((text) => own(text).id), own("Older, with a film").media[0].id];
  await until(() => mirren.has(at, "For everyone") && fergus.has(at, "For everyone"), "the post for everyone reaches both");
  assert.deepEqual(mirren.person(at).monthly, { amount: 500, currency: "gbp" });
  for (const one of [mirren, fergus]) assert.deepEqual(posts(one).map((post) => post.title ?? post.text).sort(), ["An essay", "For everyone"]);
  assert.equal(await said(await call(rowan.site, "post-create", { text: "x", subscribers: true, price: 300, title: "x" })), "Choose subscribers or a price");

  const visiting = async (who, run) => { const line = await visitTo(net, who, at, creator.visits); await run(line); line.stop(); }, peer = randomBytes(32).toString("hex");
  const turnedAway = async (line) => {
    const listed = await line.ask({ ask: "posts" }), feeds = await line.ask({ ask: "feed", peer, helps: true, lacks: false, got: hidden });
    assert.deepEqual(feeds.feeds.map((feed) => feed.name), ["followers"], "the key to subscribers' posts goes only to subscribers");
    for (const id of hidden) assert.ok(!JSON.stringify([listed, feeds]).includes(id), "and nobody else is told they exist");
    for (const value of [{ ask: "media", media: hidden[2], from: 0 }, { ask: "react", post: hidden[0], emoji: "🔥" }, { ask: "comment", post: hidden[0], text: "hi" }, { ask: "buy", post: hidden[0] }, { ask: "block", feed: "subscribers", index: 0 }]) assert.equal((await line.ask({ id: randomUUID(), ...value })).ok, false, JSON.stringify(value));
  };
  await visiting(mallory, async (line) => {
    await turnedAway(line);
    await line.ask({ ask: "hello", name: "Mallory", shares: true, subscription: { state: "active", until: Date.now() + 365 * DAY, amount: 500, currency: "gbp" }, monthly: { amount: 1, currency: "gbp" } });
    await line.ask({ ask: "subscription" });
    await turnedAway(line);
  });

  const essay = posts(mirren).find((post) => post.locked).id, unlocked = await (await mirren.do("unlock", { key: at, post: essay })).json();
  fake.pay(linkOf(fake, unlocked.url));
  const sub = await subscribed(fake, mirren, at), link = [...fake.links.values()].find((one) => one.price);
  assert.deepEqual([link.amount, link.currency, link.active], [500, "gbp", false]);
  await until(() => mirren.has(at, "Older, with a film") && mirren.has(at, "Older, in words") && mirren.has(at, "The whole essay"), "both older posts and the essay open");
  assert.ok((await mirren.file(at, hidden[2])).equals(shot), "whole");
  assert.deepEqual([mirren.person(at).subscription.state, Math.round((mirren.person(at).subscription.until - Date.now()) / DAY), mirren.person(at).subscription.page], ["active", 30, PAGE]);
  await rowan.post("New this week", null, { subscribers: true });
  await until(() => mirren.has(at, "New this week"), "a new one arrives", 60);
  assert.ok(!JSON.stringify(fake.calls).includes(mirren.key) && !JSON.stringify(fake.calls).includes("Mirren"), "Stripe is told no key and no name");
  assert.deepEqual(rowan.site.view().subscribers, 1);
  await visiting(mallory, turnedAway);
  assert.deepEqual([fergus.saved().people[at].feeds.map((feed) => feed.name), posts(fergus).length, holds(fergus.folder, hidden[0])], [["followers"], 2, false], "a supporter who doesn't subscribe holds none of it");

  const before = rowan.saved().feeds.subscribers.secret, missed = Math.floor(Date.now() / 1000) * 1000 - 3 * DAY + 45_000;
  fake.turn(sub, { from: missed, to: missed + 30 * DAY, status: "past_due" });
  await looks(mirren, at, () => mirren.person(at).subscription.state === "late", "the missed payment is noticed");
  assert.ok(Date.now() < missed + 3 * DAY && mirren.has(at, "Older, with a film") && mirren.has(at, "New this week"), "and the posts stay for 3 days");
  await until(() => !posts(mirren).some((post) => post.subscribers), "then they go", 60);
  assert.ok(Date.now() >= missed + 3 * DAY, "no sooner");
  await until(() => rowan.saved().feeds.subscribers.secret !== before, "the feed they had a key to is over", 60);
  await until(() => !everything(mirren.folder).some((path) => path.endsWith(hidden[2])) && !holds(mirren.folder, hidden[0]) && !mirren.saved().people[at].feeds.some((feed) => feed.name === "subscribers"), "nothing of them is left in Mirren's folder", 60);
  assert.ok(mirren.has(at, "The whole essay") && mirren.has(at, "For everyone"), "the essay they bought stays, with the post for everyone");
  await rowan.post("After the lapse", null, { subscribers: true });
  await rowan.post("Later, for everyone", null);
  await until(() => mirren.has(at, "Later, for everyone") && fergus.has(at, "Later, for everyone"), "a later post for everyone arrives", 90);
  assert.ok(!mirren.person(at).posts.some((post) => post.subscribers) && !holds(mirren.folder, own("After the lapse").id));
  await visiting(keys[0], turnedAway);

  fake.turn(sub, { from: missed, to: missed + 30 * DAY, status: "active" });
  await looks(mirren, at, () => mirren.has(at, "After the lapse") && mirren.has(at, "Older, with a film"), "once the card is put right, everything opens again");
});

test("a cancelled subscription lasts until the paid month ends", { timeout: 300_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT + 10, fake.url), { rowan, keys, creator } = await creatorWith(make, { followers: 1, pay: PAY });
  await rowan.do("pay-monthly", { on: true, amount: 500, page: PAGE });
  await rowan.post("For subscribers", null, { subscribers: true });
  const mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), at = rowan.key, state = () => mirren.person(at)?.subscription?.state;
  await until(() => mirren.person(at)?.monthly, "Mirren sees the price");
  const sub = await subscribed(fake, mirren, at);
  await until(() => mirren.has(at, "For subscribers"), "and subscribes");
  const ends = Date.now() + 45_000;
  fake.turn(sub, { to: ends, cancel_at_period_end: true });
  await looks(mirren, at, () => state() === "ending", "they cancel on Stripe's page");
  assert.equal(mirren.person(at).subscription.until, Math.floor(ends / 1000) * 1000);
  assert.ok(Date.now() < ends && mirren.has(at, "For subscribers"), "the post stays while the month is paid for");
  fake.turn(sub, { status: "canceled", ended_at: Math.floor(ends / 1000), cancellation_details: { reason: "cancellation_requested" } });
  await until(() => !mirren.has(at, "For subscribers"), "then it goes", 60);
  assert.ok(Date.now() >= Math.floor(ends / 1000) * 1000);
  await until(() => rowan.saved().subscriptions.length === 0 && !mirren.person(at).subscription, "both forget the subscription", 60);
  assert.deepEqual(mirren.person(at).monthly, { amount: 500, currency: "gbp" }, "and Mirren can subscribe again");
});

test("a renewal missed while the creator's computer was off costs the subscriber nothing", { timeout: 300_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT + 20, fake.url), { rowan, keys, creator } = await creatorWith(make, { followers: 1, pay: PAY });
  await rowan.do("pay-monthly", { on: true, amount: 500, page: PAGE });
  await rowan.post("For subscribers", null, { subscribers: true });
  const mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), at = rowan.key;
  await until(() => mirren.person(at)?.monthly, "Mirren sees the price");
  const sub = await subscribed(fake, mirren, at);
  await until(() => mirren.has(at, "For subscribers"), "and subscribes");
  await rowan.stop();
  const file = join(rowan.folder, "data.json"), kept = rowan.saved(), now = Date.now();
  Object.assign(kept.subscriptions[0], { paid: now - 9 * DAY, ends: now - 6 * DAY, checked: now - 20 * DAY, tried: now - 20 * DAY });
  writeFileSync(file, JSON.stringify(kept));
  fake.turn(sub, { from: now - 9 * DAY, to: now + 21 * DAY });
  fake.down = true;
  await rowan.start();
  const asked = () => fake.calls.filter((c) => c.path.startsWith("subscriptions/")).length, before = asked();
  await until(() => asked() > before, "Rowan's computer is back, and Stripe doesn't answer yet", 60);
  await rowan.post("After the break", null, { subscribers: true });
  await until(() => mirren.has(at, "After the break"), "Mirren still gets subscribers' posts", 90);
  assert.equal(rowan.saved().feeds.subscribers.secret, kept.feeds.subscribers.secret, "in the same feed");
  fake.down = false;
  await until(() => rowan.saved().subscriptions[0].paid > Date.now() + 20 * DAY, "Stripe says the month is paid", 90);
  assert.ok(mirren.has(at, "For subscribers") && mirren.person(at).subscription.state === "active");

  await rowan.do("pay-remove");
  await until(() => !mirren.person(at).monthly, "removing the key ends the offer", 60);
  assert.deepEqual([rowan.site.view().subscriptions, rowan.site.view().monthly, sub.status, mirren.person(at).subscription.page], [1, null, "active", PAGE], "the subscription runs on in Stripe, and Mirren can still cancel it");
  assert.ok(mirren.has(at, "After the break"), "and what they paid for stays open");
});

test("a saved key without the new permissions is told which it needs, and still sells posts and takes tips", { timeout: 300_000 }, async (t) => {
  const fake = await fakeStripe(t), make = await crowd(t, PORT + 30), mirren = await newKeys(), rowan = await (await crowd(t, PORT + 31, fake.url))("Rowan", { pay: PAY, people: { [mirren.pub]: known("Mirren") } }), net = await joinHolepunch(), line = await lineTo(net, mirren, rowan.key);
  t.after(async () => { await line.stop(); await net.stop(); });
  assert.ok(make);
  const set = (more = {}) => call(rowan.site, "pay-monthly", { on: true, amount: 500, page: PAGE, ...more });
  const needs = { products: "Products: write", prices: "Prices: write", subscriptions: "Subscriptions: read" };
  for (const refuses of [["products"], ["prices"], ["subscriptions"], ["products", "prices", "subscriptions"]]) {
    fake.refuses = refuses;
    assert.equal(await said(await set()), `That key needs ${refuses.map((one) => needs[one]).join(", ")}`);
    assert.deepEqual(rowan.site.view().keyNeeds, refuses.map((one) => needs[one]));
  }
  assert.deepEqual([rowan.site.view().monthly, fake.products.size, fake.prices.size], [null, 0, 0], "nothing is left behind in Stripe");
  assert.equal(await said(await call(rowan.site, "post-create", { text: "x", subscribers: true })), "Turn on subscriptions in Settings first");
  await rowan.do("tips", { on: true });
  await rowan.do("post-create", { text: "Words for sale", price: 300, title: "An essay" });
  await until(() => line.open(), "Mirren is connected", 270);
  const essay = rowan.site.view().posts[0].id;
  fake.pay(linkOf(fake, (await line.ask({ ask: "buy", post: essay })).url));
  await until(() => rowan.site.view().posts[0].sold === 1, "a paid post still sells", 30);
  assert.ok((await line.ask({ ask: "tip", tip: randomUUID(), amount: 500, currency: "gbp", note: "" })).url, "and tips are still taken");
  await rowan.do("pay-remove");
  await rowan.do("pay-key", { key: KEY, currency: "gbp" });
  assert.deepEqual(rowan.site.view().keyNeeds, Object.values(needs), "a key is saved without them, and says so");

  fake.refuses = [];
  for (const [more, why] of [[{ amount: 29 }, "Set a price from 0.30 to 1000"], [{ amount: 100_001 }, "Set a price from 0.30 to 1000"], [{ amount: "500" }, "Set a price from 0.30 to 1000"], [{ page: "" }, "Add your Stripe customer page link"], [{ page: "https://billing.stripe.com.example.com/p/login/test_x" }, "Add your Stripe customer page link"], [{ page: "https://billing.stripe.com/p/login/" }, "Add your Stripe customer page link"], [{ page: "https://billing.stripe.com/p/login/abc" }, "Use your test customer page link"]]) assert.equal(await said(await set(more)), why, JSON.stringify(more));
  assert.equal((await set()).status, 200);
  assert.deepEqual([rowan.site.view().monthly, rowan.site.view().keyNeeds], [{ on: true, amount: 500, page: PAGE }, []]);
});

test("changed software can't fake, share or stretch a subscription", { timeout: 300_000 }, async (t) => {
  const fake = await fakeStripe(t), [mirren, mallory] = [await newKeys(), await newKeys()], rowan = await (await crowd(t, PORT + 40, fake.url))("Rowan", { pay: PAY, people: { [mirren.pub]: known("Mirren"), [mallory.pub]: known("Mallory") } }), net = await joinHolepunch();
  const heard = { [mirren.pub]: [], [mallory.pub]: [] }, connect = (keys) => lineTo(net, keys, rowan.key, (value) => { heard[keys.pub].push(value); return [{ ok: true }]; }), [mirrens, mallorys] = await Promise.all([mirren, mallory].map(connect));
  t.after(async () => { await mirrens.stop(); await mallorys.stop(); await net.stop(); });
  const hello = (keys) => heard[keys.pub].findLast((value) => value.ask === "hello"), listed = async (line) => (await line.ask({ ask: "posts" })).posts.map((post) => post.text);
  await until(() => mirrens.open() && mallorys.open(), "both are connected", 270);
  assert.equal((await mallorys.ask({ ask: "subscribe" })).ok, false, "nothing to subscribe to yet");
  await rowan.do("pay-monthly", { on: true, amount: 500, page: PAGE });
  await rowan.post("For subscribers", null, { subscribers: true });
  await rowan.post("For everyone", null);
  assert.deepEqual([await listed(mirrens), await listed(mallorys)], [["For everyone"], ["For everyone"]], "a connection on an older version gets the post for everyone, and no sign of the other");
  assert.deepEqual([hello(mallory).monthly, hello(mallory).subscription], [{ amount: 500, currency: "gbp" }, undefined]);

  const first = await mallorys.ask({ ask: "subscribe", price: 1, amount: 1 }), asked = fake.calls.length;
  for (let n = 0; n < 200; n++) assert.equal((await mallorys.ask({ ask: "subscribe" })).url, first.url);
  assert.ok(fake.calls.length - asked < 12, `200 presses cost Stripe ${fake.calls.length - asked} calls`);
  const second = await mirrens.ask({ ask: "subscribe" });
  assert.notEqual(second.url, first.url, "each has a link of their own");
  const sub = fake.subscribe(linkOf(fake, second.url));
  await until(() => hello(mirren).subscription?.state === "active", "Mirren subscribes", 30);
  assert.deepEqual([(await listed(mirrens)).sort(), await listed(mallorys)], [["For everyone", "For subscribers"], ["For everyone"]], "which opens nothing for Mallory");
  assert.equal((await mirrens.ask({ ask: "subscribe" })).running, true, "and Mirren can't pay twice");

  const theirLink = linkOf(fake, first.url);
  fake.sessions.push({ id: "cs_test_x", payment_link: theirLink.id, status: "complete", payment_status: "unpaid", subscription: `sub_${randomUUID()}` });
  const sessions = () => fake.calls.filter((c) => c.path === "checkout/sessions").length, before = sessions();
  await until(() => sessions() > before + 3, "an unpaid one is looked at again", 60);
  assert.deepEqual(await listed(mallorys), ["For everyone"]);
  fake.sessions.push({ id: "cs_test_y", payment_link: theirLink.id, status: "complete", payment_status: "paid", subscription: sub.id });
  await until(() => !rowan.saved().subscribing.length, "Stripe names Mirren's subscription on Mallory's link", 60);
  assert.deepEqual([await listed(mallorys), rowan.saved().subscriptions.map((one) => one.key)], [["For everyone"], [mirren.pub]], "one subscription belongs to one person");

  const checks = () => fake.calls.filter((c) => c.path.startsWith("subscriptions/")).length, was = checks();
  for (let n = 0; n < 200; n++) await mirrens.ask({ ask: "subscription", until: Date.now() + 365 * DAY });
  assert.ok(checks() - was <= 2, `200 asks to look again cost Stripe ${checks() - was} calls`);

  const old = await mallorys.ask({ ask: "subscribe" });
  assert.equal((await call(rowan.site, "pay-monthly", { on: true, amount: 700, page: PAGE })).status, 200);
  const next = await mallorys.ask({ ask: "subscribe" });
  assert.deepEqual([linkOf(fake, next.url).amount, linkOf(fake, old.url).active, hello(mirren).subscription.amount], [700, false, 500], "a new price is for new subscribers only");
  assert.deepEqual([...fake.prices.values()].map((price) => [price.unit_amount, price.active]), [[500, false], [700, true]]);
  assert.equal(fake.products.size, 1);

  await rowan.do("share", { key: mirren.pub, on: false });
  assert.equal((await mirrens.ask({ ask: "posts" })).ok, false, "taking access away beats a subscription");
  await until(() => hello(mirren).subscription?.state === "held", "and Mirren is told, with the page to cancel on", 30);
  assert.equal(hello(mirren).subscription.page, PAGE);
  await rowan.do("share", { key: mirren.pub, on: true });
  assert.deepEqual((await listed(mirrens)).sort(), ["For everyone", "For subscribers"]);
  await rowan.do("pay-monthly", { on: false });
  await until(() => !linkOf(fake, next.url).active && !hello(mallory).monthly, "turning subscriptions off closes open links", 60);
  assert.equal((await mallorys.ask({ ask: "subscribe" })).ok, false);
  assert.ok((await listed(mirrens)).includes("For subscribers"), "and those who subscribe keep what they pay for");
});

test("a subscriber's copy opens only Stripe's own pages", { timeout: 300_000 }, async (t) => {
  const mallory = await newKeys(), mirren = await (await crowd(t, PORT + 50))("Mirren", { people: { [mallory.pub]: known("Mallory") } }), net = await joinHolepunch();
  let url = null, posts = [];
  const line = await lineTo(net, mallory, mirren.key, (value) => [value.ask === "subscribe" ? { ok: true, url } : value.ask === "posts" ? { ok: true, posts } : { ok: true }]), at = mallory.pub, them = () => mirren.person(at);
  t.after(async () => { await line.stop(); await net.stop(); });
  await until(() => line.open() && them().online, "Mallory is connected", 270);
  const hello = (more) => line.ask({ ask: "hello", name: "Mallory", shares: true, ...more }), press = () => call(mirren.site, "subscribe", { key: at });
  for (const monthly of ["gbp", { amount: 500 }, { amount: 29, currency: "gbp" }, { amount: "500", currency: "gbp" }, { amount: 500, currency: "toString" }]) { await hello({ monthly }); assert.equal(them().monthly, null, JSON.stringify(monthly)); }
  assert.equal((await press()).status, 409);
  await hello({ monthly: { amount: 500, currency: "gbp" } });
  for (url of ["https://buy.stripe.com.example.com/x", "https://billing.stripe.com/p/login/x", "javascript:alert(1)//https://buy.stripe.com/", null]) assert.equal((await press()).status, 409, String(url));
  assert.equal(them().subscribing, null);
  const price = { amount: 500, currency: "gbp", until: Date.now() + DAY };
  for (const page of ["https://billing.stripe.com.example.com/p/login/x", "javascript:alert(1)", "https://billing.stripe.com@example.com/p/login/x", 7]) { await hello({ subscription: { ...price, state: "active", page } }); assert.deepEqual([them().subscription.state, them().subscription.page], ["active", null], String(page)); }
  for (const bad of [{ state: "forever" }, { state: "active", until: "x" }, { state: "active", amount: 1 }]) { await hello({ subscription: { ...price, ...bad } }); assert.equal(them().subscription, undefined, JSON.stringify(bad)); }
  posts = [{ id: randomUUID(), at: Date.now(), text: "Kept", subscribers: true, media: [] }, { id: randomUUID(), at: Date.now(), text: "Open", media: [] }];
  await hello({ subscription: { ...price, state: "ending", until: Date.now() + 6000 } });
  await until(() => mirren.has(at, "Kept"), "a subscribers' post arrives", 30);
  await line.stop();
  await until(() => !mirren.has(at, "Kept"), "and goes when the subscription ends, with its owner offline", 60);
  assert.ok(mirren.has(at, "Open"));
});

test("what Stripe says of a subscription decides how long it opens posts", () => {
  const now = Date.parse("2026-06-20"), start = now - 10 * DAY, end = start + 30 * DAY, told = { status: "active", began: start - 60 * DAY, start, end, cancelAt: null, endedAt: null, reason: null };
  const read = (more, paid = 0) => { const { state, ends } = readAnswer({ ...told, ...more }, paid, now); return [state, Math.round((ends - now) / DAY * 100) / 100]; };
  assert.deepEqual(read({}), ["active", 23]);
  assert.deepEqual(read({ status: "trialing" }), ["active", 23]);
  assert.deepEqual(read({ cancelAt: end }), ["ending", 20]);
  assert.deepEqual(read({ start: now - 3_600_000, end: now + 30 * DAY }), ["active", 2.96], "a renewal not yet charged is not yet paid");
  assert.deepEqual(read({ began: now - 3_600_000, start: now - 3_600_000, end: now + 30 * DAY }), ["active", 33], "the first month was paid at the start");
  assert.deepEqual(read({ status: "past_due", start: now - DAY, end: now + 29 * DAY }), ["late", 2]);
  assert.deepEqual(read({ status: "unpaid" }), ["late", -7]);
  assert.deepEqual(read({ status: "incomplete" })[0], "late");
  assert.ok(read({ status: "incomplete" })[1] < -365);
  assert.deepEqual(read({ status: "canceled", endedAt: now, reason: "cancellation_requested" }, end), ["over", 20], "cancelled at once, the paid month still counts");
  assert.deepEqual(read({ status: "canceled", endedAt: now, reason: "cancellation_requested" }, start), ["over", 0], "a month never paid for doesn't");
  assert.deepEqual(read({ status: "canceled", endedAt: now, reason: "payment_failed", start: now - DAY }, now - DAY), ["over", 2]);
  assert.deepEqual(read({ status: "canceled", endedAt: now, reason: "payment_disputed" }, end), ["over", 0]);
});

test("the page sets a price, subscribes and shows where to cancel", { timeout: 300_000 }, async (t) => {
  const fake = await fakeStripe(t), [mine, theirs] = [await newKeys(), await newKeys()], make = await crowd(t, PORT + 60, fake.url);
  const rowan = await make("Rowan", { me: mine, pay: PAY, people: { [theirs.pub]: known("Mirren") } }), mirren = await make("Mirren", { me: theirs, people: { [mine.pub]: known("Rowan") } }), wide = await openBrowser(t, 1100, 900), narrow = await openBrowser(t, 390, 844);
  const steps = (run) => `async () => {
    const find = async (ready) => { for (let i = 0; i < 900; i++) { const found = ready(); if (found) return found; await new Promise((r) => setTimeout(r, 100)); } throw new Error("never: " + ready); };
    const all = (css) => [...document.querySelectorAll(css)], named = (words, css = "button, a") => all(css).find((x) => x.textContent.trim() === words || x.ariaLabel === words), press = async (words, css) => (await find(() => named(words, css))).click(), type = (box, words) => { box.value = words; box.dispatchEvent(new Event("input", { bubbles: true })); };
    return (${run})({ find, all, named, press, type });
  }`;
  const settled = await wide(`${rowan.site.url}/#key=${rowan.site.key}`, steps(async ({ find, all, named, press, type }) => {
    const out = {}, row = () => all(".box > *").find((x) => x.textContent.startsWith("Subscriptions"));
    await press("Settings");
    out.off = (await find(row)).querySelector(".soft").textContent;
    await press("Set up");
    const [price, page] = (await find(() => row()?.matches("form") && row())).querySelectorAll("input");
    type(price, "0.10"); type(page, "https://billing.stripe.com/p/login/test_madeup");
    await press("Turn on");
    out.low = (await find(() => document.querySelector("[role=alert]"))).textContent;
    type(row().querySelector("input"), "5");
    await press("Turn on");
    out.on = (await find(() => !row().matches("form") && row().querySelector(".soft"))).textContent;
    await press("Home");
    await press("New post", ".head button"); await press("Post text only");
    const words = await find(() => document.querySelector(".maker textarea"));
    out.audience = all(".audience button").map((x) => x.textContent);
    (await find(() => document.querySelector(".pricing input[type=checkbox]"))).click();
    out.paywall = all(".pricing input[type=text]").length;
    await press("Subscribers", ".audience button");
    out.subscribers = all(".pricing input").length;
    type(document.querySelector(".maker textarea"), "For subscribers");
    await press("Share", ".maker .do");
    out.mark = (await find(() => all(".post").find((x) => x.textContent.includes("For subscribers")))).querySelector(".tiny").textContent.split(" · ").at(-1);
    return out;
  }));
  assert.deepEqual(settled, { off: "Off", low: "Set a price from £0.30 to £1,000", on: "£5 a month · 0 subscribers", audience: ["Connections and followers", "Public", "Subscribers"], paywall: 2, subscribers: 0, mark: "Subscribers" });
  await until(() => mirren.person(rowan.key)?.monthly, "Mirren sees the price", 270);
  const paying = narrow(`${mirren.site.url}/#key=${mirren.site.key}`, steps(async ({ find, all, named, press }) => {
    const out = {}, told = [];
    await press("Contacts");
    (await find(() => all("button.who").find((x) => x.ariaLabel?.startsWith("Rowan's posts")))).click();
    await press("Subscribe £5 a month");
    const sheet = () => all("dialog.tip").find((x) => x.open);
    out.offer = [sheet().querySelector("h2").textContent, sheet().querySelector("strong").textContent];
    window.open = () => ({ opener: window, location: { replace: (to) => told.push(to) }, close: () => told.push("closed") });
    await press("Subscribe", "dialog .btn");
    const link = await find(() => sheet().querySelector("a"));
    out.waiting = [sheet().querySelector("[role=status]").textContent, link.textContent, link.rel, told.length === 1 && link.href === told[0]];
    await find(() => sheet().querySelector("[role=status]").textContent === "Subscribed");
    await press("Done", "dialog .btn");
    await press("Subscribed");
    const cancel = await find(() => sheet()?.querySelector("a"));
    out.cancel = [cancel.textContent, cancel.href, cancel.rel, sheet().querySelector("[role=status]").textContent.startsWith("Renews ")];
    await press("Close", "dialog button");
    await find(() => all(".post").find((x) => x.textContent.includes("For subscribers")));
    return out;
  }));
  await until(() => [...fake.links.values()].some((link) => link.price), "Mirren presses Subscribe", 90);
  fake.subscribe([...fake.links.values()].find((link) => link.price));
  assert.deepEqual(await paying, { offer: ["Subscribe to Rowan", "£5 a month"], waiting: ["Waiting for payment", "Open Stripe", "noopener noreferrer", true], cancel: ["Cancel subscription", PAGE, "noopener noreferrer", true] });
});

test("someone still paying the old price when it changes gets what they paid for, once", { timeout: 300_000 }, async (t) => {
  const fake = await fakeStripe(t), mirren = await newKeys(), rowan = await (await crowd(t, PORT + 70, fake.url))("Rowan", { pay: PAY, people: { [mirren.pub]: known("Mirren") } }), net = await joinHolepunch(), line = await lineTo(net, mirren, rowan.key);
  t.after(async () => { await line.stop(); await net.stop(); });
  await until(() => line.open(), "Mirren is connected", 270);
  await rowan.do("pay-monthly", { on: true, amount: 500, page: PAGE });
  await rowan.post("For subscribers", null, { subscribers: true });
  const old = linkOf(fake, (await line.ask({ ask: "subscribe" })).url);
  await rowan.do("pay-monthly", { on: true, amount: 600, page: PAGE });
  const fresh = linkOf(fake, (await line.ask({ ask: "subscribe" })).url);
  assert.deepEqual([old.amount, old.active, fresh.amount, fresh.active], [500, false, 600, true]);
  fake.subscribe(old);
  await until(() => rowan.saved().subscriptions[0]?.open, "the payment at the old price is noticed", 60);
  assert.deepEqual((await line.ask({ ask: "posts" })).posts.map((post) => post.text), ["For subscribers"]);
  await until(() => !fresh.active, "the link at the new price is off", 30);
  assert.equal(rowan.saved().subscriptions[0].amount, 500);
  assert.deepEqual([(await line.ask({ ask: "subscribe" })).running, fake.links.size], [true, 2]);
});

test("blocking a follower whose subscription has just ended still starts a new feed", { timeout: 200_000 }, async (t) => {
  const [mirren, fergus] = [await newKeys(), await newKeys()], now = Date.now(), net = await joinHolepunch(), follower = (name) => ({ name, text: "", mayPhoto: true, messages: [], follower: true });
  t.after(() => net.stop());
  const taken = ({ pub }, more = {}) => ({ key: pub, id: `sub_${pub}`, amount: 500, currency: "gbp", page: PAGE, state: "active", paid: now, renews: now + 30 * DAY, ends: now + 33 * DAY, checked: now, tried: now, open: true, ...more });
  const rowan = await (await crowd(t, PORT + 80))("Rowan", { subscriptions: [taken(mirren), taken(fergus)], posts: [{ id: randomUUID(), at: now, text: "For subscribers", media: [], subscribers: true }], people: { [mirren.pub]: follower("Mirren"), [fergus.pub]: follower("Fergus") } });
  let visit = null;
  const knock = () => visitTo(net, mirren, rowan.key, rowan.site.flock.myVisits).then((line) => { visit = line; }, () => setTimeout(knock, 1000));
  knock();
  await until(() => visit, "Mirren's visit is let in", 90);
  const feed = () => rowan.saved().feeds.subscribers?.secret;
  const { feeds } = await visit.ask({ ask: "feed", peer: randomBytes(32).toString("hex"), helps: false, lacks: false, got: [] });
  visit.stop();
  assert.ok(feeds.some((one) => one.name === "subscribers"), "Mirren holds the key");
  await until(feed, "the feed is kept", 30);
  await rowan.stop();
  const before = feed();
  writeFileSync(join(rowan.folder, "data.json"), JSON.stringify({ ...rowan.saved(), subscriptions: [taken(mirren, { state: "over", ends: Date.now() - 1000 }), taken(fergus)] }));
  await rowan.start();
  assert.ok(rowan.saved().subscriptions.find((one) => one.key === mirren.pub).open, "it has ended, and nothing has noticed yet");
  await rowan.do("block", { key: mirren.pub });
  await until(() => feed() !== before, "a new one starts", 60);
});
