import { randomBytes, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { COUNTRIES, countryName } from "../public/countries.js";
import { saveCsv, readBackup, writeBackup } from "./shop-files.js";
import { isColour, RED } from "./shop-colour.js";
import { drawShop } from "./shop-page.js";
import { openStore } from "./shop-store.js";
import { CURRENCIES, isBasketPage, PRICE_MAX, StripeTrouble, tidyPrice } from "./stripe.js";

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE, SOON = 5000, HELD = 31 * MINUTE, GIVEN_UP = 40 * MINUTE, SYNC = 10 * MINUTE, WALK = 5, TENDS = 10, REFUNDS = 20, REFUNDS_FOR = 180 * DAY, LEAST_KEPT = 1, MOST_KEPT = 3650, BACKUP_OLD = 7 * DAY, SHOP_BYTES = 500_000;
const PRODUCTS = 100, OPTIONS = 20, RATES = 5, BASKET = 20, EACH = 10, SAID_MOST = 500, ROOM_MOST = 100_000, WHO = ["anyone", "followers", "subscribers"];
const NAME = 80, TEXT = 1000, LABEL = 40, DELIVERY = 60, TRACK = 200, MESSAGE = 2000;
const ADDRESS = { name: 80, line1: 120, line2: 120, city: 80, region: 80, postcode: 20 };
const DETAILS = [["name", 80, "trading name"], ["address", 300, "address"], ["contact", 120, "contact details"], ["returns", 1000, "returns policy"]];
const CLOSED = { ok: false, why: "closed" }, STATES = ["paid", "sent", "cancelled", "refunded"];
const WHY = { basket: "Check your basket", closed: "This shop is closed", country: "They don't deliver there", stripe: "Stripe didn't answer. Try again.", away: "Their shop didn't answer. Try again.", gone: "No longer for sale", out: "Sold out" };
export const orderNumber = (id) => id.replace(/-/g, "").slice(0, 6).toUpperCase();
const full = (product, option) => (product.options.length > 1 ? `${product.name}, ${option.label}` : product.name);
const isOut = (option) => option.gone === true || option.room === 0;

export function startShop({ folder, data, stripe, mediaDir, uploaded, save, show, tellNews, askThem, isHere, mayRead, subscribes, nameOf, pageOn, refuse, pagesFrom, downloads, tools: { flat, clip, isId, tidyMedia, mediaEach, webMost }, limits = {} }) {
  const { shopMinute = MINUTE, shopSoon = SOON } = limits;
  const store = openStore(folder), addresses = new Map(), queues = new Map(), offers = { list: [], at: 0 };
  let products = store.products(), stopped = false, soon = null, minute = null, trouble = "", moves = 0, synced = 0, forgot = 0, working = Promise.resolve(), busy = false, cloud = null, needs = [];
  if (data.shop) data.shop = { keep: 90, rates: [], details: {}, web: true, ...data.shop };
  const set = () => (data.shop ??= { keep: 90, rates: [], details: {}, web: true });
  const isOn = () => data.shop?.on === true && Boolean(data.pay) && data.pay.currency === data.shop.currency;
  const moved = () => { moves++; show(); };
  const inTurn = (work) => (working = working.catch(() => {}).then(work));
  const findOption = (id) => { for (const product of products) { const option = product.options.find((one) => one.id === id); if (option) return { product, option }; } return null; };
  const keepProduct = (product) => { store.saveProduct(product); products = store.products(); };
  const said = (e) => (e instanceof StripeTrouble ? refuse(400, e.message) : (() => { throw e; })());

  const listed = () => products.filter((product) => product.on === true && product.options.some((option) => !option.gone));
  const carried = (product) => ({
    id: product.id, at: product.posted ?? product.at, name: product.name, text: product.text, delivery: product.delivery, media: product.media, who: product.who,
    options: product.options.filter((option) => !option.gone).map((option) => ({ id: option.id, label: option.label, amount: option.amount, ...(isOut(option) && { out: true }) })),
  });
  function shopFor(who) {
    if (!isOn()) return null;
    let room = SHOP_BYTES;
    const { details, rates, currency } = data.shop, goods = listed().filter((product) => who(product.who)).map(carried).filter((one) => (room -= Buffer.byteLength(JSON.stringify(one))) >= 0);
    return { currency, details, rates: rates.map(({ name, amount, countries }) => ({ name, amount, countries })), products: goods };
  }

  const home = () => (pagesFrom ? `${pagesFrom}/${new URL(data.shop.address).host}` : data.shop.address);
  async function checkout(action, ask = {}) {
    if (!data.shop?.owner || !data.shop.live) throw Object.assign(new Error("away"), { why: "away" });
    let reply, answer;
    try {
      reply = await fetch(`${home()}/shop/api/owner`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { "content-type": "application/json", authorization: `Bearer ${data.shop.owner}` }, body: JSON.stringify({ do: action, ...ask }) });
      answer = await reply.json();
    } catch { throw Object.assign(new Error("away"), { why: reply?.status === 404 ? "none" : "away" }); }
    if (reply.ok) return answer;
    throw Object.assign(new Error(answer.error), { why: answer.error, items: answer.items });
  }
  function counted(rooms) {
    if (!rooms) return;
    let news = false, any = false;
    for (const product of products) {
      const was = JSON.stringify(product.options);
      let turned = false;
      for (const option of product.options) {
        if (!Object.hasOwn(rooms, option.id) || option.room === rooms[option.id]) continue;
        turned ||= isOut(option) !== (rooms[option.id] === 0);
        option.room = rooms[option.id];
      }
      if (JSON.stringify(product.options) === was) continue;
      store.saveProduct(product);
      any = true; news ||= turned;
    }
    if (news) tellNews();
    if (any) show();
  }
  const catalogue = () => ({
    shop: { currency: data.shop.currency, web: isOn() && data.shop.web !== false }, rates: data.shop.rates,
    items: products.flatMap((product) => product.options.map((option) => ({ id: option.id, name: full(product, option).slice(0, 200), product: option.stripe, amount: option.amount, open: product.on === true && product.who === "anyone" && !option.gone }))),
  });
  async function push() {
    if (!data.shop?.live) return;
    const now = catalogue(), mark = JSON.stringify(now);
    if (data.shop.pushed === mark) return;
    const { rooms } = await checkout("set", { ...now, items: now.items.map((item) => ({ ...item, room: findOption(item.id).option.room })) });
    data.shop.pushed = mark;
    trouble = "";
    save();
    counted(rooms);
  }
  async function changed() {
    save();
    tellNews(); cloud?.notice();
    await push().catch(() => {});
    show();
  }

  function missing() {
    const { details, rates, key } = data.shop ?? { details: {}, rates: [] };
    return [!data.pay && "Stripe key", ...(data.pay ? needs : []), ...DETAILS.filter(([name]) => !details[name]).map(([, , label]) => label), !rates.length && "delivery price", !key && "checkout key", !pageOn() && "public page"].filter(Boolean);
  }
  async function open(on) {
    if (!on) {
      if (!data.shop?.on) return;
      if (!(await end())) refuse(502, "Someone is paying now. Try again in a minute.");
      save();
      cloud.soon();
      return changed();
    }
    if (data.pay) needs = await stripe.shopNeeds(data.pay.key).catch(said);
    const [first] = missing();
    if (first) refuse(400, /^[A-Z].*: /.test(first) ? `Your Stripe key needs ${first.replace(":", " set to")}` : `Add your ${first} first`);
    const shop = data.shop;
    if (products.some((product) => product.options.some((option) => option.currency !== data.pay.currency))) refuse(400, "Your products are priced in another currency");
    shop.owner ??= randomBytes(32).toString("base64url");
    shop.currency = data.pay.currency;
    await cloud.openDatabase(shop);
    if (store.kept("since") === undefined && !store.kept("walk")) store.keep("since", Date.now());
    shop.on = true;
    save();
    cloud.soon();
    return changed();
  }
  async function end() {
    for (let last = Infinity, left; data.shop?.live && last; last = left) {
      const done = await checkout("end").catch((e) => (e.why === "none" ? { left: 0 } : refuse(502, "Cloudflare didn't answer. Try again.")));
      ({ left } = done);
      counted(done.rooms);
      if (left >= last) return false;
    }
    await readPaid().catch(() => {});
    if (data.shop) for (const mark of ["on", "live", "pushed", "owner"]) delete data.shop[mark];
    return true;
  }

  function tidyOwn(ask, had) {
    const name = flat(ask.name, NAME), text = clip(ask.text, TEXT), delivery = flat(ask.delivery, DELIVERY), who = WHO.includes(ask.who) ? ask.who : "anyone", ids = Array.isArray(ask.media) ? ask.media : had?.media.map((m) => m.id) ?? [], given = Array.isArray(ask.options) ? ask.options : [];
    if (!data.pay) refuse(400, "Add your Stripe key in Settings first");
    if (!name) refuse(400, "Give it a name");
    if (!delivery) refuse(400, "Say how long delivery takes");
    if (ids.length > mediaEach || new Set(ids).size < ids.length) refuse(400, `A product holds up to ${mediaEach} photos or videos`);
    const media = ids.map((id) => had?.media.find((m) => m.id === id) ?? uploaded.get(id) ?? refuse(400, "Add your photos and videos again"));
    if (media.some((m) => !tidyMedia(m) || (who === "anyone" && m.size > webMost))) refuse(400, `Each photo or video can be up to ${who === "anyone" ? 25 : 50} MB`);
    if (!given.length || given.length > OPTIONS) refuse(400, `A product has up to ${OPTIONS} options`);
    const { currency } = data.pay, options = given.map((one) => {
      const old = had?.options.find((option) => option.id === one.id), price = tidyPrice({ amount: one.amount, currency }), label = given.length > 1 ? flat(one.label, LABEL) : "";
      if (!price) refuse(400, `Set a price from ${(CURRENCIES[currency] / 100).toFixed(2)} to ${PRICE_MAX / 100}`);
      if (given.length > 1 && !label) refuse(400, "Name each option");
      const room = one.room === undefined && old ? old.room : one.room;
      if (room !== null && !(Number.isInteger(room) && room >= 0 && room <= ROOM_MOST)) refuse(400, "Enter how many are in stock");
      return { ...old, id: old?.id ?? randomUUID(), label, amount: price.amount, currency, room };
    });
    if (new Set(options.map((option) => option.label.toLowerCase())).size < options.length) refuse(400, "Give each option its own name");
    return { ...had, name, text, delivery, who, media, options };
  }
  async function saveProduct(ask) {
    const had = ask.id ? products.find((product) => product.id === ask.id) ?? refuse(404, "That product has gone") : null;
    if (!had && products.length >= PRODUCTS) refuse(400, `Up to ${PRODUCTS} products`);
    const next = tidyOwn(ask, had), key = data.pay.key, on = typeof ask.on === "boolean" ? ask.on : had?.on ?? true, now = Date.now(), product = { ...next, id: had?.id ?? randomUUID(), at: had?.at ?? now, on, ...(on && { posted: had?.posted ?? now }) }, made = [];
    const meta = (option) => ({ moonlight: option.id, shop: product.id, option: option.label });
    try {
      for (const option of product.options) {
        const old = had?.options.find((one) => one.id === option.id), title = full(product, option);
        if (!old?.stripe || old.gone) {
          const { id, price } = await stripe.addGood(key, { name: title, text: product.text, amount: option.amount, currency: option.currency, meta: meta(option) }, randomUUID());
          Object.assign(option, { stripe: id, price });
          delete option.gone;
          made.push(id);
          continue;
        }
        if (title !== full(had, old) || product.text !== had.text) await stripe.wordGood(key, option.stripe, { name: title, text: product.text, meta: meta(option) });
        if (option.amount !== old.amount) option.price = await stripe.priceGood(key, option.stripe, { amount: option.amount, currency: option.currency }, old.price);
      }
    } catch (e) {
      for (const id of made) await stripe.dropGood(key, id).catch(() => {});
      said(e);
    }
    const kept = product.options.filter((option) => had?.options.some((old) => old.id === option.id)), restocked = kept.filter((option) => option.room !== had.options.find((old) => old.id === option.id).room);
    if (restocked.length && data.shop?.live) {
      const { rooms } = await checkout("stock", { items: restocked.map((option) => ({ id: option.id, room: option.room, was: had.options.find((old) => old.id === option.id).room })) }).catch(() => refuse(502, "Cloudflare didn't answer. Try again."));
      for (const option of restocked) if (Object.hasOwn(rooms, option.id)) option.room = rooms[option.id];
    }
    for (const option of had?.options ?? []) if (!product.options.some((one) => one.id === option.id)) { await stripe.dropGood(key, option.stripe).catch(() => {}); forgetOption(option.id); }
    for (const m of product.media) uploaded.delete(m.id);
    keepProduct(product);
    for (const m of had?.media ?? []) if (!product.media.some((one) => one.id === m.id)) rmSync(join(mediaDir, m.id), { force: true });
    await changed();
    return { id: product.id };
  }
  const forgetOption = (id) => store.keep("dropped", [id, ...(store.kept("dropped") ?? [])].slice(0, 5000));
  async function deleteProduct(id) {
    const product = products.find((one) => one.id === id) ?? refuse(404, "That product has gone");
    if (data.pay) for (const option of product.options) if (!option.gone) await stripe.dropGood(data.pay.key, option.stripe).catch((e) => { if (e.status !== 404) said(e); });
    product.options.forEach((option) => forgetOption(option.id));
    store.dropProduct(id);
    products = store.products();
    for (const m of product.media) rmSync(join(mediaDir, m.id), { force: true });
    await changed();
  }
  async function restock(items) {
    const lines = (Array.isArray(items) ? items : []).map(({ id, room }) => ({ ...(findOption(id) ?? refuse(404, "That product has gone")), room }));
    if (!lines.length || !lines.every(({ room }) => room === null || (Number.isInteger(room) && room >= 0 && room <= ROOM_MOST))) refuse(400, "Enter how many are in stock");
    if (data.shop?.live) counted((await checkout("stock", { items: lines.map(({ option, room }) => ({ id: option.id, room, was: option.room })) }).catch(() => refuse(502, "Cloudflare didn't answer. Try again."))).rooms);
    else counted(Object.fromEntries(lines.map(({ option, room }) => [option.id, room])));
    show();
  }

  function reworded(product, goods) {
    const met = product.options.map((option) => [option, goods.get(option.stripe)]), before = JSON.stringify(product), was = product.name;
    const news = met.filter(([option, good]) => good && good.name !== full(product, option)), text = met.find(([, good]) => good && good.text !== product.text)?.[1].text;
    if (product.options.length === 1) { if (news.length) product.name = flat(news[0][1].name, NAME) || was; }
    else if (news.length) {
      const heads = new Set(met.map(([option, good]) => (good?.name.endsWith(`, ${option.label}`) ? good.name.slice(0, -option.label.length - 2) : null)));
      if (heads.size === 1 && !heads.has(null)) product.name = flat([...heads][0], NAME) || was;
      else for (const [option, good] of news) option.label = flat(good.name.startsWith(`${was}, `) ? good.name.slice(was.length + 2) : good.name, LABEL) || option.label;
    }
    if (text !== undefined) product.text = clip(text, TEXT);
    for (const [option, good] of met) {
      if (!good) { option.gone = true; continue; }
      delete option.gone;
      if (good.price && good.price.currency === option.currency && tidyPrice(good.price)) Object.assign(option, { amount: good.price.amount, price: good.price.id });
    }
    return JSON.stringify(product) !== before;
  }
  async function readGoods() {
    if (!data.pay) return;
    const goods = new Map((await stripe.goods(data.pay.key)).map((good) => [good.id, good]));
    let news = false;
    for (const product of products) if (reworded(product, goods)) { store.saveProduct(product); news = true; }
    const mine = new Set(products.flatMap((product) => product.options.map((option) => option.stripe)));
    offers.list = [...goods.values()].filter((good) => !mine.has(good.id) && good.price?.currency === data.pay.currency && tidyPrice(good.price));
    offers.at = Date.now();
    synced = Date.now();
    if (news) await changed(); else show();
  }
  const bundles = () => {
    const found = new Map();
    for (const good of offers.list) { const at = isId(good.meta.shop) && isId(good.meta.moonlight) ? good.meta.shop : good.id; if (!found.has(at)) found.set(at, []); found.get(at).push(good); }
    return [...found].map(([id, goods]) => ({ id, goods: goods.slice(0, OPTIONS) }));
  };
  async function bringIn(ids) {
    if (!offers.at) await readGoods().catch(said);
    const chosen = bundles().filter((one) => Array.isArray(ids) && ids.includes(one.id));
    if (!chosen.length) refuse(400, "Choose a product");
    if (products.length + chosen.length > PRODUCTS) refuse(400, `Up to ${PRODUCTS} products`);
    let ours = false;
    for (const { id, goods } of chosen) {
      const known = isId(goods[0].meta.shop), several = goods.length > 1, label = (good) => flat(good.meta.option, LABEL);
      const name = several && goods[0].name.endsWith(`, ${label(goods[0])}`) ? goods[0].name.slice(0, -label(goods[0]).length - 2) : goods[0].name;
      ours ||= known;
      store.saveProduct({
        id: known ? id : randomUUID(), at: Date.now(), name: flat(name, NAME) || "Product", text: clip(goods[0].text, TEXT), delivery: "", who: "anyone", media: [], on: false,
        options: goods.map((good) => ({ id: isId(good.meta.moonlight) ? good.meta.moonlight : randomUUID(), label: several ? label(good) || flat(good.name, LABEL) : "", amount: good.price.amount, currency: good.price.currency, room: 0, stripe: good.id, price: good.price.id })),
      });
    }
    products = store.products();
    offers.list = offers.list.filter((good) => !chosen.some((one) => one.goods.includes(good)));
    if (ours) { store.keep("walk", { from: 0 }); readPaid().catch(() => {}); }
    await changed();
  }

  function tell(order, kind, text = "", mine = true) {
    store.say({ id: randomUUID(), about: order.id, mine, kind, text, at: Date.now(), told: !mine || !order.who });
    deliver(order.who);
  }
  const sending = new Set();
  async function deliver(only) {
    for (const event of store.owed()) {
      if ((only && event.who !== only) || !event.who || sending.has(event.who) || !isHere(event.who)) continue;
      sending.add(event.who);
      try {
        for (const one of store.owed().filter((other) => other.who === event.who)) {
          const order = store.order(one.about);
          const reply = await askThem(event.who, { ask: "shop-event", order: order.id, event: { id: one.id, kind: one.kind, text: one.text, at: one.at }, ...(order.side === "sold" && { state: order.state, track: order.track, items: order.items, total: order.total, wants: !order.address && order.state === "paid" }) });
          if (reply.ok !== true) break;
          store.heard(one.id);
          const given = order.side === "sold" && order.state === "paid" && !order.address && tidyAddress(reply.address);
          if (given) { store.saveOrder({ ...store.order(order.id), address: given }); moved(); }
        }
      } catch {} finally { sending.delete(event.who); }
      show();
    }
  }
  function hear(key, call) {
    const order = isId(call.order) && store.order(call.order), { event } = call;
    if (!order || order.who !== key) return { ok: true, none: true };
    if (!event || !isId(event.id) || !Number.isFinite(event.at)) return { ok: false };
    const kind = order.side === "sold" ? "text" : ["text", ...STATES].includes(event.kind) ? event.kind : null, text = clip(event.text, kind === "sent" ? TRACK : MESSAGE);
    if (!kind || (kind === "text" && !text)) return { ok: false };
    if (store.said(order.id).length >= SAID_MOST) return { ok: true };
    const next = { ...order, unread: true };
    if (order.side === "bought") {
      if (STATES.includes(call.state)) next.state = call.state;
      next.track = flat(call.track, TRACK);
      const items = Array.isArray(call.items) ? call.items.slice(0, BASKET).map(tidyLine).filter(Boolean) : [];
      if (items.length) next.items = items;
      if (Number.isInteger(call.total)) next.total = call.total;
      if (order.state === "unpaid" && next.state !== "unpaid") settleBasket(order);
      if (call.wants !== true || !["unpaid", "paid"].includes(next.state)) next.address = null;
    }
    if (store.say({ id: event.id, about: order.id, mine: false, kind, text, at: Math.min(event.at, Date.now()), told: true })) { store.saveOrder(next); moved(); }
    return { ok: true, ...(call.wants === true && order.side === "bought" && ["unpaid", "paid"].includes(order.state) && order.address && { address: order.address }) };
  }
  const tidyLine = (line) => (line && isId(line.id) && Number.isInteger(line.count) && line.count > 0 && Number.isInteger(line.amount) && line.amount >= 0 ? { id: line.id, count: Math.min(line.count, 1000), amount: line.amount, name: flat(line.name, 200) || "Product" } : null);
  function tidyAddress(given) {
    if (!given || typeof given !== "object") return null;
    const address = Object.fromEntries(Object.entries(ADDRESS).map(([name, most]) => [name, flat(given[name], most)]));
    if (!address.name || !address.line1 || !address.city || !address.postcode || !COUNTRIES.includes(given.country)) return null;
    return { ...address, country: given.country, ...(flat(given.email, 200) && { email: flat(given.email, 200) }) };
  }

  const queued = (key, work) => { const mine = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(work); queues.set(key, mine); mine.finally(() => { if (queues.get(key) === mine) queues.delete(key); }).catch(() => {}); return mine; };
  async function letDrop(order) {
    const { state } = await checkout("drop", { id: order.id });
    if (state === "sold" || state === "none") { await lookAt(order); if (store.order(order.id)?.state !== "unpaid") return false; }
    if (state === "waiting") return false;
    store.dropOrder(order.id);
    addresses.delete(order.id);
    return true;
  }
  const sell = (key, call) => queued(key, async () => {
    if (!data.shop?.live) return CLOSED;
    if (!isOn() || !mayRead(key)) return CLOSED;
    const address = tidyAddress(call.address), items = Array.isArray(call.items) ? call.items.slice(0, BASKET + 1) : [];
    if (!address || !items.length || items.length > BASKET || !items.every((line) => isId(line?.id) && Number.isInteger(line.count) && line.count > 0 && line.count <= EACH)) return { ok: false, why: "basket" };
    const met = items.map((line) => ({ ...findOption(line.id), count: line.count, id: line.id }));
    const gone = met.filter(({ product, option }) => !option || option.gone || !product.on || (product.who === "subscribers" && !subscribes(key))).map((line) => line.id);
    if (gone.length) return { ok: false, why: "gone", items: gone };
    const rate = data.shop.rates.find((one) => one.countries.includes(address.country));
    if (!rate) return { ok: false, why: "country" };
    try {
      await push();
      for (const old of store.unpaidBy(key)) if (!(await letDrop(old))) return { ok: false, why: "paid" };
      const id = randomUUID(), { url, session } = await checkout("hold", { id, items: met.map((line) => ({ id: line.id, count: line.count })), country: address.country });
      const lines = met.map(({ product, option, count }) => ({ id: option.id, count, amount: option.amount, name: full(product, option) }));
      const total = lines.reduce((sum, line) => sum + line.count * line.amount, rate.amount);
      store.saveOrder({ id, side: "sold", who: key, at: Date.now(), state: "unpaid", session, items: lines, total, currency: data.shop.currency, delivery: { name: rate.name, amount: rate.amount }, country: address.country, via: "moonlight", name: nameOf(key) });
      addresses.set(id, address);
      return { ok: true, order: id, url, items: lines, total, currency: data.shop.currency, delivery: { name: rate.name, amount: rate.amount } };
    } catch (e) { if (e.why === "out") tend().catch(() => {}); return { ok: false, why: WHY[e.why] ? e.why : "away", ...(Array.isArray(e.items) && { items: e.items }) }; }
  });
  async function giveUp(key, id) {
    const order = isId(id) && store.order(id);
    if (!order || order.who !== key || order.side !== "sold") return { ok: true };
    if (order.state !== "unpaid") return { ok: false, why: "paid" };
    return queued(key, async () => ((await letDrop(order).catch(() => false)) ? { ok: true } : { ok: false, why: store.order(id)?.state === "unpaid" ? "away" : "paid" }));
  }

  function placeOf(session) {
    const { shipping_details: given } = session.collected_information ?? {}, at = given?.address, email = flat(session.customer_details?.email, 200);
    if (!at) return null;
    return { name: flat(given.name, ADDRESS.name), line1: flat(at.line1, ADDRESS.line1), line2: flat(at.line2, ADDRESS.line2), city: flat(at.city, ADDRESS.city), region: flat(at.state, ADDRESS.region), postcode: flat(at.postal_code, ADDRESS.postcode), country: flat(at.country, 2), ...(email && { email }) };
  }
  function itemsOf(meta) {
    return Object.keys(meta).filter((name) => /^item_\d+$/.test(name)).sort((a, b) => a.slice(5) - b.slice(5)).map((name) => /^(\S{36}) (\d+) (\d+) (.*)$/s.exec(meta[name])).filter(Boolean).map(([, id, count, amount, name]) => tidyLine({ id, count: Number(count), amount: Number(amount), name })).filter(Boolean);
  }
  function took(session) {
    const meta = session.metadata ?? {}, id = meta.moonlight, had = isId(id) ? store.order(id) : null;
    if (!isId(id) || session.status !== "complete" || session.payment_status !== "paid" || (had && had.state !== "unpaid")) return false;
    const items = itemsOf(meta), dropped = store.kept("dropped") ?? [];
    if (!had && !items.some((line) => findOption(line.id) || dropped.includes(line.id))) return false;
    const paidAt = Number.isFinite(session.created) ? session.created * 1000 : Date.now(), delivery = session.shipping_cost?.amount_total ?? session.total_details?.amount_shipping ?? 0, address = had ? addresses.get(id) ?? null : placeOf(session);
    const order = {
      side: "sold", who: "", via: meta.via === "web" ? "web" : "moonlight", items, country: flat(meta.country, 2), delivery: { name: "Delivery", amount: delivery }, currency: session.currency, ...had,
      id, at: had?.at ?? paidAt, state: "paid", session: session.id, payment: typeof session.payment_intent === "string" ? session.payment_intent : null, total: session.amount_total ?? had?.total ?? 0, unread: true, address,
    };
    store.whole(() => { store.saveOrder(order); if (order.who) store.say({ id: randomUUID(), about: id, mine: true, kind: "paid", text: "", at: Date.now(), told: false }); });
    addresses.delete(id);
    moved();
    if (order.who) deliver(order.who);
    return true;
  }
  const lookAt = async (order) => { if (data.pay && order.session) took(await stripe.session(data.pay.key, order.session)); };
  async function watch() {
    if (busy || stopped || !data.pay) return;
    busy = true;
    try {
      for (const order of store.waiting("sold", 20)) {
        await lookAt(order).catch(() => {});
        if (store.order(order.id)?.state === "unpaid" && Date.now() - order.at > GIVEN_UP) await letDrop(order).catch(() => {});
      }
    } finally { busy = false; }
  }
  async function readPaid() {
    if (!data.pay || (store.kept("since") === undefined && !store.kept("walk"))) return;
    const since = store.kept("since") ?? 0, walk = store.kept("walk") ?? { from: Math.max(0, since - 60 * MINUTE) };
    for (let page = 0; page < WALK; page++) {
      const { data: found, has_more: more } = await stripe.sessions(data.pay.key, { since: walk.from, after: walk.after });
      for (const session of found) took(session);
      walk.top = Math.max(walk.top ?? since, ...found.map((session) => (session.created ?? 0) * 1000));
      if (!more || !found.length) { store.whole(() => { store.keep("walk", null); store.keep("since", Math.max(walk.top, since)); }); return; }
      walk.after = found.at(-1).id;
      store.keep("walk", walk);
    }
  }
  async function tend() {
    if (!data.shop?.live) return;
    await push();
    for (let run = 0; run < TENDS; run++) {
      const done = await checkout("tend");
      counted(done.rooms);
      if (done.released + done.sold < 10) break;
    }
    trouble = "";
  }
  async function readRefunds() {
    if (!data.pay) return;
    for (const order of store.leastLooked(Date.now() - REFUNDS_FOR, REFUNDS)) {
      if (order.payment && (await stripe.refunded(data.pay.key, order.payment))) turnTo(order, "refunded");
      store.looked(order.id);
    }
  }
  function turnTo(order, state, more = {}) {
    store.saveOrder({ ...order, state, ...more });
    if (order.who) tell(order, state, more.track ?? "");
    moved();
  }
  function forget() { forgot = Date.now(); if (data.shop && store.has() && store.forget(Date.now() - data.shop.keep * DAY)) moved(); }
  async function sweep() {
    if (stopped) return;
    if (Date.now() - forgot > DAY) forget();
    if (!data.shop) return;
    await tend().catch((e) => { trouble = e.why === "owner" ? "Your checkout needs putting up again" : ""; });
    await readPaid().catch(() => {});
    if (Date.now() - synced > SYNC) { synced = Date.now(); await readGoods().catch(() => {}); await readRefunds().catch(() => {}); }
  }

  const basketAt = (key) => store.kept(`basket ${key}`) ?? [];
  function settleBasket(order) {
    const bought = new Map(order.items.map((line) => [line.id, line.count])), left = basketAt(order.who).filter((line) => bought.get(line.id) !== line.count);
    store.keep(`basket ${order.who}`, left.length ? left : null);
  }
  const theirs = (key) => data.people[key]?.shop ?? null;
  function fillBasket(key, items) {
    if (!Object.hasOwn(data.people, key)) refuse(404, "No such person");
    const on = new Map((theirs(key)?.products ?? []).flatMap((product) => product.options.map((option) => [option.id, option]))), lines = (Array.isArray(items) ? items : []).filter((line) => on.has(line?.id) && Number.isInteger(line.count) && line.count > 0).map(({ id, count }) => ({ id, count: Math.min(count, EACH) }));
    if (lines.length > BASKET) refuse(400, `A basket holds up to ${BASKET} different items`);
    store.keep(`basket ${key}`, lines.length ? lines : null);
    show();
  }
  async function buy(key, given) {
    const shop = theirs(key) ?? refuse(404, "That shop has closed"), address = tidyAddress(given) ?? refuse(400, "Fill in your name, address and postcode"), items = basketAt(key);
    if (!items.length) refuse(400, "Your basket is empty");
    if (!shop.rates.some((rate) => rate.countries.includes(address.country))) refuse(400, `They don't deliver to ${countryName(address.country)}`);
    store.keep("address", address);
    const reply = await askThem(key, { ask: "shop-pay", items, address });
    if (reply.why === "paid") refuse(409, "You've already paid. The order will be here in a moment.");
    if (!reply.ok || !isId(reply.order)) refuse(409, WHY[reply.why] ?? WHY.away, { why: reply.why, items: (Array.isArray(reply.items) ? reply.items : []).filter(isId) });
    const lines = (Array.isArray(reply.items) ? reply.items : []).slice(0, BASKET).map(tidyLine).filter(Boolean);
    if (!isBasketPage(reply.url) || !lines.length || !Number.isInteger(reply.total) || !Object.hasOwn(CURRENCIES, reply.currency) || store.order(reply.order)) refuse(502, WHY.away);
    for (const old of store.waiting("bought", 50)) if (old.who === key) store.dropOrder(old.id);
    store.saveOrder({ id: reply.order, side: "bought", who: key, at: Date.now(), state: "unpaid", items: lines, total: reply.total, currency: reply.currency, delivery: { name: flat(reply.delivery?.name, LABEL), amount: Number.isInteger(reply.delivery?.amount) ? reply.delivery.amount : 0 }, url: reply.url, seller: shop.details.name, address });
    moved();
    return { url: reply.url };
  }
  async function unbuy(id) {
    const order = store.order(id);
    if (order?.side !== "bought" || order.state !== "unpaid") return;
    if (Date.now() - order.at < HELD) {
      const reply = await askThem(order.who, { ask: "shop-drop", order: id });
      if (!reply.ok) refuse(409, reply.why === "paid" ? "You've already paid. The order will be here in a moment." : WHY.away);
    }
    store.dropOrder(id);
    moved();
  }

  const mineOrder = (id) => { const order = isId(id) && store.order(id); return order?.side === "sold" && order.state !== "unpaid" ? order : refuse(404, "No such order"); };
  const person = (order) => ((order.who && nameOf(order.who)) || order.name || order.address?.name || "") || (order.via === "web" ? "Web buyer" : "Moonlight buyer");
  const brief = (order) => ({ id: order.id, number: orderNumber(order.id), side: order.side, at: order.at, state: order.state, unread: order.unread, with: order.side === "sold" ? person(order) : order.seller || nameOf(order.who), via: order.via, total: order.total, currency: order.currency, items: order.items, track: order.track ?? "" });
  function readOrder(id, seen = true) {
    const order = isId(id) ? store.order(id) : null;
    if (!order || order.state === "unpaid") refuse(404, "No such order");
    if (seen && order.unread) { store.saveOrder({ ...order, unread: false }); moved(); }
    return { ...brief(order), delivery: order.delivery, address: order.side === "sold" ? order.address : null, talks: Boolean(order.who), key: order.who, sent: order.sent, waiting: order.side === "sold" && !order.address && order.state === "paid", messages: store.said(id).map(({ id: at, mine, kind, text, at: when, told }) => ({ id: at, mine, kind, text, at: when, told })) };
  }

  function soundRows({ product, orders, said, kept }) {
    const broken = () => refuse(400, "That isn't a Moonlight backup"), text = (value, most = 100_000) => (typeof value === "string" && value.length <= most ? value : broken()), whole = (value) => (Number.isSafeInteger(value) ? value : broken()), id = (value) => (isId(value) ? value : broken()), maybe = (value) => (value === null ? null : text(value, 500));
    if (![product, orders, said, kept].every(Array.isArray)) broken();
    const inMoney = (currency) => (Object.hasOwn(CURRENCIES, currency) ? currency : broken());
    return {
      product: product.slice(0, PRODUCTS).map((row) => {
        const one = JSON.parse(text(row.body)), media = (Array.isArray(one.media) ? one.media : broken()).map((m) => tidyMedia(m) ?? broken()), options = Array.isArray(one.options) && one.options.length && one.options.length <= OPTIONS ? one.options : broken();
        return { id: id(row.id), at: whole(row.at), body: JSON.stringify({ name: flat(one.name, NAME) || broken(), text: clip(one.text, TEXT), delivery: flat(one.delivery, DELIVERY), who: WHO.includes(one.who) ? one.who : broken(), on: one.on === true, ...(Number.isSafeInteger(one.posted) && { posted: one.posted }), media: media.slice(0, mediaEach),
          options: options.map((option) => ({ id: id(option.id), label: flat(option.label, LABEL), amount: tidyPrice({ amount: option.amount, currency: option.currency })?.amount ?? broken(), currency: inMoney(option.currency), room: option.room === null ? null : Math.max(0, whole(option.room)), stripe: text(option.stripe, 100), ...(typeof option.price === "string" && { price: option.price.slice(0, 100) }), ...(option.gone === true && { gone: true }) })) }) };
      }),
      orders: orders.map((row) => {
        const one = JSON.parse(text(row.body)), items = (Array.isArray(one.items) ? one.items : broken()).map((line) => tidyLine(line) ?? broken()), address = row.address === null ? null : JSON.parse(text(row.address, 5000));
        return { id: id(row.id), side: ["sold", "bought"].includes(row.side) ? row.side : broken(), who: text(row.who, 43), at: whole(row.at), state: STATES.includes(row.state) ? row.state : broken(), session: maybe(row.session), payment: maybe(row.payment), sent: row.sent === null ? null : whole(row.sent), looked: 0, unread: row.unread === 1 ? 1 : 0,
          body: JSON.stringify({ items, total: whole(one.total), currency: inMoney(one.currency), delivery: { name: flat(one.delivery?.name, LABEL), amount: whole(one.delivery?.amount ?? 0) }, country: flat(one.country, 2), via: one.via === "web" ? "web" : "moonlight", track: flat(one.track, TRACK), seller: flat(one.seller, NAME), name: flat(one.name, NAME) }),
          address: address && JSON.stringify(Object.fromEntries([...Object.entries(ADDRESS), ["country", 2], ["email", 200]].map(([name, most]) => [name, flat(address[name], most)]).filter(([, value]) => value))) };
      }),
      said: said.map((row) => ({ id: id(row.id), about: id(row.about), mine: row.mine === 1 ? 1 : 0, kind: ["text", ...STATES].includes(row.kind) ? row.kind : broken(), text: clip(row.text, MESSAGE), at: whole(row.at), told: 1 })),
      kept: kept.filter((row) => ["since", "dropped"].includes(row.name)).map(({ name, value }) => { const given = JSON.parse(text(value, 1_000_000)); return { name, value: JSON.stringify(name === "since" ? whole(given) : (Array.isArray(given) ? given : broken()).filter(isId)) }; }),
    };
  }
  function soundShop({ details, rates, keep, currency, colour }) {
    return {
      ...(isColour(colour) && { colour }),
      details: Object.fromEntries(DETAILS.map(([name, most]) => [name, clip(details?.[name], most)]).filter(([, value]) => value)), keep: Number.isInteger(keep) && keep >= LEAST_KEPT && keep <= MOST_KEPT ? keep : 90, currency: Object.hasOwn(CURRENCIES, currency) ? currency : null,
      rates: (Array.isArray(rates) ? rates : []).slice(0, RATES).filter((rate) => flat(rate?.name, LABEL) && Number.isInteger(rate.amount) && rate.amount >= 0 && rate.amount <= PRICE_MAX && Array.isArray(rate.countries)).map((rate) => ({ id: isId(rate.id) ? rate.id : randomUUID(), name: flat(rate.name, LABEL), amount: rate.amount, countries: rate.countries.filter((code) => COUNTRIES.includes(code)) })),
    };
  }

  const json = (value = { ok: true }) => ({ type: "application/json", bytes: JSON.stringify(value) });
  const actions = {
    "shop-look": async () => { if (data.pay) { needs = await stripe.shopNeeds(data.pay.key).catch(() => needs); await readGoods().catch(said); } await tend().catch(() => {}); return { offers: bundles().map(({ id, goods }) => ({ id, name: goods[0].name, options: goods.length, amount: goods[0].price.amount, currency: goods[0].price.currency })) }; },
    "shop-details": async (ask) => {
      const details = Object.fromEntries(DETAILS.map(([name, most, label]) => [name, clip(ask[name], most) || refuse(400, `Add your ${label}`)]));
      set().details = details;
      await changed();
    },
    "shop-rates": async ({ rates }) => {
      const list = Array.isArray(rates) ? rates : [], { currency } = data.pay ?? refuse(400, "Add your Stripe key in Settings first"), seen = new Set();
      if (!list.length || list.length > RATES) refuse(400, `Add up to ${RATES} delivery prices`);
      const next = list.map((one) => {
        const name = flat(one?.name, LABEL) || refuse(400, "Name each delivery price"), countries = [...new Set(Array.isArray(one.countries) ? one.countries : [])].filter((code) => COUNTRIES.includes(code));
        if (!Number.isInteger(one.amount) || one.amount < 0 || one.amount > PRICE_MAX) refuse(400, "Enter each delivery price");
        if (!countries.length) refuse(400, `Choose the countries for ${name}`);
        for (const code of countries) if (seen.size === seen.add(code).size) refuse(400, `${countryName(code)} is in two delivery prices`);
        return { id: isId(one.id) ? one.id : randomUUID(), name, amount: one.amount, countries };
      });
      Object.assign(set(), { rates: next, currency });
      await changed();
    },
    "shop-key": async ({ key }) => {
      const given = clip(key, 300);
      if (!/^rk_(test|live)_[A-Za-z0-9]{10,280}$/.test(given)) refuse(400, "Use a restricted key. It starts with rk_");
      if (!data.pay) refuse(400, "Add your Stripe key in Settings first");
      if (given === data.pay.key) refuse(400, "Use a second key, for the checkout alone");
      if (given.startsWith("rk_test_") !== data.pay.test) refuse(400, data.pay.test ? "Use a test key, like your other one" : "Use a live key, like your other one");
      await stripe.checkoutKey(given).catch(said);
      set().key = given;
      await changed();
    },
    "shop-open": ({ on }) => open(on === true),
    "shop-web": async ({ on }) => { set().web = on === true; await changed(); },
    "shop-colour": async ({ colour }) => { if (colour !== null && !isColour(colour)) refuse(400, "Choose a colour"); if (colour === null || colour === RED) delete set().colour; else set().colour = colour; await changed(); cloud?.soon(); },
    "shop-keep": ({ days }) => { if (!Number.isInteger(days) || days < LEAST_KEPT || days > MOST_KEPT) refuse(400, "Choose from 1 to 3,650 days"); set().keep = days; save(); forget(); },
    "product-save": saveProduct,
    "product-delete": ({ id }) => deleteProduct(id),
    "product-on": async ({ id, on }) => {
      const product = products.find((one) => one.id === id) ?? refuse(404, "That product has gone");
      if (on === true && !product.delivery) refuse(400, "Say how long delivery takes");
      keepProduct({ ...product, on: on === true, ...(on === true && { posted: Date.now() }) });
      await changed();
    },
    "product-stock": ({ items }) => restock(items),
    "shop-import": ({ ids }) => bringIn(ids),
    "shop-orders": ({ side, state, query, before }) => { const found = store.orders({ side: side === "bought" ? "bought" : "sold", state: STATES.includes(state) ? state : "", query: clip(query, 100), before: Number.isFinite(before?.at) && isId(before.id) ? { at: before.at, id: before.id } : null }); return { orders: found.slice(0, 50).map(brief), more: found.length > 50 }; },
    "shop-order": ({ id }) => readOrder(id),
    "order-sent": ({ id, track }) => { const order = mineOrder(id); if (!["paid", "sent"].includes(order.state)) refuse(409, `This order is ${order.state}`); turnTo(order, "sent", { track: flat(track, TRACK), sent: order.sent ?? Date.now() }); },
    "order-cancel": async ({ id }) => {
      const order = mineOrder(id);
      if (order.state !== "paid") refuse(409, `This order is ${order.state}`);
      turnTo(order, "cancelled");
      const back = order.items.map((line) => ({ ...findOption(line.id), count: line.count })).filter(({ option }) => option && option.room !== null);
      if (back.length) await restock(back.map(({ option, count }) => ({ id: option.id, room: option.room + count }))).catch(() => {});
    },
    "order-say": ({ id, text }) => {
      const order = isId(id) && store.order(id), words = clip(text, MESSAGE);
      if (!order?.who || order.state === "unpaid") refuse(404, "No such order");
      if (!words) refuse(400, "Write a message");
      if (store.said(id).length >= SAID_MOST) refuse(400, "This conversation is full");
      tell(order, "text", words);
      moved();
      if (order.side === "bought") askThem(order.who, { ask: "shop-here" }).then(() => deliver(order.who)).catch(() => {});
    },
    "basket-set": ({ key, items }) => fillBasket(key, items),
    "basket-line": ({ key, id, count }) => { const held = basketAt(key), line = { id, count }; fillBasket(key, held.some((one) => one.id === id) ? held.map((one) => (one.id === id ? line : one)) : [...held, line]); },
    "shop-address": () => ({ address: store.kept("address") ?? null }),
    "shop-buy": ({ key, address }) => buy(key, address),
    "shop-unbuy": ({ order }) => unbuy(order),
    "shop-csv": () => ({ saved: saveCsv(store.everything().orders, { downloads, nameOf }) }),
    "shop-backup": async ({ passphrase }) => {
      const words = typeof passphrase === "string" ? passphrase : "";
      if (words.length < 12) refuse(400, "Use at least 12 characters");
      const saved = await writeBackup({ passphrase: words, downloads, mediaDir, rows: store.everything(), shop: { details: data.shop?.details ?? {}, rates: data.shop?.rates ?? [], keep: data.shop?.keep ?? 90, currency: data.shop?.currency, colour: data.shop?.colour } });
      set().backed = Date.now();
      save(); show();
      return { saved };
    },
    "shop-restore": async ({ file, passphrase }) => {
      const given = uploaded.get(file) ?? refuse(400, "Choose the backup again"), from = join(mediaDir, given.id);
      try {
        const { rows, shop } = await readBackup({ from, passphrase: String(passphrase ?? ""), folder, mediaDir, refuse });
        const sound = soundRows(rows ?? {}), kept = soundShop(shop ?? {}), now = set();
        store.restore(sound);
        products = store.products();
        if (!Object.keys(now.details).length) now.details = kept.details;
        if (!now.rates.length) Object.assign(now, { rates: kept.rates, currency: kept.currency });
        if (now.keep === 90) now.keep = kept.keep;
        if (kept.colour) now.colour ??= kept.colour;
        now.backed ??= Date.now();
        synced = 0;
      } finally { uploaded.delete(file); rmSync(from, { force: true }); }
      moves++;
      await changed();
    },
  };
  const paying = () => Object.fromEntries(store.waiting("bought", 50).filter((order) => Date.now() - order.at < HELD).map((order) => [order.who, { order: order.id, url: order.url, total: order.total, currency: order.currency }]));

  return {
    owns: (action) => Object.hasOwn(actions, action),
    act: async (action, ask) => { const run = async () => json((await actions[action](ask)) ?? undefined); return /^(product-|shop-(look|details|rates|key|open|web|colour|import|restore)|order-cancel)/.test(action) ? inTurn(run) : run(); },
    media: () => products.flatMap((product) => product.media),
    mediaOf: (id) => products.flatMap((product) => product.media).find((m) => m.id === id),
    mediaFor: (key, id) => (isOn() ? listed().filter((product) => product.who !== "subscribers" || subscribes(key)).flatMap((product) => product.media).find((m) => m.id === id) : undefined),
    forFollowers: () => shopFor((who) => who !== "subscribers"),
    forSubscribers: () => shopFor((who) => who === "subscribers"),
    forPerson: (key) => shopFor((who) => who !== "subscribers" || subscribes(key)),
    hasForSubscribers: () => isOn() && listed().some((product) => product.who === "subscribers"),
    answer(key, call) {
      if (call.ask === "shop-pay") return sell(key, call);
      if (call.ask === "shop-drop") return giveUp(key, call.order);
      if (call.ask === "shop-here") return Promise.resolve({ ok: true });
      return Promise.resolve(hear(key, call));
    },
    met: (key) => { if (store.has()) deliver(key).catch(() => {}); },
    waits: (key) => store.owes(key, Date.now() - HELD - MINUTE),
    web(address) {
      if (!isOn() || !data.shop.db) return null;
      return drawShop({ address, colour: data.shop.colour, name: data.shop.details.name, details: data.shop.details, currency: data.shop.currency, rates: data.shop.rates, products: listed().filter((product) => product.who === "anyone").map(carried), photo: data.photoType ? { id: data.photoId, type: data.photoType, from: join(folder, "photo") } : null, cover: data.coverType ? { id: data.coverId, type: data.coverType, from: join(folder, "cover") } : null, mediaDir, bind: { db: data.shop.db, secrets: { STRIPE_KEY: data.shop.key, OWNER: data.shop.owner } } });
    },
    up(address) {
      if (!data.shop?.on) return;
      Object.assign(data.shop, { live: true, address });
      delete data.shop.pushed;
      save();
      inTurn(push).catch(() => {});
    },
    joinCloud(made) { cloud = made; },
    isOpen: () => data.shop?.on === true,
    hasKey: () => Boolean(data.shop?.key),
    unsent: () => store.unsent().map((order) => ({ text: `Send order ${orderNumber(order.id)} to ${person(order)}`, url: null })),
    end: () => inTurn(async () => { if (!(await end())) refuse(502, "Someone is paying now. Try again in a minute."); }),
    database: () => data.shop?.db ?? null,
    closed() { if (data.shop) for (const mark of ["db", "base", "owner", "key", "address"]) delete data.shop[mark]; },
    read: { products: () => products, order: (id) => readOrder(id, false), orders: (ask) => store.orders(ask).map((order) => ({ ...brief(order), key: order.who })), isOn, currency: () => data.pay?.currency ?? data.shop?.currency },
    view() {
      const shop = data.shop, newest = shop ? store.newest() : 0;
      return {
        moves, baskets: Object.fromEntries(store.keptUnder("basket ")), paying: paying(), bought: store.held("bought"), boughtNew: store.unreadIn("bought"),
        mine: shop || products.length || data.pay ? {
          on: shop?.on === true, live: Boolean(shop?.on && shop.live && shop.pushed), web: shop?.web !== false, colour: shop?.colour ?? RED, ownColour: Boolean(shop?.colour), details: shop?.details ?? {}, rates: shop?.rates ?? [], hasKey: Boolean(shop?.key), missing: missing(), keep: shop?.keep ?? 90, trouble, address: shop?.on && shop.address ? `${shop.address}/shop/` : null,
          currency: data.pay?.currency ?? shop?.currency ?? null, backup: newest > 0 && Date.now() - (shop?.backed ?? 0) > BACKUP_OLD && newest > (shop?.backed ?? 0), sold: store.held("sold"), unread: store.unreadIn("sold"),
          products: products.map(({ id, at, name, text, delivery, who, on, media, options }) => ({ id, at, name, text, delivery, who, on: on === true, media, options: options.map(({ id: option, label, amount, room, gone }) => ({ id: option, label, amount, room, ...(gone && { gone: true }) })) })),
        } : null,
      };
    },
    start() {
      store.dropStale(Date.now() - 7 * DAY);
      soon = setInterval(() => { watch().catch(() => {}); if (data.shop?.on && data.shop.live && !data.shop.pushed) inTurn(push).catch(() => {}); if (store.has()) deliver().catch(() => {}); }, shopSoon).unref();
      minute = setInterval(() => inTurn(sweep).catch(() => {}), shopMinute).unref();
      setTimeout(() => inTurn(sweep).catch(() => {}), 1000).unref();
    },
    async stop() { stopped = true; clearInterval(soon); clearInterval(minute); await working.catch(() => {}); store.close(); },
  };
}

