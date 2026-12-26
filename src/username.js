import { createHash, randomBytes } from "node:crypto";
import sodium from "sodium-universal";
import { codeFrom, handleOf, isMeantAsHandle, isName, linkOf, readHandle, suggestName } from "../public/handle.js";
import { pairOfKeys, sealingPub, sealingSecret } from "./holepunch.js";
import { b64, derive, keysFrom, seal, sealBytes, shared, unb64, unseal, unsealBytes, wordsKey } from "./seal.js";
import { isAuthor, isHex } from "./signed.js";
import { siteChecker, tidySite } from "./website.js";

const COST = { memory: 32 << 20, passes: 1 }, SALT = createHash("sha256").update("moonlight username").digest().subarray(0, 16);
const AT_ONCE = 2, REMEMBERED = 5000, TRIED = 200;
const SOUGHT_MAX = 10, CARD_MAX = 900, ABOUT = 280, FRESH = 90_000, AGAIN = 20_000, FIRST_TRIES = 6;
const FACE_PART = 850, FACE_PARTS = 3, FACE_SIDE = 96, FACE_AGAIN = 10 * 60_000;
export const FACE_MOST = FACE_PART * FACE_PARTS;
const WAITING = ["asked", "asking", "accepted", "met"];
const digest = (bytes) => createHash("sha256").update(bytes).digest().subarray(0, 16).toString("base64url");
const isDigest = (value) => typeof value === "string" && /^[\w-]{22}$/.test(value);

export async function codeOf(by) {
  const sum = Buffer.alloc(16);
  await sodium.crypto_pwhash_async(sum, Buffer.from(by, "hex"), SALT, COST.passes, COST.memory, sodium.crypto_pwhash_ALG_ARGON2ID13);
  return codeFrom(sum.subarray(0, 10));
}
function startCodes() {
  const known = new Map(), queue = [];
  let busy = 0;
  const next = () => {
    while (busy < AT_ONCE && queue.length) {
      const { by, done } = queue.shift();
      busy++;
      codeOf(by).catch(() => null).then((code) => { busy--; done(code); next(); });
    }
  };
  return (by) => {
    if (!known.has(by)) {
      known.set(by, new Promise((done) => { queue.push({ by, done }); next(); }));
      if (known.size > REMEMBERED) known.delete(known.keys().next().value);
    }
    return known.get(by);
  };
}
export async function placesOf(code) {
  const at = (label) => wordsKey(`username ${code}`, label);
  return { place: await at("username topic"), key: await at("username record"), asks: await at("username asks") };
}
export const askKey = async (keys, pub) => derive(await shared(keys, pub), "username ask");

