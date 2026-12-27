import { randomBytes, randomUUID } from "node:crypto";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creatorWith, crowd, follows } from "./crowd.mjs";
import { fakeCloudflare, TOKEN } from "./fake-cloudflare.mjs";
import { CHECKOUT_KEY, fakeStripe, KEY } from "./fake-stripe.mjs";
import { openStore } from "../src/shop-store.js";
import { call, step, until } from "./help.mjs";
import { aiApp } from "./mcp-client.mjs";

const PORT = Number(process.env.PORT ?? 17200), DAY = 86_400_000, HOST = "moonlight-rowan.pages.dev", QUICK = { shopMinute: 1000, shopSoon: 300 };
const DETAILS = { name: "Rowan Prints", address: "1 Made Up Lane", contact: "hello@rowan.example", returns: "Send it back within 14 days" };
const RATES = [{ name: "UK", amount: 350, countries: ["GB"] }, { name: "Europe", amount: 900, countries: ["DE", "FR"] }];
const PRINT = { name: "Print", text: "Low tide at dawn", delivery: "3 days", options: [{ label: "A4", amount: 2500, room: 4 }, { label: "A3", amount: 4000, room: null }] }, MUG = { name: "Mug", text: "", delivery: "2 days", options: [{ amount: 1200, room: 5 }] };
const said = async (r) => [r.status, (await r.json()).error];
const files = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => join(one.parentPath, one.name));
const holds = (folder, words) => files(folder).some((path) => existsSync(path) && readFileSync(path).includes(words));

async function town(t, port, more = {}) {
  const stripe = await fakeStripe(t), cloud = await fakeCloudflare(t), downloads = mkdtempSync(join(tmpdir(), "moonlight-downloads-"));
  t.after(() => rmSync(downloads, { recursive: true, force: true }));
  cloud.stripeAt = stripe.url;
  const make = await crowd(t, port, stripe.url, { cloudflare: cloud.url, pagesFrom: `${cloud.url}/site`, pagesIn: downloads, ...more });
  return { stripe, cloud, downloads, make: (name, about, limits) => make(name, about, { ...QUICK, ...limits }) };
}
const shopOf = (one) => one.site.view().shop, mine = (one) => shopOf(one).mine, goods = (one, name) => mine(one).products.find((product) => product.name === name), rooms = (one, name) => goods(one, name).options.map((option) => option.room);
const get = async (one, action, body) => (await one.do(action, body)).json();
const orders = async (one, side = "sold", more = {}) => (await get(one, "shop-orders", { side, ...more })).orders;
async function setUp(rowan) {
  await rowan.do("pay-key", { key: KEY, currency: "gbp" });
  await rowan.do("shop-details", DETAILS);
  await rowan.do("shop-rates", { rates: RATES });
  await rowan.do("shop-key", { key: CHECKOUT_KEY });
  await rowan.do("web-on", { token: TOKEN, name: "moonlight-rowan" });
}
async function opened(rowan, products = [PRINT, MUG]) {
  await setUp(rowan);
  for (const product of products) await rowan.do("product-save", product);
  await rowan.do("shop-open", { on: true });
  await until(() => mine(rowan).live, "the shop is open", 60);
}
const web = (cloud) => ({
  page: async (path) => { const r = await fetch(cloud.origin(HOST) + path); return { status: r.status, text: await r.text() }; },
  stock: async () => (await fetch(`${cloud.origin(HOST)}/shop/api/stock`)).json(),
  pay: async (items, country = "GB", more = {}) => { const r = await fetch(`${cloud.origin(HOST)}/shop/api/pay`, { method: "POST", headers: { "content-type": "application/json", origin: cloud.origin(HOST), ...more }, body: JSON.stringify({ items, country }) }); return [r.status, await r.json()]; },
});
const later = (stripe, cloud, minutes) => {
  for (const { d1 } of cloud.databases.values()) d1.db.exec(`update hold set at = at - ${minutes * 60_000}`);
  for (const basket of stripe.baskets.values()) basket.expires_at -= minutes * 60;
};
const where = (street) => ({ name: "Mirren Vale", line1: street, city: "Leith", postcode: "EH6 6AA", country: "GB" });

