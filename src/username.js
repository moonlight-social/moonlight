import { handleOf, isMeantAsHandle, isName, linkOf, readHandle, shopAt, suggestName } from "../public/handle.js";
import { setTimeout as pause } from "node:timers/promises";
import { pageGetter } from "./get-page.js";
import { pairOfKeys, sealingPub, sealingSecret } from "./holepunch.js";
import { LIST_FILE, LIST_MOST, PHOTO_MOST, readList } from "./page-list.js";
import { b64, derive, keysFrom, seal, shared, unb64, wordsKey } from "./seal.js";
import { isAuthor, tagOf } from "./signed.js";
import { siteChecker, tidySite } from "./website.js";

const SOUGHT_MAX = 10, KNOWN_MAX = 1000, CHECKS_MAX = 200, WITHIN = 20_000, DAY = 24 * 60 * 60_000, SOON = 30 * 60_000, AGAIN = 1500;
const WAITING = ["asked", "asking", "accepted", "met"];
export const asksAt = (by) => wordsKey(`username ${by}`, "username asks");
export const askKey = async (keys, pub) => derive(await shared(keys, pub), "username ask");

export async function startNames({ data, seen, author, web, websites, from, limits, tools }) {
  const { save, show, hurry, begin, dropVia, renewStamp, outline, inOrder, other, hearNote, leaveNotes, isHere, reached, onlineNow, isLinked, reading, refuse } = tools;
  const { nameEvery = DAY, nameWithin = WITHIN } = limits, get = pageGetter(from), stop = new AbortController(), check = siteChecker(websites), checks = new Map(), faces = new Map(), turns = new WeakMap(), tags = new Map();
  data.sought ??= [];
  data.known ??= {};
  const pair = pairOfKeys(await derive(unb64(data.me.secret), "share")), keys = keysFrom(sealingPub(pair.publicKey), sealingSecret(pair.secretKey)), { by } = author;
  const mine = {
    word: null, holder: true, keys, seed: "held", found: { topic: await asksAt(by), note: pair },
    get on() { return data.username.on && data.username.held.length > 0; }, get today() { return data.username.today; }, set today(today) { data.username.today = today; },
  };
  const tagFor = (key) => { if (!tags.has(key)) tags.set(key, tagOf(key)); return tags.get(key); };
  const waits = (one) => Boolean(one.pub) && data.via[one.pub] === one.keys.pub && WAITING.some((map) => data[map][one.pub]);
  data.sought = data.sought.filter(waits);
  const knownOf = (name) => (Object.hasOwn(data.known, name) ? data.known[name] : null);
  const whose = (one) => {
    if (!one.by) return null;
    if (one.by === by) return { state: "self" };
    const blocked = Object.entries(data.blocked).find(([key, person]) => person.signs === one.by || tagFor(key) === one.who);
    if (blocked) return { state: "blocked" };
    const [key, person] = Object.entries(data.people).find(([, known]) => known.signs === one.by && !known.follower) ?? [];
    if (key) return { state: isLinked(person) ? "contact" : "following", key };
    return data.sites[one.by]?.chosen ? { state: "following" } : null;
  };

  async function readPage(name) {
    let told;
    try { told = await get(linkOf(name), LIST_FILE, { most: LIST_MOST, signal: AbortSignal.any([stop.signal, AbortSignal.timeout(nameWithin)]) }); }
    catch (e) { return { state: ["gone", "lost"].includes(e.kind) ? "none" : ["moved", "large"].includes(e.kind) ? "foreign" : "away" }; }
    const list = readList(told.text, reading);
    return list?.names.includes(name) ? { state: "found", list } : { state: "foreign", by: list?.by };
  }
  async function holderOf(name) {
    let page = await readPage(name);
    if (page.state === "none") { await pause(AGAIN, null, { ref: false }); if (!stop.signal.aborted) page = await readPage(name); }
    const now = page.list?.names[0];
    if (page.state !== "found" || now === name) return { ...page, name };
    const next = await readPage(now);
    return next.state === "found" && next.list.by === page.list.by ? { ...next, name: now } : { ...page, name };
  }
  function remember(name, list, called = list.name) {
    if (knownOf(name) || list.by === by) return;
    const names = Object.keys(data.known);
    if (names.length >= KNOWN_MAX) delete data.known[names.find((one) => !Object.values(data.people).some((person) => person.named?.name === one)) ?? names[0]];
    data.known[name] = { by: list.by, called };
  }
  const trust = (one) => { data.known[one.name] = { by: one.by, called: one.said.name }; if (one.said.now !== one.name) data.known[one.said.now] = { by: one.by, called: one.said.name }; };
  const formerOf = (name, signs) => { const known = knownOf(name); return known && known.by !== signs ? known : null; };

  async function lookUp(one) {
    const turn = {};
    turns.set(one, turn);
    one.state = "looking";
    show();
    const { state, list, name: now } = await holderOf(one.name);
    if (turns.get(one) !== turn || !data.sought.includes(one) || stop.signal.aborted) return;
    if (!list) {
      if (waits(one)) one.state = "found";
      else { one.state = state === "away" ? "away" : "none"; for (const part of ["by", "who", "pub", "said"]) delete one[part]; }
      return save(), show();
    }
    const twin = data.sought.find((x) => x !== one && x.by === list.by), kept = twin && waits(twin) ? twin : one;
    if (twin) data.sought = data.sought.filter((x) => x !== (kept === one ? twin : one));
    if (kept.by && kept.by !== list.by) { dropVia(kept.keys.pub); delete kept.found; delete seen[kept.pub]; }
    const { photo } = list;
    Object.assign(kept, {
      name: one.name, by: list.by, who: list.who, pub: b64(sealingPub(Buffer.from(list.by, "hex"))), state: "found",
      said: { now, names: list.names, name: list.name, text: list.text, site: list.site, asks: list.asks, shop: list.shop, follow: Boolean(list.door || list.posts.length), photo: photo?.hash ?? null },
    });
    for (const name of new Set([one.name, now])) remember(name, list);
    save(); show();
    if (!photo || faces.get(list.by)?.hash === photo.hash) return;
    const got = await get(linkOf(now), photo.path, { most: PHOTO_MOST, signal: AbortSignal.any([stop.signal, AbortSignal.timeout(nameWithin)]) }).catch(() => null);
    if (got?.hash !== photo.hash || !data.sought.includes(kept)) return;
    faces.set(list.by, { hash: photo.hash, type: photo.type, bytes: got.bytes });
    show();
  }
  const drop = (one) => { dropVia(one.keys.pub); if (one.pub) delete seen[one.pub]; faces.delete(one.by); data.sought = data.sought.filter((x) => x !== one); };

  async function hold(session) {
    const queue = inOrder(session, await session.net.lookup(mine.found.topic)).reverse();
    await Promise.all(Array.from({ length: 10 }, async () => { for (let k; (k = queue.pop()); ) await other(session, mine, k).catch(() => {}); }));
  }
  function meet(one) {
    seen[one.pub] = { name: one.said.name, text: one.said.text, at: Date.now(), open: false, stamped: true, word: null, hidden: false };
    data.via[one.pub] = one.keys.pub;
    onlineNow()?.here.add(one.pub);
  }
  async function pursue(session, one) {
    const known = whose(one);
    if (known?.state === "blocked") return;
    if (known?.key && data.met[one.pub] && (isHere(known.key) || reached(known.key))) { dropVia(one.keys.pub); return save(); }
    meet(one);
    const topic = await asksAt(one.by);
    one.found ??= { topic, note: pairOfKeys(unb64(one.seed)), key: await askKey(one.keys, one.pub) };
    if (onlineNow() !== session || !data.sought.includes(one)) return;
    session.left.set(one.keys.pub, one.found);
    renewStamp(one, topic);
    const says = outline(one);
    await Promise.all([session.net.announce(topic, one.found.note), seal(one.found.key, says).then((bytes) => session.net.leave(one.found.note, bytes))]);
    if (says.stamp && !session.stamped.has(one.keys.pub)) { session.stamped.add(one.keys.pub); leaveNotes(session, one.keys.pub); }
    await hearNote(session, one, one.pub, one.said, true).catch(() => {});
  }

  let tending = false;
  async function tend() {
    if (tending) return;
    for (const person of Object.values(data.people)) {
      const told = !person.named && person.signs && person.following ? data.sites[person.signs]?.names?.[0] : null;
      if (isName(told)) person.named = { told, next: 0 };
    }
    const person = Object.values(data.people).find((one) => one.signs && one.named?.told && !one.follower && Date.now() >= (one.named.next ?? 0));
    if (!person) return;
    tending = true;
    try {
      const { named, signs } = person, { state, list, name } = await holderOf(named.told);
      if (stop.signal.aborted || person.named !== named || person.signs !== signs) return;
      if (state === "away") named.next = Date.now() + Math.min(SOON, nameEvery);
      else if (list?.by === signs) { person.named = { told: name, name, names: list.names, site: list.site, shop: list.shop, next: Date.now() + nameEvery }; for (const one of new Set([named.told, name])) remember(one, list, person.name); }
      else {
        person.named = { told: named.told, next: Date.now() + nameEvery, ...(named.lost ? { lost: named.lost } : (named.name || named.was) && (list ? { lost: named.told } : { was: true })) };
      }
      save(); show();
    } finally { tending = false; }
  }
  const checkOf = (site, signs) => (site ? checks.get(`${site} ${signs}`) : null) ?? null;
  const aboutOf = ({ signs, named }) => ({ ...(signs && { signed: true }), ...(named?.name && { username: handleOf(named.name) }), ...(named?.lost && { lostName: handleOf(named.lost) }), ...(named?.site && { site: named.site, siteCheck: checkOf(named.site, signs) }), ...(named?.name && named.shop && { webShop: shopAt(linkOf(named.name)) }) });
  const soughtOf = (name) => data.sought.find((one) => one.name === name) ?? refuse(404, "Search for them again");
  const target = (ask) => {
    if (ask.key) { const person = data.people[ask.key]; return { site: person?.named?.site, signs: person?.signs, names: person?.named?.name ? [person.named.name] : [] }; }
    if (ask.name) { const one = soughtOf(ask.name); return { site: one.said?.site, signs: one.by, names: one.said ? [one.name, one.said.now] : [] }; }
    return { site: data.username.site, signs: by, names: data.username.held.slice(0, 1).map((one) => one.name) };
  };

  return {
    mine, aboutOf, tend, keyFor: (pub) => askKey(keys, pub),
    lookings: () => [...(mine.on ? [mine] : []), ...data.sought.filter(waits)],
    look: (session, one) => (one.holder ? hold(session) : pursue(session, one).catch(() => {})),
    asking(on) { if (on === data.username.on) return; data.username.on = on; if (!on) dropVia(keys.pub, true); hurry(); },
    kept: ({ signs, named }) => ({ ...(signs && { signs }), ...(named && { named }) }),
    tell: () => ({ username: web.nameNow() }),
    card: () => (data.username.held.length ? { names: data.username.held.map((one) => one.name), ...(data.username.site && { site: data.username.site }), asks: data.username.on, home: web.main() } : undefined),
    async signedByMe(name) { const { list, by: signs } = await readPage(name); return (list?.by ?? signs) === by; },
    heard(key, { signs, username }) {
      const person = data.people[key];
      if (!person || person.follower || !isAuthor(key, signs) || person.signs !== signs.by) return;
      const told = isName(username) ? username : "";
      if (told === (person.named?.told ?? "")) return;
      const lost = person.named?.lost;
      if (told) person.named = { told, next: 0, ...(lost && { lost }) }; else delete person.named;
      save(); show();
    },
    met(pub, person) {
      const one = data.sought.find((x) => x.pub === pub);
      if (!one || (person.signs ?? one.by) !== one.by) return;
      Object.assign(person, { signs: one.by, named: { told: one.said.now, name: one.said.now, names: one.said.names, site: one.said.site, next: Date.now() + nameEvery } });
    },
    find(text) {
      if (!isMeantAsHandle(text)) return false;
      const name = readHandle(text) ?? refuse(400, "That isn't a username"), had = data.sought.find((one) => one.name === name);
      if (had) data.sought = [had, ...data.sought.filter((one) => one !== had)];
      else {
        if (data.sought.length >= SOUGHT_MAX) drop(data.sought.findLast((one) => !waits(one)) ?? refuse(400, `Up to ${SOUGHT_MAX} usernames`));
        data.sought.unshift(begin({ word: null, name }));
      }
      lookUp(data.sought[0]).catch(() => {});
      return true;
    },
    async act(action, ask, { follow, askCloud }) {
      if (action === "username-reserve") {
        if (!data.username.held.some((one) => one.name === readHandle(`@${ask.name}`)) && ask.sure !== true) {
          const name = readHandle(`@${ask.name}`), page = name && (await readPage(name));
          if (page?.state === "found" && page.list.by !== by) return { looks: "taken" };
        }
        const first = !data.username.held.length;
        await askCloud(web.reserve(ask));
        if (first) data.username.on = true;
        hurry();
      } else if (action === "username-give-up") { await askCloud(web.giveUp(ask)); if (!data.username.held.length) this.asking(false); }
      else if (action === "username-save") {
        const said = String(ask.site ?? "").trim(), site = said ? tidySite(said) : "";
        if (site === null) refuse(400, "Use a whole website, such as rowan.example");
        Object.assign(data.username, { site, shown: ask.shown !== false });
      } else if (action === "username-on") {
        if (ask.on === true && !data.username.held.length) refuse(400, "Register a username first");
        this.asking(ask.on === true);
      } else if (action === "username-drop") { const one = data.sought.find((x) => x.name === ask.name); if (one) drop(one); hurry(); }
      else if (action === "username-ask") {
        const one = soughtOf(ask.name), known = whose(one)?.state;
        if (one.state !== "found" || !one.said.asks || ["self", "blocked", "contact"].includes(known)) refuse(404, "They aren't taking requests");
        if (!onlineNow()?.net) refuse(404, "Moonlight is still going online");
        trust(one);
        meet(one);
        if (!waits(one)) data.asked[one.pub] = true;
        hurry();
      } else if (action === "username-follow") {
        const one = soughtOf(ask.name);
        if (one.state !== "found") refuse(404, "Search for them again");
        const told = await follow(linkOf(one.said.now), one.by);
        trust(one);
        return told;
      } else if (action === "username-picture") return faces.get(soughtOf(ask.name).by) ?? refuse(404, "No photo");
      else if (action === "username-check") {
        const { site, signs, names } = target(ask), at = `${site} ${signs}`;
        if (!site || !names?.length) refuse(404, "No website to check");
        if (checks.get(at)?.state === "checking") return null;
        checks.set(at, { state: "checking" });
        show();
        checks.set(at, { ...(await check(site, names)), at: Date.now() });
        if (checks.size > CHECKS_MAX) checks.delete(checks.keys().next().value);
      } else refuse(404, "No such action");
      return null;
    },
    view: () => {
      const { held, site, shown } = data.username, [now, ...kept] = held;
      return {
        username: { name: now?.name ?? "", handle: handleOf(now?.name), link: now ? now.address : "", ...(now && web.stateOf(now)), on: mine.on, shown, site, siteCheck: checkOf(site, by), kept: kept.map((one) => ({ name: one.name, ...web.stateOf(one) })), suggested: suggestName(data.name), hasToken: web.hasToken() },
        sought: data.sought.map((one) => {
          const known = whose(one), { said } = one, former = said && !["self", "contact"].includes(known?.state) ? formerOf(one.name, one.by) ?? formerOf(said.now, one.by) : null;
          return {
            name: one.name, state: one.state === "found" ? known?.state ?? "found" : one.state, ...(known?.key && { key: known.key }),
            ...(said && known?.state !== "blocked" && { now: said.now, called: said.name, text: said.text, site: said.site, siteCheck: checkOf(said.site, one.by), asks: said.asks, ...(said.shop && { webShop: shopAt(linkOf(said.now)) }), follow: said.follow, waits: waits(one), face: faces.get(one.by)?.hash ?? null }),
            ...(former && { former: former.called, formerKey: Object.entries(data.people).find(([, person]) => person.signs === former.by)?.[0] ?? null }),
          };
        }),
      };
    },
    async stop() { stop.abort(); },
  };
}
