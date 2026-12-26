import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, existsSync, linkSync, mkdirSync, readdirSync, rmSync, renameSync } from "node:fs";
import { join } from "node:path";
import sodium from "sodium-universal";
import { pairOfKeys } from "./holepunch.js";
import { derive, unb64 } from "./seal.js";

export const LIVE_MAX = 30, GONE_SENT = 20;
const GONE_KEPT = 500, GONE_FOR = 30 * 86_400_000, HEARD_MAX = 500, HOPS_MAX = 8, SAID_MAX = 8000, BYTES_EACH = 200_000_000, SENT_BYTES = 200_000, STATES_BYTES = 500_000, ASKED_MAX = 100, AGAIN = 15_000, WRONG_MAX = 3;
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const isHex = (value, size) => typeof value === "string" && value.length === size && /^[0-9a-f]+$/.test(value);
const isVersion = (value) => Number.isSafeInteger(value) && value > 0;
const wordsOf = (said, text) => Buffer.from(`moonlight share ${said.length}\n${said}\n${text}`);
const claimOf = (key) => Buffer.from(`moonlight author ${key}`);
const tagOf = (key) => createHash("sha256").update(claimOf(key)).digest("base64url");
const placeOf = ({ by, id }) => `${by}:${id}`;
const isSigned = (sign, words, by) => sodium.crypto_sign_verify_detached(Buffer.from(sign, "hex"), words, Buffer.from(by, "hex"));
const sumOf = async (path) => { const sum = createHash("sha256"); for await (const part of createReadStream(path)) sum.update(part); return sum.digest("hex"); };
export const sharedFile = (hash) => `s-${hash}`;

