import { randomUUID } from "node:crypto";
import { CURRENCIES, isCustomerPage, isPayPage, isTestPage, PRICE_MAX, StripeTrouble, tidyPrice } from "./stripe.js";

const DAY = 86_400_000, GRACE = 3 * DAY, SETTLES = 3 * 3_600_000, A_RUN = 100, WHEN_HERE = 3_600_000, WHEN_ASKED = 15_000, AFTER_TROUBLE = 60_000, LOOKED_LATELY = 5_000, WAITS_FOR = 15 * 60_000;
const REFUSED = [400, 401, 403, 404], GONE = [400, 404], STATES = ["active", "ending", "late", "held"];
const NOT_OPEN = { ok: false, closed: true };

export function readAnswer({ status, began, start, end, cancelAt, endedAt, reason }, paidBefore, now) {
  if (status === "active" || status === "trialing") {
    const paid = start <= began + 60_000 || now - start >= SETTLES || paidBefore >= end ? end : start;
    const ends = Math.min(cancelAt ?? Infinity, paid + GRACE);
    return { state: cancelAt && cancelAt <= end ? "ending" : "active", paid, ends, renews: end };
  }
  if (status === "canceled") {
    const stopped = endedAt ?? now, paid = Math.min(paidBefore, end);
    return { state: "over", paid, ends: reason === "payment_failed" ? start + GRACE : reason === "payment_disputed" ? stopped : Math.max(paid, stopped) };
  }
  if (status === "past_due" || status === "unpaid" || status === "paused") return { state: "late", paid: start, ends: Math.min(cancelAt ?? Infinity, start + GRACE) };
  return { state: status === "incomplete" ? "late" : "over", paid: 0, ends: 0 };
}

