import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const DAY = 86_400_000, DAYS = 14, PICKS = 20, RECENT = 3, SHOWN = 50, LATER = 30_000, COUNTED = 1000, KNOWN = 10_000;
const dayOf = (at) => Math.floor(at / DAY);
const addTo = (days, ms, at) => {
  days[dayOf(at)] = Math.round((days[dayOf(at)] ?? 0) + ms / 1000);
  for (const day of Object.keys(days)) if (Number(day) <= dayOf(at) - DAYS) delete days[day];
};
export const total = (days, at) => Object.entries(days).reduce((sum, [day, seconds]) => sum + (Number(day) > dayOf(at) - DAYS ? seconds : 0), 0);

export function followerBook(file) {
  const all = new Map(existsSync(file) ? Object.entries(JSON.parse(readFileSync(file))) : []), helpers = new Set(), barred = new Set();
  for (const [key, one] of all) { if (one.helps) helpers.add(key); if (one.withheld) barred.add(key); }
  let timer = null, newest = null, since = null;
  const save = () => {
    clearTimeout(timer);
    timer = null;
    writeFileSync(`${file}.new`, JSON.stringify(Object.fromEntries(all)), { mode: 0o600 });
    renameSync(`${file}.new`, file);
  };
  const book = {
    get: (key) => all.get(key),
    has: (key) => all.has(key),
    size: () => all.size,
    entries: () => all.entries(),
    add(key, one) { all.set(key, { days: {}, ...one }); if (one.withheld) barred.add(key); newest = since = null; save(); },
    drop(key) { helpers.delete(key); barred.delete(key); newest = since = null; if (all.delete(key)) save(); },
    save,
    withheld: () => barred.size,
    withhold(key, on) {
      const one = all.get(key);
      if (barred.has(key) === on) return false;
      if (on) { one.withheld = true; barred.add(key); } else { delete one.withheld; barred.delete(key); }
      save();
      return true;
    },
    saveLater() { timer ??= setTimeout(save, LATER).unref(); },
    stop() { if (timer) save(); },
    helps(key, on) {
      const one = all.get(key);
      if (Boolean(one.helps) === on) return false;
      if (on) { one.helps = true; helpers.add(key); } else { delete one.helps; delete one.picks; helpers.delete(key); }
      book.saveLater();
      return true;
    },
    online(key, ms, at = Date.now()) { addTo((all.get(key).days ??= {}), ms, at); book.saveLater(); },
    picked(key, held) { const one = all.get(key); one.picks = `${one.picks ?? ""}${held ? 1 : 0}`.slice(-PICKS); book.saveLater(); },
    counts(key) { const one = all.get(key); return Boolean(one?.helps && !one.withheld && one.picks?.slice(-RECENT).includes("1")); },
    supporters(watched, at = Date.now()) {
      const most = Math.max(1, total(watched, at));
      return [...helpers].filter(book.counts).map((key) => {
        const { name, days, picks } = all.get(key);
        return { key, name, online: Math.min(1, total(days ?? {}, at) / most), held: [...picks].filter((pick) => pick === "1").length / picks.length };
      }).sort((a, b) => b.online - a.online || b.held - a.held);
    },
    newest: () => (newest ??= [...all.keys()].slice(-SHOWN).reverse()),
    recent: () => [...all.keys()].slice(-KNOWN),
    joined(after) {
      if (since?.after === after) return since.keys;
      const keys = [...all.keys()].slice(-COUNTED).filter((key) => all.get(key).at > after).reverse();
      since = { after, keys };
      return keys;
    },
    find(query, from) {
      const words = query.trim().toLowerCase(), found = [];
      let skipped = 0;
      for (const key of [...all.keys()].reverse()) {
        if (words && !(all.get(key).name ?? "").toLowerCase().includes(words)) continue;
        if (skipped++ < from) continue;
        if (found.length === SHOWN) return { found, more: true };
        found.push(key);
      }
      return { found, more: false };
    },
  };
  return book;
}
export const addOnline = (watched, ms, at = Date.now()) => addTo(watched, ms, at);

export function dealPlaces({ most, turn, supporters, visitors, old, now = Date.now() }) {
  const here = supporters.filter(({ key }) => visitors.has(key)).map(({ key }) => key), chosen = new Set(here);
  const inTurn = (one) => Boolean(one.since) && now - one.since < turn;
  const rank = ([, one]) => (one.helps ? 0 : one.lacks ? (inTurn(one) ? 1 : 2) : one.since ? 3 : 4);
  const others = [...visitors].filter(([key]) => !chosen.has(key)).sort((a, b) => rank(a) - rank(b) || (a[1].since || a[1].ended || 0) - (b[1].since || b[1].ended || 0));
  const spare = others.length || old.length ? Math.min(Math.floor(most / 5), others.length + old.length) : 0;
  const first = here.slice(0, Math.max(0, most - spare)), rest = most - first.length;
  const oldTurns = Math.min(old.length, others.length ? Math.floor(rest / 2) : rest);
  return { direct: new Set([...first, ...others.slice(0, rest - oldTurns).map(([key]) => key)]), old: new Set(old.slice(0, oldTurns)) };
}
