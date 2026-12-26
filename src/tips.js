import { randomUUID } from "node:crypto";
import { CURRENCIES, isPayPage, PRICE_MAX, tidyPrice } from "./stripe.js";

const TIPS_EACH = 10, TIPS_TOLD = 20;
export const TIP_NOTE = 200;
const NOT_TAKEN = { ok: false, closed: true };

export function takeTips({ data, stripe, inTurn, isClosed, stop, mayRead, personOf, save, show, refused, tell }) {
  data.tips ??= [];
  const place = (tip) => `tip:${tip.id}:${tip.key}`, has = (tip) => data.tips.includes(tip), drop = (tip) => { data.tips = data.tips.filter((x) => x !== tip); };
  const takesFrom = (key) => data.pay?.tips === true && mayRead(key);
  const listed = (tip) => ({ at: place(tip), key: tip.key, sale: tip, held: () => has(tip), drop: () => drop(tip), paid: () => received(tip) });
  function received(tip) {
    if (!has(tip)) return;
    drop(tip);
    const { id, key, amount, currency, note } = tip, person = personOf(key);
    if (person) {
      person.messages.push({ mine: false, id: randomUUID(), text: note, at: Date.now(), tip: { amount, currency } });
      person.tipped = [...(person.tipped ?? []), id].slice(-TIPS_TOLD);
    }
    save(); show();
    tell(key, id);
  }
  async function make(pay, tip) {
    if (!has(tip)) return NOT_TAKEN;
    if (tip.link) return { ok: true, url: tip.url };
    if (data.pay !== pay || isClosed() || !takesFrom(tip.key)) { drop(tip); return NOT_TAKEN; }
    try {
      const { id, url } = await stripe.link(pay.key, { amount: tip.amount, currency: tip.currency, title: "Tip", after: "Go back to Moonlight." }, tip.once);
      Object.assign(tip, { link: id, url, at: Date.now(), looked: Date.now() });
      delete pay.trouble;
    } catch (e) {
      drop(tip);
      refused(pay, e);
      save(); show();
      return NOT_TAKEN;
    }
    const still = takesFrom(tip.key) && data.pay === pay;
    if (!still) stop(tip);
    save(); show();
    return still ? { ok: true, url: tip.url } : NOT_TAKEN;
  }
  return {
    takesFrom,
    open: () => data.tips.map(listed),
    stop: (key) => { for (const tip of data.tips) if (!key || tip.key === key) stop(tip); },
    isPaid: (key, id) => data.people[key]?.tipped?.includes(id) === true,
    async ask(key, { tip: id, amount, currency, note }) {
      const pay = data.pay;
      if (!takesFrom(key) || isClosed() || currency !== pay.currency) return NOT_TAKEN;
      const price = tidyPrice({ amount, currency }), theirs = data.tips.filter((tip) => tip.key === key);
      if (!price || theirs.length >= TIPS_EACH || theirs.some((tip) => tip.id === id) || data.people[key].tipped?.includes(id)) return NOT_TAKEN;
      const tip = { id, key, ...price, note, once: randomUUID(), at: Date.now() };
      data.tips.push(tip);
      return inTurn(place(tip), key, () => make(pay, tip));
    },
  };
}

export function giveTips({ data, askThem, show }) {
  const giving = new Map();
  const wants = (key) => (Object.hasOwn(CURRENCIES, data.people[key]?.tips) ? data.people[key].tips : null);
  function heard(key, id) {
    const tip = giving.get(key);
    if (tip?.id !== id || tip.paid) return;
    tip.paid = true;
    show();
  }
  return {
    heard,
    forget: (key) => giving.delete(key),
    waits: (key) => giving.get(key)?.paid === false,
    view(key) {
      const currency = wants(key), tip = giving.get(key);
      return { tips: currency && { currency, least: CURRENCIES[currency], most: PRICE_MAX }, tipping: tip ? { ...tip } : null };
    },
    async give(key, amount, note) {
      const price = tidyPrice({ amount, currency: wants(key) }), id = randomUUID();
      if (!price) return null;
      const reply = await askThem(key, { ask: "tip", tip: id, ...price, note });
      if (!reply.ok || !isPayPage(reply.url)) return null;
      giving.set(key, { id, ...price, url: reply.url, paid: false });
      return reply.url;
    },
    async look(key) {
      const tip = giving.get(key);
      if (tip && !tip.paid && (await askThem(key, { ask: "tip-paid", tip: tip.id })).paid === true) heard(key, tip.id);
    },
  };
}