export function takeSubscriptions({ data, stripe, inTurn, isClosed, stop, close, mayRead, save, show, refused, opened, ended, told }) {
  data.subscriptions ??= [];
  data.subscribing ??= [];
  let watching = false, setting = false;
  const place = (key) => `subscription:${key}`, has = (sale) => data.subscribing.includes(sale), drop = (sale) => { data.subscribing = data.subscribing.filter((x) => x !== sale); };
  const offer = () => (data.pay?.monthly?.on ? data.pay.monthly : null);
  const isOpen = (sub, now = Date.now()) => now < sub.ends || (sub.state !== "over" && sub.checked < sub.ends && Boolean(data.pay));
  const mine = (key) => data.subscriptions.filter((sub) => sub.key === key), reads = (key) => mine(key).some((sub) => sub.open && isOpen(sub)), held = (key) => mine(key).some((sub) => sub.open);
  const listed = (sale) => ({ at: place(sale.key), key: sale.key, sale, held: () => has(sale), drop: () => drop(sale), paid: (session) => received(sale, session) });

  function received(sale, session) {
    if (!has(sale)) return;
    drop(sale);
    for (const other of data.subscribing) if (other.key === sale.key && !other.off) stop(other);
    const { key, amount, currency } = sale, id = session.subscription;
    if (typeof id !== "string" || data.subscriptions.some((sub) => sub.id === id)) return void save();
    const now = Date.now(), sub = { key, id, amount, currency, page: data.pay?.monthly?.page, state: "active", paid: now, renews: now, ends: now + GRACE, checked: 0, tried: 0, open: false };
    data.subscriptions.push(sub);
    save();
    check(sub).catch(() => {}).then(settle);
  }

  async function check(sub) {
    const pay = data.pay;
    if (!pay || isClosed()) return;
    let answer;
    sub.tried = Date.now();
    try { answer = await stripe.subscription(pay.key, sub.id); }
    catch (e) {
      if (!(e instanceof StripeTrouble)) throw e;
      if (data.pay !== pay || !REFUSED.includes(e.status)) return;
      refused(pay, e);
      Object.assign(sub, { checked: Date.now(), lost: true });
      return;
    }
    if (data.pay !== pay || !data.subscriptions.includes(sub)) return;
    const now = Date.now();
    Object.assign(sub, readAnswer(answer, sub.paid, now), { checked: now });
    delete sub.lost;
    delete sub.asked;
    delete pay.trouble;
  }

  function settle() {
    const now = Date.now(), before = new Set(data.subscriptions.filter((sub) => sub.open).map((sub) => sub.key));
    let any = false;
    for (const sub of data.subscriptions) {
      const open = isOpen(sub, now), seen = JSON.stringify([open, sub.state, sub.ends]);
      if (sub.open !== open || sub.said !== seen) { Object.assign(sub, { open, said: seen }); any = true; told(sub.key); }
    }
    const kept = data.subscriptions.filter((sub) => sub.open || sub.state !== "over");
    if (kept.length !== data.subscriptions.length) { data.subscriptions = kept; any = true; }
    if (!any) return;
    const after = new Set(data.subscriptions.filter((sub) => sub.open).map((sub) => sub.key));
    save();
    show();
    const lapsed = [...before].filter((key) => !after.has(key)), joined = [...after].filter((key) => !before.has(key));
    if (lapsed.length) ended(lapsed);
    if (joined.length) opened(joined);
  }

  function isDue(sub, now) {
    if (now - sub.tried < (sub.checked >= sub.tried ? WHEN_ASKED : AFTER_TROUBLE)) return false;
    return sub.asked === true || now - sub.checked >= DAY || (now >= sub.ends && sub.checked < sub.ends);
  }
  async function watch() {
    if (watching || isClosed()) return;
    watching = true;
    try {
      settle();
      const now = Date.now(), due = data.pay ? data.subscriptions.filter((sub) => isDue(sub, now)).sort((a, b) => a.checked - b.checked).slice(0, A_RUN) : [];
      for (const sub of due) await check(sub);
      if (due.length) save();
      settle();
    } finally { watching = false; }
  }

  async function sell(key) {
    const pay = data.pay, monthly = offer();
    if (!monthly || isClosed() || !mayRead(key)) return NOT_OPEN;
    for (const sub of mine(key)) if (Date.now() - sub.tried >= WHEN_ASKED) await check(sub);
    settle();
    if (mine(key).some((sub) => sub.state !== "over" && !sub.lost)) return { ok: true, running: true };
    for (const old of data.subscribing.filter((x) => x.key === key && x.link && x.price !== monthly.price)) {
      if (old.off && Date.now() - old.looked < LOOKED_LATELY) continue;
      try { if (await close.off(pay, listed(old))) return { ok: true, running: true }; }
      catch (e) { if (!GONE.includes(e.status)) { refused(pay, e); return NOT_OPEN; } drop(old); }
    }
    let sale = data.subscribing.find((x) => x.key === key && x.price === monthly.price);
    if (sale?.link && !sale.off && Date.now() - sale.looked < LOOKED_LATELY) return { ok: true, url: sale.url };
    try {
      if (sale?.link) {
        if (await close.look(pay, listed(sale))) return { ok: true, running: true };
        if (sale.off) { await stripe.turn(pay.key, sale.link, true); sale.off = 0; }
      }
      if (!sale) data.subscribing.push(sale = { key, price: monthly.price, amount: monthly.amount, currency: pay.currency, once: randomUUID() });
      if (!sale.link) {
        const { id, url } = await stripe.link(pay.key, { price: sale.price, after: "Go back to Moonlight." }, sale.once);
        Object.assign(sale, { link: id, url, looked: Date.now() });
      }
      sale.at = Date.now();
      delete pay.trouble;
    } catch (e) {
      if (sale && !sale.link) drop(sale);
      refused(pay, e);
      save(); show();
      return NOT_OPEN;
    }
    const still = mayRead(key) && data.pay === pay && offer()?.price === sale.price;
    if (!still) stop(sale);
    save(); show();
    return still ? { ok: true, url: sale.url } : NOT_OPEN;
  }

  return {
    reads, held, watch, settle,
    open: () => data.subscribing.map(listed),
    stop: (key) => { for (const sale of data.subscribing) if (!key || sale.key === key) stop(sale); },
    ask: (key) => inTurn(place(key), key, () => sell(key)),
    lookAgain(key, every = WHEN_ASKED) { for (const sub of mine(key)) if (Date.now() - sub.checked > every) sub.asked = true; if (mine(key).some((sub) => sub.asked)) watch().catch(() => {}); },
    arrived(key) { this.lookAgain(key, WHEN_HERE); },
    taken: () => new Set(data.subscriptions.filter((sub) => isOpen(sub)).map((sub) => sub.key)).size,
    running: () => data.subscriptions.filter((sub) => sub.state !== "over").length,
    async endAll() {
      const pay = data.pay;
      let left = 0;
      for (const sub of data.subscriptions.filter((one) => one.state !== "over")) {
        try {
          if (!pay) throw new StripeTrouble(401, "");
          if ((await stripe.subscription(pay.key, sub.id)).status !== "canceled") await stripe.cancel(pay.key, sub.id);
        } catch (e) {
          if ([401, 403].includes(e.status)) { left++; continue; }
          if (!GONE.includes(e.status)) throw e;
        }
        Object.assign(sub, { state: "over", ends: Math.min(sub.ends, Date.now()) });
        save();
      }
      return left;
    },
    canPost: () => Boolean(offer()) || data.subscriptions.some((sub) => isOpen(sub)),
    view: () => (data.pay?.monthly ? { on: data.pay.monthly.on === true, amount: data.pay.monthly.amount, page: data.pay.monthly.page } : null),
    hello(key) {
      const monthly = mayRead(key) ? offer() : null, now = Date.now(), best = mine(key).sort((a, b) => b.ends - a.ends)[0];
      return {
        ...(monthly && { monthly: { amount: monthly.amount, currency: data.pay.currency } }),
        ...(best && { subscription: { state: !isOpen(best, now) || !mayRead(key) ? "held" : best.state === "over" ? "ending" : best.state, until: best.state === "active" ? best.renews : best.ends, amount: best.amount, currency: best.currency, page: best.page } }),
      };
    },
    async set({ on, amount, page }) {
      const pay = data.pay;
      if (!pay) throw new StripeTrouble(400, "Add your Stripe key in Settings first");
      if (on !== true) { if (pay.monthly) pay.monthly.on = false; this.stop(); return; }
      const price = tidyPrice({ amount, currency: pay.currency });
      if (!price) throw new StripeTrouble(400, `Set a price from ${(CURRENCIES[pay.currency] / 100).toFixed(2)} to ${PRICE_MAX / 100}`);
      if (!isCustomerPage(page)) throw new StripeTrouble(400, "Add your Stripe customer page link");
      if (isTestPage(page) !== pay.test) throw new StripeTrouble(400, pay.test ? "Use your test customer page link" : "Use your live customer page link");
      if (setting) throw new StripeTrouble(409, "Still saving");
      setting = true;
      try {
        pay.needs = await stripe.needs(pay.key);
        if (pay.needs.length) throw new StripeTrouble(400, `That key needs ${pay.needs.join(", ")}`);
        const was = pay.monthly, same = was?.price && was.amount === price.amount;
        const product = was?.product ?? (await stripe.product(pay.key, "Monthly subscription")), made = same ? was.price : await stripe.monthly(pay.key, { ...price, product });
        if (data.pay !== pay) throw new StripeTrouble(409, "Stripe key changed");
        pay.monthly = { on: true, amount: price.amount, product, price: made, page };
        for (const sub of data.subscriptions) if (!sub.lost) { sub.page = page; delete sub.said; }
        if (was?.price && !same) { for (const sale of data.subscribing) if (sale.price !== made) stop(sale); await stripe.retire(pay.key, was.price).catch(() => {}); }
      } finally { setting = false; save(); }
      settle();
    },
  };
}