export async function startNames({ data, seen, websites, tools }) {
  const { save, show, hurry, helloAll, begin, dropVia, renewStamp, outline, inOrder, other, hearNote, leaveNotes, isHere, reached, onlineNow, jpegSize, flat, clip, refuse } = tools;
  data.username ??= { name: "", on: false, site: "" };
  data.sought ??= [];
  const pair = pairOfKeys(await derive(unb64(data.me.secret), "share")), by = pair.publicKey.toString("hex"), codes = startCodes(), code = await codes(by), home = await placesOf(code);
  const keys = keysFrom(sealingPub(pair.publicKey), sealingSecret(pair.secretKey)), faces = new Map(), checks = new Map(), check = siteChecker(websites);
  const mine = {
    word: null, holder: true, code, keys, seed: data.username.on ? "held" : null, found: { topic: home.asks, note: pair },
    get on() { return data.username.on; }, get today() { return data.username.today; }, set today(today) { data.username.today = today; },
  };
  const waits = (one) => Boolean(one.pub) && data.via[one.pub] === one.keys.pub && WAITING.some((map) => data[map][one.pub]);
  data.sought = data.sought.filter(waits);
  const whose = (one) => {
    if (one.code === code) return { state: "self" };
    for (const [state, people] of [["contact", data.people], ["blocked", data.blocked]]) for (const [key, person] of Object.entries(people)) if (person.code === one.code) return { state, key };
    return null;
  };
  const isFresh = (pub) => Boolean(seen[pub]) && Date.now() - seen[pub].at < FRESH;
  const checkOf = (site, code) => (site ? checks.get(`${site} ${code}`) : null) ?? null;

  function card() {
    const { name: handle, site, face } = data.username, held = face && face.of === data.photoId ? { face: { keys: facePairs(face).map((one) => b64(one.publicKey)), sum: face.sum } } : {};
    let text = clip(data.page.text, ABOUT);
    const made = () => ({ name: data.name, text, at: Date.now(), open: data.openFollow, handle, ...(site && { site }), ...held });
    while (text && Buffer.byteLength(JSON.stringify(made())) > CARD_MAX) text = text.slice(0, -8);
    return made();
  }
  const faceSeeds = await Promise.all(Array.from({ length: FACE_PARTS }, async (_, n) => pairOfKeys(await derive(unb64(data.me.secret), `username face ${n}`))));
  const facePairs = (face) => faceSeeds.slice(0, Math.ceil(Buffer.from(face.bytes, "base64").length / FACE_PART));
  async function leaveFace(session) {
    const { face } = data.username, now = face && face.of === data.photoId ? face.sum : "", last = session.face ?? { sum: "", at: 0 };
    if (last.sum === now && (!now || Date.now() - last.at < FACE_AGAIN)) return;
    const bytes = now ? Buffer.from(face.bytes, "base64") : Buffer.alloc(0);
    await Promise.all(faceSeeds.map(async (one, n) => {
      const part = bytes.subarray(n * FACE_PART, (n + 1) * FACE_PART);
      await session.net.leave(one, part.length ? await sealBytes(home.key, part) : Buffer.alloc(0));
    }));
    session.face = { sum: now, at: Date.now() };
  }
  async function readFace(net, one, key, told) {
    const { keys, sum } = told ?? {};
    if (!isDigest(sum) || !Array.isArray(keys) || !keys.length || keys.length > FACE_PARTS || !keys.every((k) => typeof k === "string" && k.length === 43)) return void faces.delete(one.code);
    if (faces.get(one.code)?.sum === sum) return;
    const parts = await Promise.all(keys.map(async (k) => unsealBytes(key, (await net.read(Buffer.from(k, "base64url"))) ?? Buffer.alloc(0)))), bytes = Buffer.concat(parts);
    if (bytes.length > FACE_MOST || digest(bytes) !== sum || !jpegSize(bytes)?.every((side) => side > 0 && side <= FACE_SIDE)) return;
    faces.set(one.code, { sum, bytes });
  }

  async function hold(session) {
    const { net } = session;
    session.left.set(keys.pub, { topic: home.place, note: pair, also: faceSeeds });
    const [others] = await Promise.all([
      net.lookup(home.asks), net.announce(home.place, pair), seal(home.key, card()).then((bytes) => net.leave(pair, bytes)), leaveFace(session),
    ]);
    const queue = inOrder(session, others).reverse();
    await Promise.all(Array.from({ length: 10 }, async () => { for (let k; (k = queue.pop()); ) await other(session, mine, k).catch(() => {}); }));
  }

  async function holderOf(net, place, code) {
    const found = (await net.lookup(place)).map((key) => [Math.random(), key.toString("hex")]).sort(([a], [b]) => a - b).slice(0, TRIED);
    let match = null;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let next; !match && (next = found.pop()); ) if ((await codes(next[1])) === code) match = next[1]; }));
    return match;
  }
  async function seek(session, one) {
    const { net } = session, status = whose(one), waiting = waits(one), current = () => onlineNow() === session && data.sought.includes(one);
    if (status) {
      if (waiting && status.key && (isHere(status.key) || reached(status.key))) { dropVia(one.keys.pub); save(); }
      if (!waits(one) || status.state !== "contact") return;
    }
    if (!waiting && Date.now() < (one.next ?? 0)) return;
    const { place, key, asks } = await placesOf(one.code), first = (one.tries ?? 0) < FIRST_TRIES;
    if (!one.by) {
      const by = await holderOf(net, place, one.code);
      if (!current()) return;
      one.tries = (one.tries ?? 0) + 1;
      if (!by) { one.next = first ? 0 : Date.now() + AGAIN; return void show(); }
      Object.assign(one, { by, pub: b64(sealingPub(Buffer.from(by, "hex"))) });
    }
    const { pub } = one;
    try {
      const told = await unseal(key, (await net.read(Buffer.from(one.by, "hex"))) ?? Buffer.alloc(0));
      if (!current()) return;
      if (Math.abs(Date.now() - told.at) < FRESH) {
        one.said = { name: flat(told.name, 40), text: clip(told.text, ABOUT), handle: isName(told.handle) ? told.handle : "", site: tidySite(told.site) ?? "" };
        seen[pub] = { name: one.said.name, text: one.said.text, at: told.at, open: told.open === true, stamped: true, word: null, hidden: false };
        data.via[pub] ??= one.keys.pub;
        session.here.add(pub);
        await readFace(net, one, key, told.face).catch(() => {});
      } else delete seen[pub];
    } catch { delete seen[pub]; }
    if (!current()) return;
    one.next = Date.now() + AGAIN;
    show();
    if (!waits(one)) return;
    one.found ??= { topic: asks, note: pairOfKeys(unb64(one.seed)), key: await askKey(one.keys, pub) };
    session.left.set(one.keys.pub, one.found);
    renewStamp(one, asks);
    const says = outline(one);
    await Promise.all([net.announce(asks, one.found.note), seal(one.found.key, says).then((bytes) => net.leave(one.found.note, bytes))]);
    if (says.stamp && !session.stamped.has(one.keys.pub)) { session.stamped.add(one.keys.pub); leaveNotes(session, one.keys.pub); }
    await hearNote(session, one, pub, one.said ?? { name: "", text: "" }, true).catch(() => {});
  }

  const drop = (one) => { dropVia(one.keys.pub); if (one.pub) delete seen[one.pub]; data.sought = data.sought.filter((x) => x !== one); faces.delete(one.code); };
  function turn(on) {
    if (on === data.username.on) return;
    if (on && data.hidden) refuse(400, "You can't be found while you're hidden");
    if (on && !data.username.name) refuse(400, "Pick a username in your profile first");
    data.username.on = on;
    mine.seed = on ? "held" : null;
    if (!on) dropVia(keys.pub, true);
    hurry();
  }
  const aboutOf = (person) => ({ ...(person.code && person.handle && { username: handleOf({ name: person.handle, code: person.code }) }), ...(person.site && person.code && { site: person.site, siteCheck: checkOf(person.site, person.code) }) });

  return {
    code, by, mine, lookings: () => [...(mine.on ? [mine] : []), ...data.sought],
    announces: (one) => one.holder || waits(one),
    look: (session, one) => (one.holder ? hold(session) : seek(session, one).catch(() => {})),
    keyFor: (pub) => askKey(keys, pub),
    turn, aboutOf,
    kept: ({ signs, code, handle, site }) => (signs ? { signs, code, ...(handle && { handle }), ...(site && { site }) } : {}),
    tell: () => ({ handle: data.username.name, site: data.username.site }),
    async heard(key, { signs, handle, site }) {
      if (!data.people[key] || !isAuthor(key, signs)) return;
      const held = data.people[key], code = held.signs === signs.by && held.code ? held.code : await codes(signs.by), person = data.people[key];
      if (!person || !code || (person.signs && person.signs !== signs.by)) return;
      const before = JSON.stringify([person.signs, person.code, person.handle, person.site]);
      Object.assign(person, { signs: signs.by, code, handle: isName(handle) ? handle : "", site: tidySite(site) ?? "" });
      if (before !== JSON.stringify([person.signs, person.code, person.handle, person.site])) { save(); show(); }
    },
    met(pub, person) {
      const one = data.sought.find((x) => x.pub === pub);
      if (one && isHex(one.by, 64) && (person.signs ?? one.by) === one.by) Object.assign(person, { signs: one.by, code: one.code, handle: one.said?.handle ?? "", site: one.said?.site ?? "" });
    },
    find(text) {
      const told = readHandle(text);
      if (!told) { if (isMeantAsHandle(text)) refuse(400, "A username ends in a dot and 16 letters or numbers"); return false; }
      const had = data.sought.find((one) => one.code === told.code);
      if (had) { data.sought = [had, ...data.sought.filter((one) => one !== had)]; Object.assign(had, { typed: told.name, next: 0, tries: 0 }); }
      else {
        if (data.sought.length >= SOUGHT_MAX) { const old = data.sought.findLast((one) => !waits(one)); if (!old) refuse(400, "Up to 10 usernames"); drop(old); }
        data.sought.unshift(begin({ word: null, code: told.code, typed: told.name }));
      }
      hurry();
      return true;
    },
    async act(action, ask, body, type) {
      if (action === "username-save") {
        const name = String(ask.name ?? "").trim().toLowerCase().replace(/^@/, ""), said = String(ask.site ?? "").trim(), site = said ? tidySite(said) : "";
        if (name ? !isName(name) : data.username.on) refuse(400, "Use 2 to 20 letters a to z, numbers, - or _");
        if (site === null) refuse(400, "Use a whole website, such as rowan.example");
        Object.assign(data.username, { name, site });
        helloAll();
        hurry();
      } else if (action === "username-on") turn(ask.on === true);
      else if (action === "username-face") {
        if (type !== "image/jpeg" || !data.photoId || !body.length || body.length > FACE_MOST || !jpegSize(body)?.every((side) => side > 0 && side <= FACE_SIDE)) refuse(400, "That picture is too large");
        data.username.face = { of: data.photoId, bytes: body.toString("base64"), sum: digest(body) };
        hurry();
      } else if (action === "username-drop") {
        const one = data.sought.find((x) => x.code === ask.code);
        if (one) drop(one);
        hurry();
      } else if (action === "username-picture") {
        const face = faces.get(ask.code);
        if (!face) refuse(404, "No photo");
        return { type: "image/jpeg", bytes: face.bytes };
      } else if (action === "username-check") {
        const one = ask.key ? data.people[ask.key] : ask.code === code ? { code, site: data.username.site } : { code: ask.code, site: data.sought.find((x) => x.code === ask.code)?.said?.site };
        if (!one?.site || !one.code) refuse(404, "No website to check");
        const at = `${one.site} ${one.code}`;
        if (checkOf(one.site, one.code)?.state === "checking") return null;
        checks.set(at, { state: "checking" });
        show();
        checks.set(at, { ...(await check(one.site, one.code)), at: Date.now() });
        if (checks.size > 200) checks.delete(checks.keys().next().value);
      } else refuse(404, "No such action");
      return null;
    },
    view: () => ({
      username: { name: data.username.name, code, handle: handleOf({ name: data.username.name, code }), link: linkOf({ name: data.username.name, code }), on: data.username.on, site: data.username.site, siteCheck: checkOf(data.username.site, code), suggested: suggestName(data.name), wantsFace: data.username.on && data.photoId && data.username.face?.of !== data.photoId ? data.photoId : null },
      sought: data.sought.map((one) => {
        const known = whose(one), here = isFresh(one.pub), { name = "", text = "", handle = "", site = "" } = one.said ?? {};
        return {
          code: one.code, typed: handleOf({ name: one.typed, code: one.code }), ...(one.typed && one.said && handle !== one.typed && { old: true }), state: known?.state ?? (one.said ? (here ? "found" : "gone") : (one.tries ?? 0) >= FIRST_TRIES ? "none" : "looking"), ...(known?.key && { key: known.key }),
          ...(one.said && !known && { pub: one.pub, name, text, username: handleOf({ name: handle, code: one.code }), site, siteCheck: checkOf(site, one.code), open: here && seen[one.pub].open, asked: Boolean(data.asked[one.pub]), waits: waits(one), face: faces.get(one.code)?.sum ?? null }),
        };
      }),
    }),
  };
}
