import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { PAGE_FILE_MAX } from "./cloudflare.js";
import { pageGetter, PageTrouble, tidyAddress } from "./get-page.js";
import { handleOf, readHandle } from "../public/handle.js";
import { followThrough } from "./page-door.js";
import { asPost, joinPosts, LIST_FILE, LIST_MOST, PHOTO_MOST, readList } from "./page-list.js";
import { isAuthor, isHex, tagOf } from "./signed.js";

const EVERY = 30 * 60_000, SETTLES = 45_000, CARRIED = 6, HELD_MOST = 200_000_000, SITES_MOST = 200, LOST_AFTER = 2, AT_ONCE = 4, ASK_FIRST = 3000, ASK_SLOWEST = 5 * 60_000, FILE_TRIES = 3;
const SAYS = { gone: "There's no Moonlight page there", lost: "There's no page at that address", away: "That page didn't answer. Try again.", moved: "There's no Moonlight page there", large: "That page can't be read", near: "That isn't a web address" };

export function startReader({ folder, data, limits, from, author, tools, flock, save, show, makeRoom, isHere, isUp, keptFile, hasRoom, tidyName, signed, stamps, refuse, followNow }) {
  const { pageEvery = EVERY, pageSettles = SETTLES } = limits, get = pageGetter(from), dir = join(folder, "pages"), reading = new Map(), tags = new Map(), due = new Map(), asks = new Map(), stop = new AbortController();
  data.sites ??= {};
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const home = (site) => join(dir, site.by), fileOf = (site, id) => join(home(site), id);
  const siteOf = (key) => (Object.hasOwn(data.sites, key) ? data.sites[key] : null) ?? Object.values(data.sites).find((site) => site.key === key);
  const tagFor = (key) => { if (!tags.has(key)) tags.set(key, tagOf(key)); return tags.get(key); };
  const isContact = (key) => Boolean(data.people[key]) && !data.people[key].follower && !data.people[key].left;
  const listOf = (site) => (site.posts && !site.off ? site : null);
  const still = (site) => data.sites[site.by] === site && !stop.signal.aborted;
  const spread = () => pageEvery * (0.8 + Math.random() * 0.4);

  function remove(site) {
    if (data.sites[site.by] !== site) return;
    delete data.sites[site.by];
    for (const map of [due, asks]) map.delete(site.by);
    rmSync(home(site), { recursive: true, force: true });
  }
  function clean(site) {
    const wanted = new Set([...(site.photo ? ["photo"] : []), ...(site.posts ?? []).flatMap((post) => post.media).filter((m) => m.have).map((m) => m.id)]);
    if (existsSync(home(site))) for (const name of readdirSync(home(site))) if (!wanted.has(name)) rmSync(join(home(site), name), { force: true });
  }
  const theirs = (site, m) => { const path = site.key && keptFile(site.key, m.id); return Boolean(path && existsSync(path) && statSync(path).size === m.size); };

  async function bring(site, address) {
    let room = HELD_MOST;
    const take = async (path, name, limit) => {
      const part = join(home(site), `${name}.part`);
      try {
        const got = await get(address, path, { ...limit, to: part, signal: stop.signal });
        if (!still(site) || got.hash !== limit.hash || (limit.exactly && got.size !== limit.exactly)) return false;
        renameSync(part, join(home(site), name));
        return true;
      } catch { return false; } finally { rmSync(part, { force: true }); }
    };
    mkdirSync(home(site), { recursive: true, mode: 0o700 });
    if (site.photo && !site.photo.have) { const { photo } = site; if (await take(photo.path, "photo", { most: PHOTO_MOST, hash: photo.hash }) && site.photo === photo) { photo.have = true; save(); show(); } }
    if (makeRoom()) { save(); show(); }
    for (const m of site.posts.flatMap((post) => post.media)) {
      if (m.size > PAGE_FILE_MAX || (room -= m.size) < 0 || m.press) continue;
      if (m.have || theirs(site, m) || (m.tries ?? 0) >= FILE_TRIES || !hasRoom(m.size)) continue;
      const holds = () => still(site) && site.posts.some((post) => post.media.includes(m));
      if (!holds()) return;
      if (await take(m.path, m.id, { most: m.size, exactly: m.size, hash: m.hash }) && holds()) { if (m.press) rmSync(fileOf(site, m.id), { force: true }); else m.have = true; } else m.tries = (m.tries ?? 0) + 1;
      save(); show();
    }
  }
  function keep(site, list) {
    if (list.by !== site.by || list.who !== site.who) throw new PageTrouble("another");
    if (list.rev < (site.rev ?? 0)) throw new PageTrouble("older");
    delete site.off; delete site.lost;
    if (list.rev === site.rev && site.posts) return;
    const had = new Map((site.posts ?? []).flatMap((post) => post.media).map((m) => [`${m.id} ${m.hash}`, m]));
    for (const m of list.posts.flatMap((post) => post.media)) for (const mark of ["have", "press"]) if (had.get(`${m.id} ${m.hash}`)?.[mark]) m[mark] = true;
    if (list.photo && site.photo?.have && site.photo.hash === list.photo.hash) list.photo.have = true;
    Object.assign(site, list);
    clean(site);
  }
  function lose(site) {
    if (!isUp()) return;
    site.lost = (site.lost ?? 0) + 1;
    if (site.lost < LOST_AFTER) return void due.set(site.by, Date.now() + spread() / 6);
    site.off = true;
    delete site.posts;
    clean(site);
  }
  async function fetchList(address) {
    const list = readList((await get(address, LIST_FILE, { most: LIST_MOST, signal: stop.signal })).text, tools);
    if (!list) throw new PageTrouble("altered");
    return list;
  }
  function read(site) {
    if (!reading.has(site.by)) reading.set(site.by, (async () => {
      let trouble = null;
      site.readAt = Date.now();
      due.set(site.by, Date.now() + spread());
      save();
      for (const address of [...new Set([site.told, site.address, site.home].filter(Boolean))]) {
        try {
          const list = await fetchList(address);
          if (!still(site)) return;
          keep(site, list);
          if (address !== site.told) site.address = address;
          delete site.trouble;
          save(); show();
          return void (await bring(site, address));
        } catch (e) { trouble ??= e instanceof PageTrouble ? e.kind : "away"; }
      }
      if (!still(site)) return;
      if (["gone", "lost"].includes(trouble)) lose(site);
      site.trouble = trouble;
      save(); show();
    })().finally(() => reading.delete(site.by)));
    return reading.get(site.by);
  }

  function pairUp(site, key) {
    site.key = key;
    asks.delete(site.by);
    clean(site);
  }
  async function ask(session, site) {
    const now = asks.get(site.by) ?? { wait: ASK_FIRST / 2, at: 0 };
    if (now.busy || Date.now() < now.at) return;
    now.busy = true;
    asks.set(site.by, now);
    try {
      const mayAsk = (key) => !isContact(key) && !data.blocked[key];
      const told = await followThrough(session.net, site, { me: data.me, name: data.name, isPub: flock().isPub, mayAsk, stamps });
      if (!told || !still(site)) return;
      const { key, visits } = told;
      if (data.blocked[key]) return void remove(site);
      if (!visits && data.people[key]?.signs !== site.by) return;
      const isNew = Boolean(visits) && !isContact(key);
      if (isNew) followNow(key, visits, { name: site.name, text: site.text });
      data.people[key].signs = site.by;
      signed();
      pairUp(site, key);
      if (isNew) flock().visit(key);
    } finally {
      now.wait = Math.min(ASK_SLOWEST, now.wait * 2);
      now.at = Date.now() + now.wait;
      now.busy = false;
      save(); show();
    }
  }
  const gives = (key) => { const person = data.people[key]; return (isHere(key) || flock().reached(key)) && (person.visits ? Boolean(person.feeds?.length) : person.shares === true); };
  function look(session) {
    const now = Date.now();
    session.began ??= now;
    for (const site of Object.values(data.sites)) {
      if (!site.chosen && !isContact(site.key)) { remove(site); continue; }
      if (!site.key && site.door && !site.off && session.net) ask(session, site).catch(() => {});
      if (reading.has(site.by) || reading.size >= AT_ONCE) continue;
      if (!due.has(site.by)) due.set(site.by, (site.readAt ?? 0) + spread());
      if (isContact(site.key) && (gives(site.key) || now - session.began < pageSettles)) continue;
      const late = site.key && flock().carried(site.key) ? (CARRIED - 1) * pageEvery : 0;
      if (now >= due.get(site.by) + late) read(site);
    }
  }

  async function follow(text, expected) {
    const address = tidyAddress(text);
    if (!address) refuse(400, "That isn't a web address");
    let list;
    try { list = await fetchList(address); } catch (e) { refuse(e.kind === "away" ? 502 : 400, SAYS[e.kind] ?? "That page can't be checked"); }
    if (expected && list.by !== expected) refuse(409, "Search for them again");
    if (list.by === author.by) refuse(400, "That's your own page");
    if (Object.keys(data.blocked).some((key) => tagFor(key) === list.who)) refuse(409, "Unblock them first");
    const key = Object.keys(data.people).find((one) => tagFor(one) === list.who), signs = data.people[key]?.signs, known = data.sites[list.by];
    if (signs && signs !== list.by) refuse(400, "That page can't be checked");
    if (!known && Object.keys(data.sites).length >= SITES_MOST) refuse(400, `Up to ${SITES_MOST} pages`);
    const site = (data.sites[list.by] ??= { by: list.by, who: list.who, address });
    try { keep(site, list); } catch { refuse(409, "That page can't be checked"); }
    Object.assign(site, { address, chosen: true, readAt: Date.now() });
    due.set(site.by, Date.now() + spread());
    asks.delete(site.by);
    if (key && signs) pairUp(site, key);
    save(); show();
    if (!reading.has(site.by)) reading.set(site.by, bring(site, address).catch(() => {}).finally(() => reading.delete(site.by)));
    return { key: isContact(site.key) ? site.key : site.by };
  }

  function learn(key, { signs, page }) {
    const person = data.people[key];
    if (!person || !isAuthor(key, signs) || (person.signs && person.signs !== signs.by)) return;
    if (!isContact(key)) { person.signs = signs.by; signed(); return; }
    const known = data.sites[signs.by];
    if (known && known.who !== tagFor(key)) return;
    const { by } = signs, address = tidyAddress(page), before = JSON.stringify([person.signs, data.sites[by]?.key, data.sites[by]?.told]);
    person.signs = by;
    signed();
    if (address && (known || Object.keys(data.sites).length < SITES_MOST)) {
      const site = (data.sites[by] ??= { by, who: tagOf(key), address });
      if (site.key !== key) pairUp(site, key);
      if (site.told !== address) { site.told = address; if (!site.chosen) site.address = address; delete site.readAt; due.delete(by); }
    } else if (!address && known) {
      const site = data.sites[by], over = !site.chosen || site.told === site.address;
      if (site.key !== key) pairUp(site, key);
      delete site.told;
      if (over) remove(site);
    }
    if (before !== JSON.stringify([person.signs, data.sites[by]?.key, data.sites[by]?.told])) { save(); show(); }
  }
  const ownName = (site) => { const name = readHandle(site.address); return site.names?.includes(name) ? name : null; };
  const faceIdOf = (site) => (site?.photo?.have ? site.photo.hash : undefined);
  function withoutTheirs(site) {
    const same = Object.keys(data.people).find((key) => tagFor(key) === site.who), had = new Set((data.people[same]?.posts ?? []).map((post) => post.id));
    return (listOf(site)?.posts ?? []).filter((post) => !had.has(post.id)).map(asPost);
  }
  const again = (site) => { if (!still(site) || !site.posts) return; if (reading.has(site.by)) due.set(site.by, Date.now()); else reading.set(site.by, bring(site, site.address).catch(() => {}).finally(() => reading.delete(site.by))); };
  function filesOf(site) {
    let room = HELD_MOST;
    return (site.posts ?? []).flatMap((post) => post.media.map((m) => ({ m, at: Math.min(post.at, Date.now()) }))).filter(({ m }) => m.size <= PAGE_FILE_MAX && (room -= m.size) >= 0 && (m.have || !theirs(site, m))).map(({ m, at }) => ({
      id: m.id, size: m.size, at: data.pressed[m.id] ?? at, have: m.have === true, press: m.press === true, group: `page ${site.by}`, again: () => again(site),
      rest(press) {
        if (!press) return void delete m.press;
        m.press = true;
        if (m.have) { delete m.have; rmSync(fileOf(site, m.id), { force: true }); }
      },
    }));
  }
  const mediaIn = (site, id) => site?.posts?.flatMap((post) => post.media).find((m) => m.id === id && m.have);

  for (const site of Object.values(data.sites)) if (site.key && !data.people[site.key]) delete site.key;
  for (const name of readdirSync(dir)) if (!isHex(name, 64) || !data.sites[name]) rmSync(join(dir, name), { recursive: true, force: true });
  return {
    look, follow, learn,
    postsOf(key) { const person = data.people[key], site = isContact(key) && siteOf(key); return joinPosts({ posts: person.posts, rev: person.rev, whole: person.whole }, site && listOf(site)); },
    view: () => Object.values(data.sites).filter((site) => site.chosen && !isContact(site.key)).map((site) => ({
      key: site.by, page: site.address, name: site.name || handleOf(ownName(site)), handle: handleOf(ownName(site)), text: site.text ?? "", faceId: faceIdOf(site), posts: withoutTheirs(site), off: site.off === true, asking: Boolean(site.door), messages: [], online: false,
    })),
    files: () => Object.values(data.sites).flatMap(filesOf),
    keeping: () => Object.values(data.sites).flatMap((site) => site.posts ?? []).flatMap((post) => post.media).reduce((sum, m) => sum + (m.have ? m.size : 0), 0),
    waiting(key, id) { const m = siteOf(key)?.posts?.flatMap((post) => post.media).find((one) => one.id === id && !one.have); return m && { size: m.size }; },
    file(key, id) { const site = siteOf(key), m = mediaIn(site, id); return m && { type: m.type, bytes: readFileSync(fileOf(site, id)) }; },
    faceId: (key) => faceIdOf(siteOf(key)),
    face(key) { const site = siteOf(key); return site?.photo?.have ? { type: site.photo.type, bytes: readFileSync(join(home(site), "photo")) } : null; },
    lend(key, m, to) { const site = siteOf(key), mine = mediaIn(site, m.id); if (!mine || mine.size !== m.size || !existsSync(fileOf(site, m.id))) return false; copyFileSync(fileOf(site, m.id), to); return true; },
    leave(key) { const site = Object.hasOwn(data.sites, key) && data.sites[key]; if (!site || isContact(site.key)) refuse(404, "No such page"); remove(site); },
    forget(key) { for (const site of Object.values(data.sites)) if (site.key === key || site.who === tagFor(key)) remove(site); },
    async stop() { stop.abort(); await Promise.all([...reading.values()].map((one) => one.catch(() => {}))); },
  };
}