const tidySubscription = (from) => {
  const price = tidyPrice(from);
  return price && STATES.includes(from.state) && Number.isFinite(from.until) ? { ...price, state: from.state, until: from.until, page: isCustomerPage(from.page) ? from.page : null } : null;
};

export function holdSubscriptions({ data, askThem, show }) {
  const paying = new Map();
  const reads = (person, now = Date.now()) => {
    const sub = person?.subscription;
    return Boolean(sub) && sub.state !== "held" && (sub.state === "active" || now < sub.until);
  };
  return {
    reads,
    heard(key, { monthly, subscription }) {
      const person = data.people[key], price = person.shares ? tidyPrice(monthly) : null, mine = tidySubscription(subscription);
      if (price) person.monthly = price; else delete person.monthly;
      if (mine) person.subscription = mine; else delete person.subscription;
      if (mine && reads(person)) { const now = paying.get(key); if (now) now.paid = true; }
    },
    waits: (key) => { const now = paying.get(key); return Boolean(now) && !now.paid && Date.now() - now.at < WAITS_FOR; },
    forget: (key) => paying.delete(key),
    view(key) {
      const { monthly } = data.people[key], now = paying.get(key);
      return { monthly: monthly ?? null, subscribing: now ? { url: now.url, paid: now.paid } : null };
    },
    async ask(key) {
      if (!data.people[key]?.monthly) return null;
      const reply = await askThem(key, { ask: "subscribe" });
      if (reply.ok && reply.running === true) return { running: true };
      if (!reply.ok || !isPayPage(reply.url)) return null;
      paying.set(key, { url: reply.url, at: Date.now(), paid: false });
      show();
      return { url: reply.url };
    },
  };
}
