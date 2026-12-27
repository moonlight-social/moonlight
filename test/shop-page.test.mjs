import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { creatorWith, crowd, follows } from "./crowd.mjs";
import { fakeCloudflare, TOKEN } from "./fake-cloudflare.mjs";
import { CHECKOUT_KEY, fakeStripe, KEY } from "./fake-stripe.mjs";
import { call, openBrowser, until } from "./help.mjs";

const PORT = Number(process.env.PORT ?? 17400), HOST = "moonlight-rowan.pages.dev", QUICK = { shopMinute: 1000, shopSoon: 300 };
const HANDS = `
  const wait = (ms) => new Promise((done) => setTimeout(done, ms)), find = async (pick, what = String(pick)) => { for (let i = 0; i < 200; i++) { const found = pick(); if (found) return found; await wait(50); } throw new Error("never: " + what + " in " + document.body.innerText.slice(0, 600)); };
  const seen = (e) => e && e.offsetParent !== null, all = (css, at = document) => [...at.querySelectorAll(css)].filter(seen), top = () => document.querySelector("dialog[open]") ?? document;
  const named = (e) => (e.getAttribute("aria-label") ?? e.textContent).trim(), button = (words, at) => find(() => all("button, a", at ?? top()).find((b) => named(b) === words || named(b).replace(/\\d+$/, "") === words || named(b).startsWith(words + ",")), "button " + words), press = async (words, at) => { (await button(words, at)).click(); await wait(60); };
  const box = (label) => find(() => { const l = all("label", top()).find((one) => one.firstChild.textContent.trim() === label || one.textContent.trim() === label); return l ? l.control ?? l.querySelector("input, textarea, select") : all("select, input", top()).find((one) => one.getAttribute("aria-label") === label); }, "field " + label);
  const put = async (e, value) => { (e.tagName === "SELECT" ? Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value") : Object.getOwnPropertyDescriptor(e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")).set.call(e, value); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); await wait(40); };
  const fill = async (label, value) => put(await box(label), value), at = (name) => find(() => all('[data-at="' + name + '"], [data-keep="' + name + '"]', top())[0], name), gone = () => find(() => !document.querySelector("dialog[open]"), "the dialog closes"), says = (words) => find(() => document.body.innerText.includes(words), words), wide = () => document.documentElement.scrollWidth > innerWidth;
  window.open = () => null;
`;
const hands = (body) => `async () => { ${HANDS} ${body} }`;