export async function startShares({ folder, data, tools, save, show, tell, isHere, askThem, bringFile, keptFile, ownFile, hasRoom, refetch, refuse }) {
  const { flat, isId, tidyPrice, tidyPreview, kindOf, mediaTypes, mediaMax, mediaEach, titleMax, textMax, kinds } = tools;
  const mine = pairOfKeys(await derive(unb64(data.me.secret), "share")), me = hex(mine.publicKey), myTag = tagOf(data.me.pub), dir = join(folder, "shared");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  data.passing = { last: false, mine: [], gone: [], barred: {}, ...data.passing };
  const passing = data.passing, known = new WeakMap(), tags = new Map(), fileOf = (hash) => join(dir, hash);
  const held = new Set(readdirSync(dir).filter((name) => isHex(name, 64))), loading = new Set();
  let seen = null;
  const tag = (key) => { if (!tags.has(key)) tags.set(key, tagOf(key)); return tags.get(key); };
  const stale = () => { seen = null; };

  function sign(words) {
    const signed = Buffer.alloc(sodium.crypto_sign_BYTES);
    sodium.crypto_sign_detached(signed, words, mine.secretKey);
    return hex(signed);
  }
  function tidy(said, text) {
    const { by, who, id, rev, at, name, gone, price, title, kind, preview, media, edited } = JSON.parse(said);
    if (!isHex(by, 64) || typeof who !== "string" || who.length !== 43 || !isId(id) || !isVersion(rev)) return null;
    if (gone === true) return text ? null : { by, who, id, rev, gone: true };
    const head = { by, who, id, rev, at, name: flat(name, 40) };
    if (!Number.isFinite(at)) return null;
    if (price !== undefined) {
      const cost = tidyPrice(price), called = flat(title, titleMax);
      return cost && called && kinds.includes(kind) && !text && media === undefined ? { ...head, locked: true, price: cost, title: called, kind, preview: tidyPreview(preview), text: "", media: [] } : null;
    }
    if (!Array.isArray(media) || media.length > mediaEach || !(text.trim() || media.length)) return null;
    if (!media.every((m) => m && isHex(m.hash, 64) && mediaTypes.includes(m.type) && Number.isInteger(m.size) && m.size > 0 && m.size <= mediaMax)) return null;
    return { ...head, text, media: media.map(({ hash, type, size }) => ({ hash, type, size })), ...(edited === true && { edited: true }) };
  }
  function facts(pass) {
    if (!known.has(pass)) known.set(pass, tidy(pass.said, pass.text));
    return known.get(pass);
  }
  function read(raw) {
    try {
      if (typeof raw?.said !== "string" || raw.said.length > SAID_MAX || typeof raw.text !== "string" || raw.text.length > textMax || !isHex(raw.sign, 128)) return null;
      const pass = { said: raw.said, text: raw.text, sign: raw.sign }, told = facts(pass);
      return told && isSigned(pass.sign, wordsOf(pass.said, pass.text), told.by) ? pass : null;
    } catch { return null; }
  }

  const signed = (body, text) => { const said = JSON.stringify(body); return { said, text, sign: sign(wordsOf(said, text)) }; };
  const isLive = (post) => Boolean(post?.pass && !facts(post.pass)?.gone);
  function write(post, on) {
    const before = post.pass && facts(post.pass);
    if (!on && (!before || before.gone)) return false;
    const text = on && !post.price ? post.text : "", head = { by: me, who: myTag, id: post.id };
    const body = !on ? { gone: true } : { at: post.at, name: data.name, ...(post.price ? { price: post.price, title: post.title, kind: kindOf(post), preview: post.preview ?? null } : { media: post.media.map(({ id, type, size }) => ({ hash: post.sums[id], type, size })), ...(post.edited && { edited: true }) }) };
    if (before) {
      const { rev, ...said } = JSON.parse(post.pass.said);
      if (text === post.pass.text && JSON.stringify(said) === JSON.stringify({ ...head, ...body })) return false;
    }
    post.rev = Math.max(Date.now(), (post.rev ?? 0) + 1, (before?.rev ?? 0) + 1);
    post.pass = signed({ ...head, rev: post.rev, ...body }, text);
    return true;
  }
  async function allow(post, on) {
    if (on && !post.price) {
      const sums = { ...post.sums };
      for (const m of post.media) sums[m.id] ??= await sumOf(ownFile(m.id));
      post.sums = sums;
    }
    return write(post, on);
  }
  const keepGone = (pass) => { passing.gone = [{ ...pass, goneAt: Date.now() }, ...passing.gone.filter((one) => placeOf(facts(one)) !== placeOf(facts(pass)))].slice(0, GONE_KEPT); };
  function deleted(post) {
    if (!post.pass) return;
    write(post, false);
    keepGone(post.pass);
    stale();
  }
  const stateOf = (id) => data.posts.find((post) => post.id === id)?.pass ?? passing.gone.find((one) => { const told = facts(one); return told.by === me && told.id === id; }) ?? signed({ by: me, who: myTag, id, rev: Date.now(), gone: true }, "");
  function states(have) {
    const told = [];
    let room = STATES_BYTES;
    for (const [id, rev] of Object.entries(have && typeof have === "object" ? have : {}).slice(0, ASKED_MAX)) {
      if (!isId(id) || !isVersion(rev)) continue;
      const { said, text, sign: by } = stateOf(id);
      if (facts({ said, text }).rev <= rev) continue;
      if ((room -= Buffer.byteLength(JSON.stringify({ said, text }))) < 0) break;
      told.push({ said, text, sign: by });
    }
    return told;
  }

  function horizon() {
    if (seen) return seen;
    const newest = new Map(), people = new Map(), signers = new Map(), barred = new Set([me, ...Object.keys(passing.barred)]), shut = new Set(Object.keys(data.blocked).map(tag));
    const note = (at, mark) => { const had = Math.abs(newest.get(at) ?? 0); if (Math.abs(mark) > had || mark === -had) newest.set(at, mark); };
    for (const [key, person] of Object.entries(data.people)) {
      for (const [at, mark] of Object.entries(person.heard ?? {})) note(at, mark);
      if (person.signs && !person.follower) { people.set(tag(key), person.signs); signers.set(person.signs, key); }
    }
    for (const person of Object.values(data.blocked)) if (person.signs) barred.add(person.signs);
    for (const one of passing.gone) { const told = facts(one); note(placeOf(told), -told.rev); }
    return (seen = { newest, people, signers, barred, shut });
  }
  function isHidden({ by, who }) {
    const { barred, shut, people, signers } = horizon();
    return barred.has(by) || shut.has(who) || (people.has(who) && people.get(who) !== by) || (signers.has(by) && tag(signers.get(by)) !== who);
  }
  const stands = (told) => { const mark = horizon().newest.get(placeOf(told)) ?? 0; return !told.gone && (mark > 0 ? told.rev >= mark : told.rev > -mark); };
  const sameFiles = (a, b) => JSON.stringify(a.media.map((m) => m.hash)) === JSON.stringify(b.media.map((m) => m.hash));

  const sizeOf = (told) => told.media.reduce((sum, m) => sum + m.size, 0);
  const within = (list) => { let room = BYTES_EACH; return list.filter((one) => { const size = sizeOf(facts(one)); return size <= room && ((room -= size), true); }); };
  const mayPass = (pass) => { const told = facts(pass); return stands(told) && !isHidden(told); };
  const unmark = (person, over) => { if (person?.posts?.some((post) => post.pass && over(post.pass))) person.posts = person.posts.map(({ pass, ...post }) => (pass && !over(pass) ? { ...post, pass } : post)); };

  function hear(key, pass) {
    const told = facts(pass), at = placeOf(told), person = data.people[key], before = person.heard?.[at] ?? 0;
    if (told.rev > Math.abs(before) || (told.gone && told.rev === before)) {
      const { [at]: _, ...rest } = person.heard ?? {};
      person.heard = Object.fromEntries([...Object.entries(rest), [at, told.gone ? -told.rev : told.rev]].slice(-HEARD_MAX));
      stale();
    }
    const newer = (one) => { const old = facts(one); return placeOf(old) === at && (old.rev < told.rev || (told.gone && old.rev === told.rev)); };
    const renewed = (list) => list.flatMap((one) => (!newer(one) ? [one] : told.gone ? [] : [{ ...one, ...pass }]));
    for (const other of Object.values(data.people)) if (other.relayed?.some(newer)) other.relayed = within(renewed(other.relayed));
    for (const other of Object.values(data.people)) unmark(other, newer);
    if (!passing.mine.some(newer)) return false;
    passing.mine = renewed(passing.mine).filter((one) => placeOf(facts(one)) !== at || sameFiles(facts(one), told) );
    if (told.gone) keepGone(pass);
    stale();
    return true;
  }
  function settle(mineToo) {
    clean();
    save(); show();
    if (mineToo) tell();
  }

  function take(key, raw) {
    const person = data.people[key], had = new Map((person.relayed ?? []).map((one) => [placeOf(facts(one)), one])), carried = new Map(), live = [], before = JSON.stringify([person.relayed ?? [], person.heard ?? {}]);
    let room = BYTES_EACH, mineToo = false;
    for (const one of (Array.isArray(raw) ? raw : []).slice(0, LIVE_MAX + GONE_SENT)) {
      const same = [...had.values()].find((old) => old.sign === one?.sign && old.said === one.said && old.text === one.text), pass = same ?? read(one);
      if (!pass || carried.has(placeOf(facts(pass)))) continue;
      const told = facts(pass), at = placeOf(told), old = had.get(at), hops = Number.isInteger(one.hops) && one.hops > 0 ? Math.min(one.hops, HOPS_MAX) : HOPS_MAX;
      mineToo = hear(key, pass) || mineToo;
      carried.set(at, told.gone ? 0 : hops);
      const now = stands(told) ? pass : !told.gone && old && stands(facts(old)) ? old : null;
      if (!now || isHidden(told) || live.length === LIVE_MAX) continue;
      const size = sizeOf(facts(now));
      if (size > room) continue;
      room -= size;
      live.push({ said: now.said, text: now.text, sign: now.sign, at: Math.min(Number.isFinite(one.at) ? one.at : Date.now(), old?.at ?? Infinity, Date.now()), hops });
    }
    person.relayed = live;
    const kept = passing.mine.flatMap((one) => {
      if (one.via !== key || facts(one).by === person.signs) return [one];
      const hops = carried.get(placeOf(facts(one)));
      return hops && hops < HOPS_MAX ? [{ ...one, hops: hops + 1 }] : [];
    });
    if (JSON.stringify(kept) !== JSON.stringify(passing.mine)) { passing.mine = kept; mineToo = true; }
    if (mineToo || before !== JSON.stringify([person.relayed, person.heard ?? {}])) settle(mineToo);
    bring(key);
  }
  function fromPosts(key, posts) {
    const found = new Map(), { signs } = data.people[key];
    let mineToo = false;
    for (const post of signs ? posts : []) {
      const pass = post?.share && read({ said: post.share.said, sign: post.share.sign, text: post.price ? "" : post.text }), told = pass && facts(pass);
      if (!told || told.by !== signs || told.id !== post.id) continue;
      mineToo = hear(key, pass) || mineToo;
      if (stands(told)) found.set(post.id, pass);
    }
    if (mineToo) settle(true);
    return found;
  }
  const marked = ({ pass: _, ...post }, passes) => (passes.has(post.id) ? { ...post, pass: passes.get(post.id) } : post);

  const checking = new Map();
  async function check(key) {
    if (checking.has(key)) return void checking.set(key, true);
    checking.set(key, false);
    try {
      const { signs } = data.people[key] ?? {}, have = {};
      for (const one of signs ? [...passing.mine, ...Object.values(data.people).flatMap((person) => person.relayed ?? []), ...(data.people[key].posts ?? []).flatMap((post) => post.pass ?? [])] : []) { const told = facts(one); if (told.by === signs) have[told.id] = Math.abs(horizon().newest.get(placeOf(told)) ?? told.rev); }
      const ids = Object.entries(have).slice(0, ASKED_MAX);
      if (!ids.length || !isHere(key)) return;
      const answer = await askThem(key, { ask: "shares", have: Object.fromEntries(ids) }), person = data.people[key];
      if (!answer.ok || person?.signs !== signs) return;
      if (answer.none === true) return void dropFrom(key);
      let mineToo = false, any = false;
      for (const raw of (Array.isArray(answer.shares) ? answer.shares : []).slice(0, ASKED_MAX)) {
        const pass = read(raw);
        if (!pass || facts(pass).by !== signs) continue;
        mineToo = hear(key, pass) || mineToo;
        any = true;
      }
      if (any) settle(mineToo);
    } catch {} finally { const more = checking.get(key); checking.delete(key); if (more) check(key); }
  }

  const bringing = new Set(), again = new Set(), retries = new Map(), wrong = new Map();
  const originalOf = (told) => { const key = horizon().signers.get(told.by); return key && data.people[key]?.posts?.some((post) => post.id === told.id) ? key : null; };
  const missing = (key) => (data.people[key]?.relayed ?? []).map(facts).filter((told) => !isHidden(told) && !originalOf(told)).flatMap((told) => told.media).filter((m) => !held.has(m.hash) && (wrong.get(`${key} ${m.hash}`) ?? 0) < WRONG_MAX);
  async function bring(key) {
    clearTimeout(retries.get(key));
    if (bringing.has(key)) return void again.add(key);
    bringing.add(key);
    try {
      for (const m of missing(key)) {
        if (held.has(m.hash) || loading.has(m.hash) || !hasRoom(m.size)) continue;
        const part = `${fileOf(m.hash)}.part`;
        loading.add(m.hash);
        try {
          if (!(await bringFile(key, m, part, () => missing(key).some((one) => one.hash === m.hash)))) continue;
          if ((await sumOf(part)) !== m.hash) { wrong.set(`${key} ${m.hash}`, (wrong.get(`${key} ${m.hash}`) ?? 0) + 1); continue; }
          renameSync(part, fileOf(m.hash));
          held.add(m.hash);
        } catch {} finally { loading.delete(m.hash); rmSync(part, { force: true }); }
        show();
      }
      clean();
      if (missing(key).length) retries.set(key, setTimeout(bring, AGAIN, key).unref());
    } finally { bringing.delete(key); if (again.delete(key)) bring(key); }
  }
  function clean() {
    const wanted = new Set([...passing.mine, ...Object.values(data.people).flatMap((person) => person.relayed ?? [])].flatMap((one) => facts(one).media).map((m) => m.hash));
    for (const name of readdirSync(dir)) if (!wanted.has(name) && !(name.endsWith(".part") && loading.has(name.slice(0, -5)))) { rmSync(fileOf(name), { force: true }); held.delete(name); }
  }

  function dropFrom(key) {
    const person = data.people[key], kept = passing.mine.filter((one) => one.via !== key), mineToo = kept.length < passing.mine.length;
    unmark(person, () => true);
    if (!person?.relayed?.length && !mineToo) return;
    if (person) delete person.relayed;
    passing.mine = kept;
    settle(mineToo);
  }
  function hideAll(key) {
    stale();
    const mineBefore = passing.mine.length;
    passing.mine = passing.mine.filter((one) => one.via !== key && !isHidden(facts(one)));
    for (const person of Object.values(data.people)) if (person.relayed) person.relayed = person.relayed.filter((one) => !isHidden(facts(one)));
    settle(mineBefore !== passing.mine.length);
  }
  const lookAgain = () => { stale(); for (const key of Object.keys(data.people)) refetch(key); };
  const copiesOf = (at) => Object.entries(data.people).flatMap(([key, person]) => (person.relayed ?? []).filter((one) => placeOf(facts(one)) === at).map((one) => ({ key, one }))).sort((a, b) => a.one.hops - b.one.hops);

  async function passOn({ key, post, by, id }) {
    let pass, via, hops = 1;
    if (key) {
      const person = data.people[key], from = person?.posts?.find((one) => one.id === post);
      if (!from?.pass || !mayPass(from.pass)) refuse(409, "Sharing is off for this post");
      ({ pass } = from);
      via = key;
      for (const [n, m] of facts(pass).media.entries()) {
        if (held.has(m.hash)) continue;
        const kept = from.media[n], path = kept?.have && keptFile(key, kept.id);
        if (!path || !existsSync(path) || (await sumOf(path)) !== m.hash) refuse(409, "Still arriving. Try again soon.");
        if (!data.people[key]?.posts?.some((one) => one.id === post && one.pass?.sign === pass.sign)) refuse(409, "Sharing is off for this post");
        try { linkSync(path, fileOf(m.hash)); } catch (e) { if (e.code !== "EEXIST") copyFileSync(path, fileOf(m.hash)); }
        held.add(m.hash);
      }
    } else {
      const [best] = copiesOf(`${by}:${id}`);
      if (!best || !mayPass(best.one)) refuse(404, "That post has gone");
      if (best.one.hops >= HOPS_MAX) refuse(409, "This post can't be shared further");
      const { said, text, sign: given } = best.one;
      pass = { said, text, sign: given };
      if (!facts(pass).media.every((m) => held.has(m.hash))) refuse(409, "Still arriving. Try again soon.");
      via = best.key;
      hops = best.one.hops + 1;
    }
    if (!mayPass(pass)) refuse(409, "Sharing is off for this post");
    const at = placeOf(facts(pass));
    if (isMine(at)) return;
    passing.mine = [{ ...pass, at: Date.now(), via, hops }, ...passing.mine].slice(0, LIVE_MAX);
    settle(true);
  }
  function undo({ by, id }) {
    const kept = passing.mine.filter((one) => placeOf(facts(one)) !== `${by}:${id}`);
    if (kept.length === passing.mine.length) refuse(404, "That post has gone");
    passing.mine = kept;
    settle(true);
  }
  function bar({ by, id }) {
    const [copy] = copiesOf(`${by}:${id}`);
    if (!copy) refuse(404, "That post has gone");
    const { name, who } = facts(copy.one);
    if (horizon().signers.has(by)) refuse(409, "Block them from their conversation");
    passing.barred[by] = { name, who, at: Date.now() };
    hideAll();
  }

  const isMine = (at) => passing.mine.some((one) => placeOf(facts(one)) === at);
  const goneNow = () => passing.gone.filter((one) => Date.now() - one.goneAt < GONE_FOR && !isMine(placeOf(facts(one)))).slice(0, GONE_SENT).map(({ said, text, sign: by }) => ({ said, text, sign: by }));
  const liveNow = () => passing.mine.map(({ said, text, sign: by, at, hops }) => ({ said, text, sign: by, at, hops }));
  function shown(told, more) {
    const { by, id, at, name, media, rev: _, who: __, ...rest } = told, key = horizon().signers.get(by) ?? null;
    return { by, id, key, name: key ? data.people[key]?.name ?? name : name, ...rest, at: Math.min(at, Date.now()), media: media.map(({ hash, type, size }) => ({ id: hash, type, size, have: held.has(hash) })), original: originalOf(told), ...more };
  }
  function view() {
    const all = new Map(), add = (one, sharer) => {
      const told = facts(one), at = placeOf(told), has = all.get(at) ?? { told, sharers: [], sharedAt: Infinity, mine: false };
      if (isHidden(told) || !stands(told)) return;
      has.sharedAt = Math.min(has.sharedAt, one.at);
      if (sharer) has.sharers.push(sharer); else has.mine = true;
      all.set(at, has);
    };
    for (const [key, person] of Object.entries(data.people)) for (const one of person.relayed ?? []) add(one, key);
    for (const one of passing.mine) add(one);
    return [...all.values()].map(({ told, ...more }) => shown(told, more)).filter((one) => one.mine || !one.original);
  }

  clean();
  return {
    allow, deleted, isLive, states, take, fromPosts, marked, check, dropFrom, passOn, undo, bar, view,
    bringAll() { for (const [key, person] of Object.entries(data.people)) if (person.relayed?.length && missing(key).length) bring(key); },
    last: () => passing.last,
    choose: (on) => { passing.last = on; },
    greeting: () => ({ signs: { by: me, proof: sign(claimOf(data.me.pub)) } }),
    met(key, given) {
      if (!isHex(given?.by, 64) || !isHex(given.proof, 128) || !isSigned(given.proof, claimOf(key), given.by)) return;
      data.people[key].signs = given.by;
      stale();
    },
    renamed() { if (data.posts.filter(isLive).map((post) => write(post, true)).some(Boolean)) tell(); },
    ofPost: (post) => (post.pass ? { share: { said: post.pass.said, sign: post.pass.sign } } : {}),
    onPage: ({ pass, ...post }) => (pass ? { ...post, share: { by: facts(pass).by, mine: isMine(placeOf(facts(pass))) } } : post),
    sent() {
      let room = SENT_BYTES;
      const fits = (one) => (room -= Buffer.byteLength(JSON.stringify(one)) + 1) >= 0;
      return [...goneNow(), ...liveNow()].filter(fits);
    },
    feed: () => [...goneNow(), ...liveNow()].map((one) => ({ name: createHash("sha256").update(placeOf(facts(one))).digest("hex").slice(0, 40), note: one, files: (facts(one).media ?? []).map((m) => ({ id: sharedFile(m.hash), from: fileOf(m.hash) })) })),
    sends: (hash) => passing.mine.flatMap((one) => facts(one).media).find((m) => m.hash === hash && held.has(hash)),
    file: (hash) => { const m = held.has(hash) && [...passing.mine, ...Object.values(data.people).flatMap((person) => person.relayed ?? [])].flatMap((one) => facts(one).media).find((one) => one.hash === hash); return m && { type: m.type, path: fileOf(hash) }; },
    path: fileOf,
    hide: hideAll,
    unhide: lookAgain,
    barred: () => Object.entries(passing.barred).map(([by, one]) => ({ key: `author ${by}`, text: "", name: one.name, at: one.at, messages: 0 })),
    unbar(at) {
      const by = at.slice(7);
      if (!Object.hasOwn(passing.barred, by)) refuse(404, "No such person");
      delete passing.barred[by];
      lookAgain();
    },
    stop() { for (const timer of retries.values()) clearTimeout(timer); },
  };
}
