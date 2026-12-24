// One person's site, on their own computer. Its page opens on this computer only, with the owner's private link.
// Strangers find each other through notes left on Holepunch's network, and never connect to each other.
// Two people who have met connect their computers directly. It is on the network only while the page is open or the
// broadcast switch is on.
import { createServer } from "node:http";
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { joinHolepunch, pairOfKeys } from "./holepunch.js";
import qrcode from "qrcode-generator";
import { startTor } from "./tor.js";
import { derive, newKeys, sameWords, seal, shared, unb64, unseal, wordsKey } from "./seal.js";

const EVERY = 5_000; // the rest between one look at the network and the next
const GONE = 90_000; // an outline not left again for this long is from someone who has gone
const QUIET = 30_000; // nothing at all arriving for this long means the other person's site won't answer
const CLOSED = 5_000; // the page may reload within this without the site going offline
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_MAX = 1_000_000;
const CODE_LASTS = 5 * 60_000, CODE_TRIES = 5; // a code for adding a phone
const PASSPHRASE_MIN = 12, WRONG_MAX = 10, WRONG_FOR = 60 * 60_000; // wrong passphrases allowed in an hour
const SIGNED_IN = 10; // sign-ins by passphrase kept, since a forgetful browser makes a new one each time
const slowHash = promisify(scrypt);
const hashOf = (key) => createHash("sha256").update(key).digest("base64url");
const PAGE = new URL("../public/", import.meta.url);
const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const isKey = (value) => typeof value === "string" && /^[\w-]{43}$/.test(value);
// A QR code as one SVG path, with the empty edge a camera needs.
function qrOf(text) {
  const qr = qrcode(0, "M"), edge = 4;
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(); let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x + edge} ${y + edge}h1v1h-1z`;
  return { size: n + 2 * edge, path };
}
class Refusal extends Error { constructor(status, message) { super(message); this.status = status; } }

export async function startSite({ folder, port }) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, "data.json"), photoFile = join(folder, "photo");
  const data = existsSync(file) ? JSON.parse(readFileSync(file)) : {
    ownerKey: randomBytes(24).toString("base64url"), me: await newKeys(), broadcast: false, looking: null,
    asked: {}, asking: {}, accepted: {}, met: {}, people: {}, photoType: null,
  };
  data.blocked ??= {};
  data.phones ??= []; // each has its own key, kept here only as a hash
  data.phonesOn ??= false;
  data.passphrase ??= null; // kept only as a slow hash
  const save = () => { writeFileSync(file + ".new", JSON.stringify(data, (k, v) => (k === "found" ? undefined : v)), { mode: 0o600 }); renameSync(file + ".new", file); };
  save();

  const pages = new Set(); // open pages
  const seen = {}; // outlines
  let tor = null, link = null, door = null; // Tor, what it says, and the port only Tor is given
  let wrong = []; // when each wrong passphrase was tried
  let pairing = null; // the code a phone may be added with now
  let online = null, state = "offline", trouble = null, turn = Promise.resolve(), closing;

  const view = () => ({
    state, trouble, broadcast: data.broadcast, hasPhoto: Boolean(data.photoType),
    looking: data.looking && { words: data.looking.words, text: data.looking.text },
    seen: Object.entries(seen).filter(([p]) => !data.met[p] && !data.asking[p] && !data.accepted[p]).map(([pub, o]) => ({ pub, text: o.text, asked: Boolean(data.asked[pub]) })),
    asking: Object.entries(data.asking).map(([pub, o]) => ({ pub, text: o.text })),
    people: Object.entries(data.people).map(([key, p]) => ({ key, ...p, messages: p.messages.map(({ mine, text, at, waiting: held }) => ({ mine, text, at, waiting: held })), online: isHere(key) })),
    phonesOn: data.phonesOn, link, hasPassphrase: Boolean(data.passphrase),
    phones: data.phones.map(({ id, at, byPassphrase }) => ({ id, at, byPassphrase })), code: pairing && Date.now() < pairing.until ? pairing.code : null,
    blocked: Object.entries(data.blocked).map(([key, p]) => ({ key, text: p.text, messages: p.messages.length })),
  });
  // The code is for this computer's own page. A phone is never sent it.
  const lineFor = (page) => JSON.stringify({ ...view(), phone: Boolean(page.phone), ...(page.phone && { code: null }) }) + "\n";
  const show = () => {
    for (const page of pages) {
      if (page.phone && !data.phones.some((p) => p.id === page.phone)) page.end();
      if (!page.writableEnded) page.write(lineFor(page));
    }
  };
  const isHere = (key) => Boolean(online?.lines.has(key));

  // ---- Online and offline ----

  const wanted = () => pages.size > 0 || data.broadcast;
  const settle = () => (turn = turn.then(async () => {
    if (wanted() && !online) await goOnline();
    else if (!wanted() && online) await goOffline();
  }).catch((e) => { trouble = e.message; show(); }));

  async function goOnline() {
    state = "connecting"; show();
    const session = { net: null, links: new Map(), lines: new Map(), left: null };
    online = session;
    (async () => {
      while (online === session) {
        await tick(session);
        if (online === session && !session.hurry) await new Promise((r) => { session.wake = r; session.timer = setTimeout(r, EVERY); });
        session.hurry = false;
      }
    })();
  }
  const hurry = () => { if (online) { online.hurry = true; online.wake?.(); } };

  async function goOffline() {
    const session = online;
    online = null; state = "offline"; trouble = null;
    for (const k of Object.keys(seen)) delete seen[k];
    show();
    clearTimeout(session.timer); session.wake?.();
    await Promise.all([...session.links.values()].map((link) => link.then((l) => l.stop())));
    // Taking the outline down is a courtesy to the people looking. Without it, it goes stale by itself.
    await Promise.race([(async () => { await session.busy; await takeDown(session); })().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]);
    await session.net?.stop().catch(() => {});
  }

  async function takeDown(session) {
    const { left } = session;
    session.left = null;
    if (left) await Promise.all([session.net.unannounce(left.topic, left.note), session.net.leave(left.note, Buffer.alloc(0))]);
  }

  function tick(session) {
    return (session.busy = (async () => {
      try {
        session.net ??= await joinHolepunch();
        if (online !== session) return;
        for (const key of Object.keys(data.people)) linkTo(session, key);
        state = session.net.ready() ? "online" : "connecting"; trouble = null; show();
        const { looking } = data;
        if (session.left && session.left !== looking?.found) await takeDown(session);
        if (looking) await look(session, looking);
      } catch (e) { state = "connecting"; trouble = e.message; }
      for (const [k, o] of Object.entries(seen)) if (Date.now() - o.at > GONE) delete seen[k];
      if (online === session) show();
    })());
  }

  // ---- Strangers: notes on the network, and no connection ----

  async function look(session, looking) {
    const { net } = session;
    looking.found ??= { topic: await wordsKey(looking.words, "topic"), note: pairOfKeys(unb64(looking.seed)), key: await wordsKey(looking.words, "outline") };
    const { topic, note, key } = session.left = looking.found;
    const mine = seal(key, { pub: looking.keys.pub, text: looking.text, at: Date.now() }).then((bytes) => net.leave(note, bytes));
    const [others] = await Promise.all([net.lookup(topic), net.announce(topic, note), mine]);
    const queue = others.filter((k) => !k.equals(note.publicKey)).slice(0, 100);
    await Promise.all(Array.from({ length: 10 }, async () => {
      for (let k; (k = queue.pop()); ) await other(session, looking, k).catch(() => {}); // not meant for us, or tampered with
    }));
  }

  async function other(session, looking, noteKey) {
    const { net } = session, current = () => online === session && looking === data.looking;
    const { pub, text, at } = await unseal(looking.found.key, (await net.read(noteKey)) ?? Buffer.alloc(0));
    if (!current() || !isKey(pub) || pub === looking.keys.pub || !(Math.abs(Date.now() - at) < GONE)) return;
    seen[pub] = { text: clip(text, 280), at };
    show();
    const { inbox } = await notes(looking, pub), bytes = await net.read(inbox.keys.publicKey);
    if (bytes?.length && current()) onNote(pub, clip(text, 280), await unseal(inbox.key, bytes));
    if (current()) await leaveNote(session, pub);
  }

  // Each leaves the other a note under a key only the two of them can work out, so nobody else can tell who asked whom.
  async function notes(looking, pub) {
    const secret = await shared(looking.keys, pub);
    const place = async (from, to) => ({ keys: pairOfKeys(await derive(secret, `note ${from} ${to}`)), key: await derive(secret, `seal ${from} ${to}`) });
    return { inbox: await place(pub, looking.keys.pub), outbox: await place(looking.keys.pub, pub) };
  }
  async function leaveNote(session, pub) {
    const type = data.met[pub] ? "met" : data.accepted[pub] ? "accept" : data.asked[pub] ? "ask" : null;
    // Nothing more is left for someone blocked, since a fresh note would show that this person is here.
    if (!type || data.blocked[data.met[pub]]) return;
    const { outbox } = await notes(data.looking, pub);
    // The other person learns who this is only once both have agreed.
    await session.net.leave(outbox.keys, await seal(outbox.key, { type, ...(type !== "ask" && { key: data.me.pub }) }));
  }

  function onNote(pub, text, { type, key }) {
    if (data.met[pub]) return;
    if (type === "ask" && !data.accepted[pub] && !data.asking[pub]) {
      if (data.asked[pub]) { delete data.asked[pub]; data.accepted[pub] = true; } // each asked the other
      else data.asking[pub] = { text };
    } else if ((type === "accept" && data.asked[pub]) || (type !== "ask" && data.accepted[pub])) {
      if (!isKey(key) || key === data.me.pub) return;
      delete data.asked[pub]; delete data.accepted[pub]; delete data.asking[pub];
      data.met[pub] = key;
      if (data.blocked[key]) return save(), show(); // someone blocked has come back under a new outline
      data.people[key] ??= { text, mayPhoto: false, messages: [] };
      linkTo(online, key);
      leaveNote(online, pub).catch(() => {});
    } else return;
    save(); show();
  }

  // ---- Between people who have met: a direct connection ----

  function linkTo(session, key) {
    if (session.links.has(key)) return;
    session.links.set(key, (async () => {
      const secret = await shared(data.me, key);
      const keys = async (label) => pairOfKeys(await derive(secret, label));
      return session.net.link({ listens: data.me.pub < key, listener: await keys("listener"), caller: await keys("caller") }, (socket) => onLine(session, key, socket));
    })());
  }

  // Whoever is blocked sees this person go offline, as when the page is closed, and is told nothing.
  function block(key, forget) {
    const { text, messages } = data.people[key];
    delete data.people[key];
    data.blocked[key] = { text, messages: forget ? [] : messages.filter((m) => !m.waiting) };
    online?.lines.get(key)?.socket.destroy();
    online?.lines.delete(key);
    online?.links.get(key)?.then((link) => link.stop());
    online?.links.delete(key);
  }
  function unblock(key) {
    const { text, messages } = data.blocked[key];
    delete data.blocked[key];
    data.people[key] = { text, mayPhoto: false, messages };
    if (online?.net) linkTo(online, key);
  }

  // Each message on the line is a small JSON part, and then any bytes.
  const pack = (value, bytes = Buffer.alloc(0)) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head, bytes]); };

  function onLine(session, key, socket) {
    if (online !== session || !data.people[key]) return socket.destroy();
    const line = { socket, waiting: new Map() };
    session.lines.set(key, line);
    socket.on("data", (frame) => {
      try {
        const end = 4 + frame.readUInt32BE(0), value = JSON.parse(frame.subarray(4, end)), bytes = frame.subarray(end);
        if (value.type === "answer") line.waiting.get(value.id)?.({ ...value, bytes });
        else if (value.type === "call") answer(key, socket, value);
      } catch { socket.destroy(); }
    });
    socket.on("close", () => {
      for (const done of line.waiting.values()) done(null);
      if (session.lines.get(key) === line) { session.lines.delete(key); show(); }
    });
    show();
    deliver(key);
  }

  // A message waits on this computer until the other site says it has it. Oldest first, one at a time.
  const delivering = new Set();
  async function deliver(key) {
    if (delivering.has(key)) return;
    delivering.add(key);
    try {
      for (let m; isHere(key) && (m = data.people[key]?.messages.find((x) => x.waiting)); ) {
        if (!(await callSite(key, { ask: "message", text: m.text }, m.id)).ok) break;
        delete m.waiting;
        save(); show();
      }
    } catch {
      if (isHere(key)) setTimeout(() => deliver(key), 1000);
    } finally { delivering.delete(key); }
  }

  async function callSite(key, value, id = randomUUID()) {
    const line = online?.lines.get(key);
    if (!line) throw new Refusal(409, "They're offline. Try again when they're online.");
    const reply = await new Promise((resolve) => {
      // A photo can take minutes on a slow connection, so the wait goes on for as long as something is arriving.
      let had = -1, since = Date.now();
      const timer = setInterval(() => {
        const has = line.socket.rawStream?.bytesReceived ?? 0;
        if (has - had > 2000) { had = has; since = Date.now(); } // more than the "still here" signals alone
        else if (Date.now() - since > QUIET) { clearInterval(timer); resolve(null); }
      }, 1000);
      line.waiting.set(id, (r) => { clearInterval(timer); resolve(r); });
      line.socket.write(pack({ ...value, type: "call", id }));
    });
    line.waiting.delete(id);
    if (!reply) throw new Refusal(502, "Their site didn't answer. Try again.");
    return reply;
  }

  function answer(key, socket, call) {
    if (typeof call.id !== "string" || call.id.length > 64) return;
    const person = data.people[key];
    let reply = { ok: false }, bytes;
    if (call.ask === "message" && clip(call.text, 2000)) {
      // The sender asks again when an answer is lost, perhaps days later, so the id is kept with the message.
      if (!person.messages.some((m) => !m.mine && m.id === call.id)) {
        person.messages.push({ mine: false, id: call.id, text: clip(call.text, 2000), at: Date.now() });
        save(); show();
      }
      reply = { ok: true };
    } else if (call.ask === "photo" && person.mayPhoto && data.photoType) {
      reply = { ok: true, photoType: data.photoType };
      bytes = readFileSync(photoFile);
    }
    socket.write(pack({ ...reply, type: "answer", id: call.id }, bytes));
  }

  async function theirPhoto(key) {
    const { ok, photoType, bytes } = await callSite(key, { ask: "photo" });
    if (!ok || !PHOTO_TYPES.includes(photoType) || !bytes.length || bytes.length > PHOTO_MAX) throw new Refusal(403, "They aren't sharing a photo with you");
    return { type: photoType, bytes };
  }

  // ---- The owner's page ----

  async function owner(action, body, type) {
    if (action === "photo") {
      if (!PHOTO_TYPES.includes(type) || !body.length) throw new Refusal(400, "Choose a JPEG, PNG or WebP of up to 1 MB");
      writeFileSync(photoFile, body, { mode: 0o600 });
      data.photoType = type;
    } else {
      const ask = JSON.parse(body.toString() || "{}");
      if (action === "look") {
        const words = sameWords(clip(ask.words, 200)), text = clip(ask.text, 280);
        if (!words || !text) throw new Refusal(400, "Give your topic words and a short outline");
        const keys = await newKeys(); // a fresh throwaway identity for each outline
        forget();
        data.looking = { words, text, keys, seed: randomBytes(32).toString("base64url") };
        hurry();
      } else if (action === "stop") { forget(); hurry(); }
      else if (action === "broadcast") { data.broadcast = ask.on === true; settle(); }
      else if (action === "ask") {
        if (!seen[ask.pub] || !online?.net) throw new Refusal(404, "They've gone offline");
        data.asked[ask.pub] = true;
        leaveNote(online, ask.pub).catch(() => {});
      } else if (action === "accept") {
        if (!data.asking[ask.pub]) throw new Refusal(404, "That request has gone");
        delete data.asking[ask.pub];
        data.accepted[ask.pub] = true;
        if (online?.net) leaveNote(online, ask.pub).catch(() => {});
      } else if (action === "unblock") {
        if (!Object.hasOwn(data.blocked, ask.key)) throw new Refusal(404, "No such person");
        unblock(ask.key);
      } else {
        const person = data.people[ask.key];
        if (!person) throw new Refusal(404, "No such person");
        if (action === "share") person.mayPhoto = ask.on === true;
        else if (action === "block") block(ask.key, ask.forget === true);
        else if (action === "message") {
          const text = clip(ask.text, 2000);
          if (!text) throw new Refusal(400, "Write a message");
          person.messages.push({ mine: true, id: randomUUID(), text, at: Date.now(), waiting: true });
          deliver(ask.key);
        } else if (action === "their-photo") {
          // Passed straight to the page. This site keeps no copy.
          return theirPhoto(ask.key);
        } else throw new Refusal(404, "No such action");
      }
    }
    save(); show();
    return { type: "application/json", bytes: '{"ok":true}' };
  }
  function forget() {
    for (const k of Object.keys(seen)) delete seen[k];
    Object.assign(data, { looking: null, asked: {}, asking: {}, accepted: {}, met: {} });
  }

  // ---- Phones, which come in through Tor ----

  // Phones have a port of their own, so a caller can't pass for this computer by the name it gives.
  async function openDoor() {
    door = createServer((request, response) => answerPage(request, response, false));
    await new Promise((r, no) => door.once("error", no).listen(0, "127.0.0.1", r));
    tor = startTor({ folder, port: door.address().port, onChange: (now) => { link = { ...now, qr: now.address && qrOf(`http://${now.address}`) }; show(); } });
  }
  async function closeDoor() {
    const [t, d] = [tor, door];
    tor = door = link = pairing = null;
    for (const page of pages) if (page.phone) page.end();
    d?.closeAllConnections(); d?.close();
    await t?.stop();
  }
  let doorTurn = Promise.resolve();
  const settleDoor = () => (doorTurn = doorTurn.then(async () => {
    if (data.phonesOn && !door) await openDoor();
    else if (!data.phonesOn && door) await closeDoor();
  }).catch((e) => { link = { state: "starting", address: null, trouble: e.message }; }).then(show));

  async function phones(action, body) {
    const ask = JSON.parse(body.toString() || "{}");
    if (action === "phone-switch") {
      data.phonesOn = ask.on === true;
      save();
      await settleDoor();
    } else if (action === "phone-code") {
      if (!link?.address) throw new Refusal(400, "Let your phone in first");
      const mine = (pairing = { code: String(randomInt(1e8)).padStart(8, "0"), until: Date.now() + CODE_LASTS, tries: CODE_TRIES });
      setTimeout(() => { if (pairing === mine) { pairing = null; show(); } }, CODE_LASTS).unref();
    } else if (action === "phone-passphrase") {
      const passphrase = clip(ask.passphrase, 200);
      if (passphrase && (passphrase.length < PASSPHRASE_MIN || /^[\d\s]+$/.test(passphrase))) throw new Refusal(400, `Use at least ${PASSPHRASE_MIN} characters, and not only numbers. Four or five unrelated words work well.`);
      const salt = randomBytes(16);
      data.passphrase = passphrase ? { salt: salt.toString("base64url"), hash: (await slowHash(passphrase, salt, 32)).toString("base64url") } : null;
      data.phones = data.phones.filter((p) => !p.byPassphrase); // whoever used the old one is signed out
      wrong = [];
    } else {
      data.phones = data.phones.filter((p) => p.id !== ask.id);
    }
    save(); show();
    return { ok: true };
  }
  function letIn(byPassphrase = false) {
    const key = randomBytes(24).toString("base64url");
    const old = byPassphrase ? data.phones.filter((p) => p.byPassphrase).slice(0, 1 - SIGNED_IN) : [];
    data.phones = data.phones.filter((p) => !old.includes(p));
    data.phones.push({ id: randomUUID(), hash: hashOf(key), at: Date.now(), byPassphrase });
    save(); show();
    return { key };
  }
  // A phone has no key yet, so this is the one request answered without one. It takes the code or the passphrase.
  async function pair(body) {
    const said = clip(JSON.parse(body.toString() || "{}").code, 200), code = said.replace(/\s/g, "");
    if (/^\d+$/.test(code)) {
      if (!pairing || Date.now() > pairing.until) throw new Refusal(403, "Ask for a new code on your computer");
      if (code !== pairing.code) {
        if (!--pairing.tries) { pairing = null; show(); }
        throw new Refusal(403, "That isn't the code on your computer");
      }
      pairing = null;
      return letIn();
    }
    const kept = data.passphrase;
    if (!kept) throw new Refusal(403, "Enter the 8-digit code showing on your computer");
    wrong = wrong.filter((at) => Date.now() - at < WRONG_FOR);
    if (wrong.length >= WRONG_MAX) throw new Refusal(429, "Too many wrong passphrases. Wait an hour, or use a code from your computer.");
    const at = Date.now();
    wrong.push(at); // counted before it is checked, so many at once can't slip past the limit
    const same = timingSafeEqual(await slowHash(said, Buffer.from(kept.salt, "base64url"), 32), Buffer.from(kept.hash, "base64url"));
    if (!same || data.passphrase !== kept) throw new Refusal(403, "That isn't your passphrase");
    wrong = wrong.filter((w) => w !== at);
    return letIn(true);
  }

  // ---- This computer, and the owner's phones ----

  async function read(request, max) {
    const parts = []; let size = 0;
    for await (const part of request) { size += part.length; if (size > max) throw new Refusal(413, "Too large"); parts.push(part); }
    return Buffer.concat(parts);
  }
  const files = { "/": ["index.html", "text/html; charset=utf-8"], "/page.js": ["page.js", "text/javascript"] };
  async function answerPage(request, response, here) {
    const json = (status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
    try {
      // Another website can point its own name at this computer. Only these names are answered.
      const names = here ? [`localhost:${port}`, `127.0.0.1:${port}`] : [link?.address];
      if (!request.headers.host || !names.includes(request.headers.host)) return json(403, { error: "Open the page with your own link" });
      if (request.method === "GET" && files[request.url]) {
        const [name, type] = files[request.url];
        return response.writeHead(200, { "content-type": type, "cache-control": "no-store", "content-security-policy": "default-src 'none'; script-src 'self'; connect-src 'self'; img-src blob:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" }).end(readFileSync(new URL(name, PAGE)));
      }
      if (request.method === "POST" && request.url === "/api/pair") return json(200, await pair(await read(request, 1000)));
      const key = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
      const owned = key === data.ownerKey, phone = owned ? null : data.phones.find((p) => p.hash === hashOf(key))?.id;
      // The computer's own key works on the computer alone.
      if (!(owned && here) && !phone) return json(401, { error: here ? "Open the page with your own link" : "Add this phone first" });
      if (request.method === "POST" && /^\/api\/phone-(switch|code|passphrase|remove)$/.test(request.url)) {
        if (phone) return json(403, { error: "Do this on your computer" });
        return json(200, await phones(request.url.slice(5), await read(request, 1000)));
      }
      if (request.method === "GET" && request.url === "/api/live") {
        // This stays open as long as the page does, and is how the site knows the owner is there.
        response.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        clearTimeout(closing);
        response.phone = phone;
        pages.add(response);
        response.on("close", () => { pages.delete(response); clearTimeout(closing); closing = setTimeout(settle, CLOSED); });
        response.write(lineFor(response));
        return settle();
      }
      if (request.method !== "POST" || !request.url.startsWith("/api/")) return json(404, { error: "Nothing here" });
      const { type, bytes } = await owner(request.url.slice(5), await read(request, PHOTO_MAX), request.headers["content-type"]);
      response.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(bytes);
    } catch (e) { if (!response.headersSent) json(e.status ?? 400, { error: e.status ? e.message : "That didn't work" }); }
  }
  const page = createServer((request, response) => answerPage(request, response, true));
  await new Promise((r, no) => page.once("error", no).listen(port, "127.0.0.1", r));
  if (data.broadcast) settle();
  if (data.phonesOn) settleDoor();

  return {
    url: `http://localhost:${port}`, key: data.ownerKey, view, phonePort: () => door?.address().port,
    async stop() {
      clearTimeout(closing);
      for (const p of pages) p.end();
      pages.clear();
      await doorTurn;
      await closeDoor();
      await turn;
      if (online) await goOffline();
      page.closeAllConnections(); page.close();
    },
  };
}