const SELLER = hands(`
  await press("Profile"); await press("Shop"); await press("New product");
  await fill("Name", "Low tide print"); await fill("Description", "Low tide at dawn"); await press("Add sizes or colours");
  for (const [name, value] of [["label 0", "A4"], ["price 0", "25"], ["room 0", "4"], ["label 1", "A3"], ["price 1", "40"], ["room 1", "2"]]) await put(await at(name), value);
  await fill("Delivery time", "3 to 5 days"); await press("Save"); await gone(); await says("Low tide print");
  await press("Settings", document.querySelector(".seg"));
  for (const [label, value] of [["Trading name", "Rowan Prints"], ["Address", "1 Made Up Lane"], ["Email or phone", "hello@rowan.example"], ["Returns policy", "Within 14 days"]]) await fill(label, value);
  const part = (words) => find(() => all(".sec").find((one) => one.textContent.startsWith(words)), words);
  await press("Save", await part("Your details")); await wait(200);
  await press("Add a delivery price"); await put(await at("rate-name 0"), "UK"); await put(await at("rate-price 0"), "3.50"); await fill("Add a country", "GB");
  const chosen = (await part("Delivery prices")).innerText; await press("Save", await part("Delivery prices")); await wait(200);
  const listed = (await part("Delivery prices")).innerText;
  await put(await at("checkout"), "${CHECKOUT_KEY}"); await press("Save key"); await find(() => !all("[data-keep=checkout]").length, "the key is kept");
  await press("Open shop"); const warned = Boolean(document.querySelector("dialog[open]")); await press("Open shop"); await says("can't make a shop"); await fill("New Cloudflare token", "${TOKEN}"); const flat = wide(); await press("Open shop"); await gone();
  return { chosen: chosen.includes("United Kingdom"), listed: listed.includes("United Kingdom") && !listed.includes("[object"), warned, wide: flat || wide() };
`);
const BUYER = hands(`
  const tap = async (name, words) => { (await find(() => all(".goods").filter((one) => one.textContent.includes(name)).flatMap((one) => all("button", one)).find((one) => one.textContent.trim().startsWith(words)), name + " " + words)).click(); await wait(200); };
  await tap("Low tide print", "A3"); await tap("Low tide print", "Add to basket"); await tap("Harbour mug", "Add to basket"); await press("Basket"); await press("One more");
  const order = all(".line").map((one) => one.innerText.split("\\n")[0]);
  for (const [name, value] of [["name", "Mirren Vale"], ["line1", "4 Quay"], ["city", "Leith"], ["postcode", "EH6 6AA"]]) await put(await at(name), value);
  await press("Seller and returns"); await says("1 Made Up Lane"); const kept = (await at("name")).value, total = all(".sum")[0].innerText;
  (await find(() => all("button", top()).find((b) => b.textContent.startsWith("Pay")))).click();
  await says("Waiting for payment"); await says("Order placed"); await press("View order"); await find(() => all("h1").some((one) => one.textContent.startsWith("Order ")), "the order itself"); await says("Rowan Prints");
  return { order, kept, total: total.includes("£95.50"), wide: wide() };
`);
const SENDER = hands(`
  await press("Profile"); const badge = all("nav .badge").length > 0; await find(() => all(".main button").find((b) => b.textContent.startsWith("Shop"))).then((b) => b.click());
  const near = Boolean(document.querySelector("nav .near")); (await find(() => all(".seg button").find((b) => b.textContent.startsWith("Orders")))).click(); (await find(() => all(".good").find((one) => one.textContent.includes("Mirren")))).click();
  await says("EH6 6AA"); await fill("Tracking number or link", "RM123"); await press("Mark as sent"); await says("Sent"); const flat = wide();
  await press("Back"); await find(() => all(".seg").length > 0); await press("Back"); await find(() => all("h1").every((one) => one.textContent !== "Shop"));
  return { badge, near, wide: flat };
`);
const WEB = hands(`
  const asked = [], real = window.fetch; window.fetch = async (url, more) => { const r = await real(url, more); if (String(url).endsWith("/pay")) { asked.push(await r.clone().json()); return new Promise(() => {}); } return r; };
  const go = await find(() => { const b = document.querySelector("form.add button"); return b && !b.disabled && b; }), pick = document.querySelector("[name=option]");
  await put(pick, [...pick.options].find((one) => one.textContent.startsWith("A4")).value); const price = document.querySelector(".price").textContent; await put(document.querySelector("[name=count]"), "2"); go.click();
  const link = await find(() => document.querySelector("form.add [role=status] a")), badge = document.querySelector(".basket b").textContent;
  return { price, badge, link: link.getAttribute("href"), wide: wide() };
`);
const BASKET = hands(`
  const real = window.fetch, asked = []; window.fetch = async (url, more) => { const r = await real(url, more); if (String(url).endsWith("/pay")) { asked.push(r.status, (await r.clone().json()).url.startsWith("https://checkout.stripe.com/")); return new Promise(() => {}); } return r; };
  await put(await find(() => document.querySelector("[name=country]")), "GB"); const total = document.querySelector(".total").textContent, pay = await find(() => { const b = all("button").find((one) => one.textContent === "Pay"); return b && !b.disabled && b; });
  pay.click(); await find(() => asked.length === 2); return { total, asked, busy: all("button").some((one) => one.textContent === "Opening Stripe…"), wide: wide() };
`);
const KEPT = hands(`
  let kept; Storage.prototype.setItem = (name, value) => { kept = [name, JSON.parse(value).map((line) => [line.count, line.name, line.label, Boolean(line.picture)])]; throw new Error("stay"); };
  const pay = await find(() => { const b = all("button").find((one) => one.textContent === "Pay"); return b && !b.disabled && b; }); pay.click(); await find(() => kept); return kept;
`);
const STRANGER = hands(`
  await press("Search"); await put(await find(() => document.querySelector("[data-keep=topic]")), "@rowan"); document.querySelector("[data-keep=topic]").form.requestSubmit();
  const link = await find(() => all(".topic.username a.btn")[0], "the Shop link"); return { words: named(link), link: link.href, asks: all(".topic.username button").some((b) => named(b) === "Ask to connect"), wide: wide() };
`);
const PROFILE = hands(`await press("Profile"); (await find(() => all(".main button").find((b) => /^1\\s*Following/.test(b.textContent)), "the tally")).click(); (await find(() => all(".contact .who")[0], "the seller")).click(); const link = await find(() => all(".card a.btn")[0], "the Shop link"); return { words: named(link), link: link.href, wide: wide() };`);
const PAID = hands(`
  await find(() => document.querySelector(".done.lands .tick .ico")); const { ico } = await import("/shop/icons.js");
  const loaded = async (img) => { await img.decode(); return img.naturalWidth > 0; };
  return { kept: localStorage.getItem("basket"), face: await loaded(document.querySelector(".ring img")), basket: Boolean(document.querySelector(".basket .ico")), moon: Boolean(document.querySelector("footer svg")), wide: wide() };
`);
const FRONT = hands(`const cover = await find(() => document.querySelector(".cover")); await cover.decode(); return { cover: cover.naturalWidth > 0, wide: wide() };`);
const COLOUR = hands(`
  await press("Profile"); await press("Shop"); await press("Settings", document.querySelector(".main")); const choose = async (colour) => { const box = await find(() => document.querySelector("#shop-colour")); box.value = colour; box.dispatchEvent(new Event("change", { bubbles: true })); };
  await choose("#ffd400"); await press("Reset"); const back = await find(() => { const box = document.querySelector("#shop-colour"); return box?.value === "#d81f4a" && box.value; }); await choose("#1f6f54"); await button("Reset"); return { back, wide: wide() };
`);