describe("the shop", { concurrency: 4 }, () => {
  test("a follower buys a basket from the feed, and only the seller gets the address", { timeout: 300_000 }, async (t) => {
    const { stripe, cloud, make } = await town(t, PORT), { rowan, keys, creator } = await creatorWith(make, { followers: 2 }, QUICK), mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), at = rowan.key, street = `Street ${randomUUID()}`;
    assert.deepEqual(await said(await call(rowan.site, "shop-open", { on: true })), [400, "Add your Stripe key first"]);
    await setUp(rowan);
    stripe.refuses = ["prices"];
    assert.deepEqual(await said(await call(rowan.site, "shop-open", { on: true })), [400, "Your Stripe key needs Prices set to write"]);
    stripe.refuses = [];
    assert.deepEqual(await said(await call(rowan.site, "shop-details", { ...DETAILS, returns: " " })), [400, "Add your returns policy"]);
    assert.deepEqual(await said(await call(rowan.site, "shop-rates", { rates: [...RATES, { name: "Again", amount: 1, countries: ["FR"] }] })), [400, "France is in two delivery prices"]);
    assert.deepEqual(await said(await call(rowan.site, "shop-key", { key: KEY })), [400, "Use a second key, for the checkout alone"]);
    const shot = randomBytes(60_000), photo = (await (await rowan.do("media", shot, "image/jpeg")).json()).id;
    await rowan.do("product-save", { ...PRINT, media: [photo] });
    await rowan.do("product-save", MUG);
    await rowan.do("product-save", { ...MUG, name: "Members' mug", who: "subscribers" });
    await rowan.do("shop-open", { on: true });
    assert.deepEqual([...stripe.products.values()].filter((one) => one.name.startsWith("Print")).map((one) => [one.name, stripe.prices.get(one.default_price).unit_amount]), [["Print, A4", 2500], ["Print, A3", 4000]]);
    const seen = (name) => mirren.person(at)?.shop?.products.find((product) => product.name === name);
    await until(() => seen("Print")?.media[0]?.have && seen("Mug"), "the products reach a follower", 90);
    assert.ok((await mirren.file(at, photo)).equals(shot));
    assert.equal(seen("Members' mug"), undefined, "a product for subscribers doesn't reach a follower");
    assert.ok(!JSON.stringify(mirren.person(at).shop).includes("room"), "nor does the number in stock");

    stripe.reprice([...stripe.products.values()].find((one) => one.name === "Print, A4"), 2600);
    await rowan.do("shop-look");
    await until(() => seen("Print").options[0].amount === 2600, "a price changed in Stripe reaches the follower", 60);
    const [a4] = seen("Print").options, [mug] = seen("Mug").options;
    await Promise.all([[a4, 1], [mug, 1], [a4, 2]].map(([one, count]) => mirren.do("basket-line", { key: at, id: one.id, count })));
    assert.deepEqual(mirren.site.view().shop.baskets[at], [{ id: a4.id, count: 2 }, { id: mug.id, count: 1 }], "two added at once are both kept");
    assert.deepEqual(await said(await call(mirren.site, "shop-buy", { key: at, address: { ...where(street), country: "US" } })), [400, "They don't deliver to United States"]);
    const { url } = await get(mirren, "shop-buy", { key: at, address: where(street) }), basket = stripe.newestBasket();
    assert.equal(url, basket.url);
    assert.deepEqual([basket.amount_total, basket.delivery], [2 * 2600 + 1200 + 350, "UK"]);
    assert.deepEqual([rooms(rowan, "Print"), rooms(rowan, "Mug")], [[4, null], [5]]);
    await until(() => rooms(rowan, "Print")[0] === 2 && rooms(rowan, "Mug")[0] === 4, "the basket is held", 30);
    assert.equal((await orders(rowan)).length, 0, "nothing is sold yet");
    stripe.payBasket(basket);
    await until(() => mine(rowan).sold === 1 && shopOf(mirren).bought === 1, "both see the order", 60);
    const [order] = await orders(rowan), read = await get(rowan, "shop-order", { id: order.id });
    assert.deepEqual([order.with, order.state, order.total, order.items.map((line) => [line.name, line.count])], ["Mirren", "paid", 6750, [["Print, A4", 2], ["Mug", 1]]]);
    assert.deepEqual(read.address, { ...where(street), line2: "", region: "" });
    assert.ok(!JSON.stringify(await orders(rowan)).includes(street), "the list holds no address");
    assert.deepEqual([shopOf(mirren).baskets, shopOf(mirren).paying], [{}, {}]);
    assert.deepEqual([JSON.stringify(stripe.calls).includes(street), cloud.everything().includes(street)], [false, false], "neither Stripe nor Cloudflare got the address");

    await rowan.do("order-sent", { id: order.id, track: "RM 123" });
    await mirren.do("order-say", { id: order.id, text: "It's lovely" });
    const news = async (one) => (await get(one, "shop-order", { id: order.id })).messages.map((m) => [m.mine, m.kind, m.text]);
    for (const end = Date.now() + 60_000; Date.now() < end && ((await news(rowan)).length < 3 || (await news(mirren)).length < 3); ) await new Promise((r) => setTimeout(r, 300));
    assert.deepEqual((await news(mirren)).sort(), [[false, "paid", ""], [false, "sent", "RM 123"], [true, "text", "It's lovely"]]);
    assert.deepEqual((await news(rowan)).sort(), [[false, "text", "It's lovely"], [true, "paid", ""], [true, "sent", "RM 123"]]);
    assert.deepEqual([(await orders(mirren, "bought"))[0].state, (await orders(mirren, "bought"))[0].track], ["sent", "RM 123"]);
    stripe.refund(basket);
    await rowan.stop(); await rowan.start();
    for (const [one, side] of [[rowan, "sold"], [mirren, "bought"]]) {
      let state = "";
      for (const end = Date.now() + 60_000; Date.now() < end && state !== "refunded"; await new Promise((r) => setTimeout(r, 300))) [{ state }] = await orders(one, side);
      assert.equal(state, "refunded", `a refund made in Stripe shows on the ${side} side`);
    }
  });

  test("the web shop sells with the seller's computer off, and stock is never sold twice", { timeout: 300_000 }, async (t) => {
    const { stripe, cloud, make } = await town(t, PORT + 10), { rowan, keys, creator } = await creatorWith(make, { followers: 1 }, QUICK), mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), at = rowan.key, shop = web(cloud);
    const old = stripe.good({ name: "Postcards", text: "Set of six", amount: 600 });
    stripe.good({ name: "In euros", amount: 600, currency: "eur" });
    await opened(rowan);
    const { offers } = await get(rowan, "shop-look");
    assert.deepEqual(offers.map((one) => [one.name, one.amount]), [["Postcards", 600]]);
    await rowan.do("shop-import", { ids: [offers[0].id] });
    assert.deepEqual([goods(rowan, "Postcards").text, goods(rowan, "Postcards").on, goods(rowan, "Postcards").options[0].amount], ["Set of six", false, 600]);
    assert.deepEqual(await said(await call(rowan.site, "product-on", { id: goods(rowan, "Postcards").id, on: true })), [400, "Say how long delivery takes"]);
    assert.ok(old.active);
    const [a4, a3] = goods(rowan, "Print").options, [mug] = goods(rowan, "Mug").options;
    for (const [path, words] of [["/", "/shop/"], [`/shop/${goods(rowan, "Print").id}`, "Low tide at dawn"], ["/shop/basket", "Basket"], ["/shop/paid", "Thank you"]]) { const { status, text } = await shop.page(path); assert.ok(status === 200 && text.includes(words), path); }
    assert.ok((await shop.page("/shop/")).text.includes(DETAILS.returns), "the seller's details are on the page");
    const painted = async (colour) => { const { text } = await shop.page("/shop/"), stroke = await shop.page("/shop/stroke.svg"); return [text.includes(`--red:${colour}`), stroke.text.includes(colour)].every(Boolean); };
    assert.deepEqual(await said(await call(rowan.site, "shop-colour", { colour: "red;}" })), [400, "Choose a colour"]);
    cloud.clearing = 3000;
    await rowan.do("shop-colour", { colour: "#1f6f54" });
    await until(() => painted("#1f6f54"), "the shop wears the seller's colour", 30);
    await rowan.do("shop-colour", { colour: null });
    await until(() => painted("#d81f4a"), "the shop is red again", 30);
    cloud.clearing = 0;
    assert.deepEqual((await shop.stock()).items, { [a4.id]: { amount: 2500, left: 4 }, [a3.id]: { amount: 4000, left: 10 }, [mug.id]: { amount: 1200, left: 5 } });

    await rowan.stop();
    assert.deepEqual(await shop.pay([{ id: a4.id, count: 1 }], "US"), [409, { error: "country" }]);
    const [status, { url }] = await shop.pay([{ id: a4.id, count: 2, amount: 1 }, { id: mug.id, count: 1, amount: 1 }]), basket = stripe.newestBasket();
    assert.deepEqual([status, url, basket.amount_total, basket.delivery, basket.countries], [200, basket.url, 2 * 2500 + 1200 + 350, "UK", ["GB"]], "the price is the shop's, whatever the page says");
    assert.throws(() => stripe.payBasket(basket, { country: "FR" }));
    stripe.payBasket(basket, { name: "Ada Moss", email: "ada@example.com", line1: "9 Web Street", line2: null, city: "Hull", state: null, postal_code: "HU1", country: "GB" });
    await rowan.start();
    await until(() => mine(rowan).sold === 1, "the order is there when the computer is on again", 60);
    await new Promise((r) => setTimeout(r, 3000));
    const [order, ...others] = await orders(rowan), { address } = await get(rowan, "shop-order", { id: order.id });
    assert.deepEqual([others.length, order.via, order.with, order.items.length, address], [0, "web", "Ada Moss", 2, { name: "Ada Moss", line1: "9 Web Street", line2: "", city: "Hull", region: "", postcode: "HU1", country: "GB", email: "ada@example.com" }]);
    await until(() => rooms(rowan, "Print")[0] === 2 && rooms(rowan, "Mug")[0] === 4, "stock fell by three", 30);

    await rowan.do("product-stock", { items: [{ id: a4.id, room: 1 }] });
    await until(() => mirren.person(at)?.shop, "the follower has the shop", 90);
    await mirren.do("basket-set", { key: at, items: [{ id: a4.id, count: 1 }] });
    await until(() => mirren.site.view().people[0].online, "they can reach each other", 60);
    const [here, there] = await Promise.all([call(mirren.site, "shop-buy", { key: at, address: where("4 Quay") }).then(async (r) => [r.status, await r.json()]), shop.pay([{ id: a4.id, count: 1 }])]);
    step(JSON.stringify([here, there]));
    assert.deepEqual([here[0], there[0]].sort(), [200, 409], "one of them gets the last print");
    assert.ok([here[1].error, there[1].error].some((why) => why === "Sold out" || why === "out"));
    assert.equal((await shop.stock()).items[a4.id].left, 0);
    const held = stripe.newestBasket();
    await until(() => rooms(rowan, "Print")[0] === 0, "the seller sees it held", 30);
    later(stripe, cloud, 30);
    await until(() => rooms(rowan, "Print")[0] === 1, "an unpaid print is for sale again after 30 minutes", 30);
    assert.equal(held.status, "expired");
    assert.throws(() => stripe.payBasket(held));

    const from = (address, n = 1) => Promise.all(Array.from({ length: n }, () => shop.pay([{ id: a3.id, count: 1 }], "GB", { "cf-connecting-ip": address })));
    const tried = await from("203.0.113.9", 9);
    assert.deepEqual(tried.map(([status]) => status).sort(), [200, 200, 200, 200, 200, 429, 429, 429, 429], "one buyer can't hold everything, even all at once");
    assert.deepEqual(tried.find(([status]) => status === 429)[1], { error: "many" });
    assert.equal((await from("203.0.113.10"))[0][0], 200);
    for (const address of ["2001:db8::1", "2001:db8:0:0:9::1", "2001:0DB8:0000:0000:ffff::2", "2001:db8:0:0:1:2:3:4", "2001:db8::a:b"]) assert.equal((await from(address))[0][0], 200, address);
    assert.equal((await from("2001:db8::ffff:1:2"))[0][0], 429, "one network is one buyer, however its address is written");
    assert.equal((await from("2001:db8:0:1::1"))[0][0], 200);
    await rowan.do("shop-web", { on: false });
    assert.deepEqual([(await shop.pay([{ id: a3.id, count: 1 }]))[1], (await shop.stock()).open], [{ error: "closed" }, false], "the seller can pause the web shop");
  });

  test("addresses go when they should, and a backup brings the rest back", { timeout: 300_000 }, async (t) => {
    const { stripe, cloud, downloads, make } = await town(t, PORT + 20), rowan = await make("Rowan"), shop = web(cloud), shot = randomBytes(40_000), photo = (await (await rowan.do("media", shot, "image/jpeg")).json()).id, street = `Street ${randomUUID()}`;
    await opened(rowan, [{ ...PRINT, media: [photo] }, MUG]);
    const [mug] = goods(rowan, "Mug").options, buy = async (name, line1) => { await shop.pay([{ id: mug.id, count: 1 }]); stripe.payBasket(stripe.newestBasket(), { name, email: "a@example.com", line1, city: "Hull", postal_code: "HU1", country: "GB" }); const sold = mine(rowan).sold; await until(() => mine(rowan).sold > sold, `${name}'s order`, 30); };
    await buy("=HYPERLINK(1)", street);
    await buy("Bea Holt", "2 Kept Road");
    const sold = await orders(rowan), bea = sold.find((one) => one.with === "Bea Holt"), first = sold.find((one) => one !== bea);
    assert.deepEqual((await orders(rowan, "sold", { query: "kept road" })).map((one) => one.id), [bea.id]);
    const { saved } = await get(rowan, "shop-csv"), csv = readFileSync(saved, "utf8");
    step(csv);
    assert.ok(csv.includes(`"'=HYPERLINK(1)"`) && !csv.includes(`"=HYPERLINK`), "no cell starts a formula");
    const pages = Array.from({ length: 120 }, (_, n) => ({ id: randomUUID(), at: 1000 + Math.floor(n / 40) })), extra = openStore(rowan.folder);
    for (const one of pages) extra.saveOrder({ ...one, side: "bought", who: "", state: "paid", items: [], total: 1, currency: "gbp" });
    const seen = new Set();
    for (let before = null, more = true; more;) { const found = await get(rowan, "shop-orders", { side: "bought", before }); found.orders.forEach((one) => seen.add(one.id)); before = found.orders.at(-1); ({ more } = found); }
    assert.equal(seen.size, 120, "every order is on one page or another, with many at the same moment");
    for (const one of pages) extra.dropOrder(one.id);
    extra.close();
    await rowan.do("order-sent", { id: first.id });
    assert.ok(holds(rowan.folder, street));
    await rowan.do("shop-keep", { days: 1 });
    await rowan.stop();
    const db = new DatabaseSync(join(rowan.folder, "shop.db"));
    db.exec("pragma secure_delete = on"); db.prepare("update orders set sent = ? where id = ?").run(Date.now() - 2 * DAY, first.id); db.close();
    await rowan.start();
    await until(() => !holds(rowan.folder, street), "the address is gone from every file", 30);
    assert.deepEqual([(await get(rowan, "shop-order", { id: first.id })).address, (await get(rowan, "shop-order", { id: bea.id })).address.line1], [null, "2 Kept Road"], "the order stays, and an unsent one keeps its address");

    assert.deepEqual(await said(await call(rowan.site, "shop-backup", { passphrase: "short" })), [400, "Use at least 12 characters"]);
    const made = (await get(rowan, "shop-backup", { passphrase: "a made up passphrase" })).saved, sealed = readFileSync(made);
    assert.ok(!sealed.includes("Kept Road") && !sealed.includes("Mug"));
    const before = await orders(rowan), kept = mine(rowan).products;
    await rowan.stop();
    const fresh = await make("Rowan"), file = async () => (await (await fresh.do("media", sealed, "application/octet-stream")).json()).id;
    assert.deepEqual(await said(await call(fresh.site, "shop-restore", { file: await file(), passphrase: "another passphrase" })), [400, "Wrong passphrase, or the file is damaged"]);
    await fresh.do("shop-restore", { file: await file(), passphrase: "a made up passphrase" });
    assert.deepEqual([await orders(fresh), mine(fresh).products, mine(fresh).details], [before, kept, DETAILS]);
    assert.ok(Buffer.from(await (await fresh.do("media-get", { id: photo })).arrayBuffer()).equals(shot));
    await fresh.do("shop-restore", { file: await file(), passphrase: "a made up passphrase" });
    assert.equal((await orders(fresh)).length, 2, "twice is the same as once");

    const bare = await make("Rowan");
    await bare.do("pay-key", { key: KEY, currency: "gbp" });
    const { offers } = await get(bare, "shop-look");
    assert.deepEqual(offers.map((one) => one.options).sort(), [1, 2], "without a backup, the products are still in Stripe");
    await bare.do("shop-import", { ids: offers.map((one) => one.id) });
    await until(() => mine(bare).sold === 2, "and so are the web orders", 30);
    assert.equal(goods(bare, "Print").options.length, 2);
  });

  test("uninstalling names an unsent order, and leaves nothing at Cloudflare", { timeout: 300_000 }, async (t) => {
    const { stripe, cloud, make } = await town(t, PORT + 30), rowan = await make("Rowan"), shop = web(cloud);
    await opened(rowan);
    const [a4] = goods(rowan, "Print").options;
    assert.deepEqual(await said(await call(rowan.site, "web-off", {})), [409, "Close your shop first"]);
    assert.deepEqual(await said(await call(rowan.site, "pay-remove", {})), [409, "Close your shop first"]);
    await shop.pay([{ id: a4.id, count: 1 }]);
    const open = stripe.newestBasket();
    await rowan.do("shop-open", { on: false });
    assert.deepEqual([open.status, mine(rowan).on, rooms(rowan, "Print")[0]], ["expired", false, 4]);
    await until(() => cloud.get("moonlight-rowan", "/shop/").status === 404, "the web shop is down", 90);
    assert.equal(cloud.projects.get("moonlight-rowan").deployments[0].worker, null);
    await rowan.do("product-stock", { items: [{ id: a4.id, room: 9 }] });
    await rowan.do("shop-open", { on: true });
    await until(() => mine(rowan).live, "it opens again", 90);
    assert.equal((await shop.stock()).items[a4.id].left, 9, "with the stock set while it was closed");

    await shop.pay([{ id: a4.id, count: 1 }]);
    stripe.payBasket(stripe.newestBasket(), { name: "Ada Moss", email: "ada@example.com", line1: "9 Web Street", city: "Hull", postal_code: "HU1", country: "GB" });
    await until(() => mine(rowan).sold === 1, "a sale", 30);
    await shop.pay([{ id: a4.id, count: 1 }]);
    const unpaid = stripe.newestBasket(), [order] = await orders(rowan), first = await call(rowan.site, "moonlight-delete", { name: "Rowan" }), { left } = await first.json();
    assert.deepEqual([first.status, left], [409, [{ text: `Send order ${order.number} to Ada Moss`, url: null }]]);
    assert.ok(cloud.databases.size === 1 && existsSync(join(rowan.folder, "shop.db")));
    const gone = await call(rowan.site, "moonlight-delete", { name: "Rowan", done: [left[0].text] });
    assert.equal(gone.status, 200, await gone.text());
    assert.deepEqual([unpaid.status, cloud.databases.size, cloud.projects.size, existsSync(rowan.folder)], ["expired", 0, 0, false]);
  });
  test("a username that holds an open shop can't be given up", { timeout: 120_000 }, async (t) => {
    const { cloud, make } = await town(t, PORT + 40), rowan = await make("Rowan"), held = (name) => web({ origin: () => cloud.origin(`moonlight-${name}.pages.dev`) });
    await rowan.do("pay-key", { key: KEY, currency: "gbp" });
    await rowan.do("shop-details", DETAILS);
    await rowan.do("shop-rates", { rates: RATES });
    await rowan.do("shop-key", { key: CHECKOUT_KEY });
    await rowan.do("username-reserve", { name: "rowan", token: TOKEN, page: true });
    await rowan.do("product-save", MUG);
    await rowan.do("shop-open", { on: true });
    await until(() => mine(rowan).live, "the shop is open", 60);
    await rowan.do("username-reserve", { name: "rowan-prints" });
    await until(() => mine(rowan).live && mine(rowan).address === "https://moonlight-rowan-prints.pages.dev/shop/", "the shop is at the new name", 90);
    assert.deepEqual(await said(await call(rowan.site, "username-give-up", { name: "rowan-prints" })), [400, "Close your shop first"]);
    await rowan.do("username-give-up", { name: "rowan" });
    assert.equal(Object.keys((await held("rowan-prints").stock()).items).length, 1);
    assert.equal((await held("rowan-prints").pay([{ id: goods(rowan, "Mug").options[0].id, count: 1 }]))[0], 200);
  });

  test("an AI app reads the shop and asks to change it, and each change waits for approval", { timeout: 180_000 }, async (t) => {
    const { stripe, cloud, downloads, make } = await town(t, PORT + 50), rowan = await make("Rowan"), shop = web(cloud), ai = await aiApp(t, rowan.folder), card = () => rowan.site.view().ai.requests.find((one) => one.state === "waiting").card;
    await rowan.do("ai-switch", { on: true });
    await rowan.do("ai-free", { on: true });
    assert.deepEqual(await ai.use("read_shop"), { open: false, products: [] });
    assert.match(await ai.refused("change_shop", { do: "add_product", name: "Print" }), /needs the person's Stripe key/);
    await opened(rowan);
    const shown = await ai.use("read_shop"), print = shown.products.find((one) => one.name === "Print"), [a4, a3] = print.options;
    assert.deepEqual([shown.open, shown.currency, print.on_sale, a4, a3.made_to_order], [true, "GBP", true, { id: a4.id, label: "A4", price: "£25.00", stock: 4 }, true]);

    const stock = await ai.use("change_shop", { do: "change_product", product: print.id, options: [{ id: a4.id, stock: 9 }] });
    assert.deepEqual([stock.state, rooms(rowan, "Print")[0], card()], ["waiting", 4, { title: "Change stock", rows: [["Product", "Print"], ["A4", "£25.00, 9 in stock", "£25.00, 4 in stock"]] }], "nothing changes until approved");
    await rowan.do("ai-approve", { id: stock.id });
    assert.deepEqual([rooms(rowan, "Print")[0], (await shop.stock()).items[a4.id].left], [9, 9]);

    const made = await ai.use("change_shop", { do: "add_product", name: "Tote", delivery_time: "2 days", options: [{ label: "Small", price: 12.5, stock: 3 }, { label: "Large", price: 15, made_to_order: true }] });
    assert.equal(goods(rowan, "Tote"), undefined);
    await rowan.do("ai-approve", { id: made.id });
    const tote = goods(rowan, "Tote");
    assert.deepEqual([tote.on, tote.options.map(({ label, amount, room }) => [label, amount, room])], [true, [["Small", 1250, 3], ["Large", 1500, null]]]);
    assert.ok([...stripe.products.values()].some((one) => one.name === "Tote, Small"));

    const dearer = await ai.use("change_shop", { do: "change_product", product: tote.id, description: "Heavy cotton", options: [{ id: tote.options[0].id, price: 13 }] });
    await rowan.do("ai-approve", { id: dearer.id });
    assert.deepEqual([goods(rowan, "Tote").text, goods(rowan, "Tote").options.map(({ amount, room }) => [amount, room])], ["Heavy cotton", [[1300, 3], [1500, null]]]);
    const large = [...stripe.products.values()].find((one) => one.name === "Tote, Large");
    large.active = false;
    await rowan.do("shop-look", {});
    await until(() => goods(rowan, "Tote").options[1].gone, "Stripe archived one", 60);
    assert.match(await ai.refused("change_shop", { do: "change_product", product: tote.id, options: [{ id: tote.options[1].id, stock: 1 }] }), /No such option/);
    const longer = await ai.use("change_shop", { do: "change_product", product: tote.id, delivery_time: "4 days" });
    assert.deepEqual(card().rows.at(-1), ["Removed", "Large"]);
    await rowan.do("ai-approve", { id: longer.id });
    assert.deepEqual([goods(rowan, "Tote").options.map((one) => one.label), [...stripe.products.values()].filter((one) => one.name === "Tote, Large" && one.active !== false).length], [[""], 0], "a change never puts an archived one back on sale");
    const off = await ai.use("change_shop", { do: "take_off_sale", product: tote.id });
    await rowan.do("ai-approve", { id: off.id });
    assert.equal(goods(rowan, "Tote").on, false);
    const shot = randomBytes(20_000), path = join(downloads, "tote.jpg");
    shot.writeUIntBE(0xffd8ff, 0, 3);
    writeFileSync(path, shot);
    const framed = await ai.use("change_shop", { do: "change_product", product: tote.id, file: path }), { id: photo } = await (await rowan.do("media", shot, "image/jpeg")).json();
    assert.deepEqual(goods(rowan, "Tote").media, []);
    await rowan.do("ai-approve", { id: framed.id, media: photo });
    assert.deepEqual([goods(rowan, "Tote").media.map((m) => m.id), goods(rowan, "Tote").on], [[photo], false]);
    for (const [args, why] of [[{ do: "change_product", product: tote.id }, /changes nothing/], [{ do: "change_product", product: tote.id, options: [{ label: "Medium", price: 14 }] }, /its stock/], [{ do: "change_product", product: randomUUID() }, /No such product/], [{ do: "add_product", name: "Hat", delivery_time: "2 days" }, /price and stock/], [{ do: "add_product", name: "Hat", delivery_time: "2 days", options: ["12"] }, /Give the tool an object/], [{ do: "change_product", product: tote.id, options: [{ colour: "red" }] }, /no `colour`/], [{ do: "mark_sent", order: randomUUID() }, /No such order/], [{ do: "take_off_sale", product: tote.id }, /isn't on sale/]]) assert.match(await ai.refused("change_shop", args), why);

    await shop.pay([{ id: a4.id, count: 2 }]);
    stripe.payBasket(stripe.newestBasket(), { name: "Ada Moss", email: "ada@example.com", line1: "9 Web Street", city: "Hull", postal_code: "HU1", country: "GB" });
    await until(() => mine(rowan).sold === 1, "a sale", 30);
    const list = await ai.use("read_shop", { show: "sold", state: "paid" }), [order] = list.orders;
    assert.deepEqual([order.buyer, order.items, order.total, order.state], ["Ada Moss", [{ product: "Print, A4", count: 2 }], "£53.50", "paid"]);
    assert.equal((await ai.use("catch_up")).orders_to_send.length, 1);
    assert.doesNotMatch(JSON.stringify(list), /Web Street|HU1|example/, "a list holds no address");
    assert.match((await ai.use("read_shop", { order: order.id })).send_to.their_words, /9 Web Street\nHull\nHU1/);
    assert.equal((await orders(rowan))[0].unread, true, "reading here marks nothing read");
    const sent = await ai.use("change_shop", { do: "mark_sent", order: order.id, tracking: "RM123" }), again = await ai.use("change_shop", { do: "mark_sent", order: order.id });
    assert.equal((await orders(rowan))[0].state, "paid");
    await rowan.do("ai-approve", { id: sent.id });
    assert.deepEqual((await orders(rowan)).map(({ state, track }) => [state, track]), [["sent", "RM123"]]);
    assert.equal((await ai.use("approvals", { id: again.id })).state, "changed", "a second request about it stops");
  });
});