export function tidyShop(given, { flat, clip, isId, tidyMedia, mediaEach }) {
  if (!given || typeof given !== "object" || !Object.hasOwn(CURRENCIES, given.currency) || !Array.isArray(given.products)) return null;
  const seen = new Set(), once = (id) => isId(id) && !seen.has(id) && Boolean(seen.add(id));
  const products = given.products.slice(0, PRODUCTS).map((one) => {
    if (!one || !once(one.id) || !Number.isFinite(one.at) || !flat(one.name, NAME)) return null;
    const options = (Array.isArray(one.options) ? one.options : []).slice(0, OPTIONS).filter((option) => option && once(option.id) && tidyPrice({ amount: option.amount, currency: given.currency })).map((option) => ({ id: option.id, label: flat(option.label, LABEL), amount: option.amount, ...(option.out === true && { out: true }) }));
    if (!options.length) return null;
    return { id: one.id, at: Math.min(one.at, Date.now()), name: flat(one.name, NAME), text: clip(one.text, TEXT), delivery: flat(one.delivery, DELIVERY), who: WHO.includes(one.who) ? one.who : "anyone", media: (Array.isArray(one.media) ? one.media : []).slice(0, mediaEach).map(tidyMedia).filter((m) => m && once(m.id)), options };
  }).filter(Boolean);
  const rates = (Array.isArray(given.rates) ? given.rates : []).slice(0, RATES).filter((rate) => rate && Number.isInteger(rate.amount) && rate.amount >= 0 && rate.amount <= PRICE_MAX && Array.isArray(rate.countries)).map((rate) => ({ name: flat(rate.name, LABEL), amount: rate.amount, countries: rate.countries.filter((code) => COUNTRIES.includes(code)) }));
  return products.length ? { currency: given.currency, details: Object.fromEntries(DETAILS.map(([name, most]) => [name, clip(given.details?.[name], most)])), rates, products } : null;
}