test("a person sets up a shop, sells in the app and on the web, and sends an order, all from the pages", { timeout: 300_000 }, async (t) => {
  const stripe = await fakeStripe(t), cloud = await fakeCloudflare(t);
  cloud.stripeAt = stripe.url;
  const raw = await crowd(t, PORT, stripe.url, { cloudflare: cloud.url, pagesFrom: `${cloud.url}/site` }), make = (name, about, limits) => raw(name, about, { ...QUICK, ...limits });
  const { rowan, keys, creator } = await creatorWith(make, { followers: 1 }), mirren = await make("Mirren", { me: keys[0], ...follows(creator) }), page = (one) => `${one.site.url}/#key=${one.site.key}`, open = await openBrowser(t, 1100, 900), phone = await openBrowser(t, 390, 844);
  await rowan.do("pay-key", { key: KEY, currency: "gbp" });
  cloud.tokens.set("older-token-with-no-database", "edit");
  cloud.noD1.add("older-token-with-no-database");
  await rowan.do("username-reserve", { name: "rowan", token: "older-token-with-no-database" });
  await rowan.do("web-on", {});
  assert.deepEqual(await open(page(rowan), SELLER), { chosen: true, listed: true, warned: true, wide: false });
  const mine = () => rowan.site.view().shop.mine, photo = (await (await rowan.do("media", randomBytes(9000), "image/jpeg")).json()).id;
  await rowan.do("product-save", { name: "Harbour mug", text: "", delivery: "2 days", media: [photo], options: [{ amount: 1200, room: 5 }] });
  await until(() => mine().live, "the shop is open", 60);
  await until(() => mirren.person(rowan.key)?.shop?.products.length === 2, "the products reach a follower", 90);
  const buying = phone(page(mirren), BUYER);
  buying.catch(() => {});
  await until(() => stripe.newestBasket()?.status === "open", "a checkout is made", 60).catch(async (e) => { await buying; throw e; });
  await new Promise((done) => setTimeout(done, 1500));
  stripe.payBasket(stripe.newestBasket());
  assert.deepEqual(await buying, { order: ["Low tide print, A3", "Harbour mug"], kept: "Mirren Vale", total: true, wide: false });
  assert.deepEqual(await phone(page(rowan), SENDER), { badge: true, near: true, wide: false });
  const stranger = await make("Fergus", { page: { title: "", text: "Boatbuilder" }, topics: [] }), at = `https://${HOST}/shop/`;
  assert.deepEqual(await phone(page(stranger), STRANGER), { words: "Shop", link: at, asks: true, wide: false }, "a stranger reaches the shop without connecting");
  const orders = await (await call(mirren.site, "shop-orders", { side: "bought" })).json();
  await until(async () => (await (await call(mirren.site, "shop-orders", { side: "bought" })).json()).orders[0].track === "RM123", "the buyer sees the tracking number", 30);
  assert.equal(orders.orders.length, 1);

  const shop = cloud.origin(HOST), print = mine().products.find((one) => one.name === "Low tide print").id;
  assert.deepEqual(await phone(`${shop}/shop/${print}`, WEB), { price: "£25", badge: "2", link: "/shop/basket", wide: false });
  assert.deepEqual(await phone(`${shop}/shop/basket`, BASKET), { total: "£53.50", asked: [200, true], busy: true, wide: false });
  const look = readFileSync(join(import.meta.dirname, "..", "public", "favicon.png"));
  for (const kind of ["photo", "cover"]) assert.ok((await rowan.do(kind, look, "image/png")).ok);
  assert.deepEqual(await phone(page(rowan), COLOUR), { back: "#d81f4a", wide: false });
  await until(async () => (await (await fetch(`${shop}/shop/`)).text()).includes('class="cover"'), "the seller's own pictures reach the shop", 60);
  await until(async () => (await (await fetch(`${shop}/shop/`)).text()).includes("--red:#1f6f54"), "the shop wears the seller's colour", 60);
  assert.deepEqual(await phone(`${shop}/shop/`, FRONT), { cover: true, wide: false });
  assert.deepEqual(await phone(`${shop}/shop/basket`, KEPT), ["bought", [[2, "Low tide print", "A4", false]]]);
  assert.deepEqual(await phone(`${shop}/shop/paid`, PAID), { kept: null, face: true, basket: true, moon: true, wide: false });
  await until(() => mirren.person(rowan.key).webShop, "a follower learns the shop's address", 60);
  assert.deepEqual(await phone(page(mirren), PROFILE), { words: "Shop", link: at, wide: false });
  await rowan.do("shop-open", { on: false });
  await until(async () => { await stranger.do("topic-add", { word: "@rowan" }); await new Promise((done) => setTimeout(done, 1000)); const one = stranger.site.view().sought[0]; return one.state === "found" && !one.webShop; }, "a closed shop has no link", 60);
});
