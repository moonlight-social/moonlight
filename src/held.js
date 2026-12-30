import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { firstFrame } from "./flock.js";
import { addOnline, total } from "./followers.js";
import { pairOfKeys } from "./holepunch.js";
import { b64, derive, unb64 } from "./seal.js";
import { isSealed, newSingles, openFrom, SEALED_MOST, sealTo, singleOf } from "./sealed.js";

const DAY = 86_400_000, HOLDERS = 5, ENOUGH = 2, SINGLES = 100, SINGLES_MOST = 300, SPARE = 20, KEEP = 30 * DAY, HELD_FOR = 100, TICKETS = 5000, EACH = 100, ALL = 1000, SPACE = 100_000_000;
const AFTER = 30_000, AGAIN = 10 * 60_000, TICK = 10_000, ANSWER = 20_000, CHANGES = 200, OWED = 500, STEADY = 1.1, LONGEST = 5 * 60_000, SAVE_DAYS = 5 * 60_000, WAIT = 10_000;
const hash = (value) => createHash("sha256").update(value).digest("base64url");
const isKey = (value) => typeof value === "string" && value.length === 43 && b64(unb64(value)) === value;
const isId = (value) => typeof value === "string" && value.length > 0 && value.length <= 64;
const pack = (value, bytes = Buffer.alloc(0)) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head, bytes]); };
const unpack = (frame) => { const end = 4 + frame.readUInt32BE(0); return { ...JSON.parse(frame.subarray(4, end)), bytes: Buffer.from(frame.subarray(end)) }; };
const tidyHolders = (list) => (Array.isArray(list) ? list : []).filter((one) => isKey(one?.door) && isKey(one.ticket)).slice(0, HOLDERS).map(({ door, ticket }) => ({ door, ticket }));

export function startHeld({ folder, data, limits = {}, show, site }) {
  const { after = AFTER, again = AGAIN, every = TICK, space = SPACE, now = Date.now } = limits;
  const root = join(folder, "held"), inDir = join(root, "in"), outDir = join(root, "out"), peopleDir = join(root, "people"), stateFile = join(root, "state.json");
  for (const dir of [root, inDir, outDir, peopleDir]) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const write = (file, value) => { writeFileSync(`${file}.new`, value, { mode: 0o600 }); renameSync(`${file}.new`, file); };
  const state = { outs: {}, holders: {}, holds: {}, days: {}, ranked: 0, ...(existsSync(stateFile) && JSON.parse(readFileSync(stateFile))) };
  const save = () => write(stateFile, JSON.stringify(state));
  const people = new Map(), owners = new Map(), doors = new Map(), collecting = new Set(), nudging = new Set(), greeting = new Map();
  const personFile = (key) => join(peopleDir, hash(key));
  for (const name of readdirSync(peopleDir)) {
    if (name.endsWith(".new")) { rmSync(join(peopleDir, name)); continue; }
    const one = JSON.parse(readFileSync(join(peopleDir, name)));
    people.set(one.key, one);
    for (const single of Object.keys(one.mine)) owners.set(single, one.key);
  }
  const personOf = (key) => { if (!people.has(key)) people.set(key, { key, mine: {}, theirs: [], holders: [], tickets: {}, changes: {}, owes: [], able: false, willing: false }); return people.get(key); };
  const saveOne = (one) => write(personFile(one.key), JSON.stringify(one));
  const inFile = (key, id) => join(inDir, hash(`${key} ${id}`)), outFile = (id) => join(outDir, hash(id));
  const willing = () => data.holds !== false;
  const ask = (key, value) => site.callSite(key, value);
  const quietly = (work) => void work.catch(() => {});
  let net = null, since = 0, timer = null, ticked = 0, savedDays = 0, opening = Promise.resolve(), stopped = false;

  async function give(one, count) {
    const made = await newSingles(Math.max(0, count));
    Object.assign(one.mine, made);
    for (const single of Object.keys(made)) owners.set(single, one.key);
    for (const old of Object.keys(one.mine).slice(0, -SINGLES_MOST)) spend(one, old);
    saveOne(one);
    return Object.keys(made);
  }
  function spend(one, single) { delete one.mine[single]; owners.delete(single); }
  function holdersFor(one) {
    return Object.entries(state.holders).filter(([key, { told }]) => one.tickets[key] && told.includes(hash(one.tickets[key]))).map(([key, { door }]) => ({ door, ticket: one.tickets[key] }));
  }
  function learn(one, { keys, holders, holds }) {
    one.able = true;
    if (typeof holds === "boolean") one.willing = holds;
    if (Array.isArray(holders)) one.holders = tidyHolders(holders);
    if (Array.isArray(keys)) one.theirs = [...new Set([...one.theirs, ...keys.filter(isKey)])].slice(0, SINGLES);
  }

  function greet(key) {
    if (!greeting.has(key)) greeting.set(key, (async () => {
      const one = personOf(key), holders = holdersFor(one);
      saveOne(one);
      const reply = await ask(key, { ask: "held-keys", have: one.theirs.length, holders, holds: willing(), wants: Object.hasOwn(state.holders, key) });
      if (!reply.ok || people.get(key) !== one) return;
      learn(one, reply);
      saveOne(one);
      const ids = [...one.owes];
      if (ids.length && (await ask(key, { ask: "held-got", ids })).ok) { one.owes = one.owes.filter((id) => !ids.includes(id)); saveOne(one); }
      if (state.holders[key]) await askToHold(key);
      await choose();
      await tellTickets();
      if (state.holders[key]) await collect(key);
    })().catch(() => {}).finally(() => greeting.delete(key)));
    return greeting.get(key);
  }
  const rank = (key) => total(state.days[key] ?? {}, now()) * (state.holders[key] ? STEADY : 1);
  let choosing = Promise.resolve();
  const choose = () => (choosing = choosing.catch(() => {}).then(pick));
  async function pick() {
    const able = [...people.values()].filter((one) => one.able && one.willing && site.isLinked(one.key)).map((one) => one.key).sort((a, b) => rank(b) - rank(a));
    const daily = now() - state.ranked > DAY, short = Object.keys(state.holders).length < HOLDERS;
    if (!daily && !short) return;
    const wanted = (short ? able : able.slice(0, HOLDERS)).filter((key) => !state.holders[key] && site.isHere(key));
    if (daily) { state.ranked = now(); save(); }
    let changed = false;
    for (const key of wanted) {
      if (Object.keys(state.holders).length >= HOLDERS + (daily ? HOLDERS : 0)) break;
      await askToHold(key);
    }
    for (const key of Object.keys(state.holders).sort((a, b) => rank(b) - rank(a)).slice(HOLDERS)) { dropHolder(key); if (site.isHere(key)) quietly(ask(key, { ask: "held-unwanted" })); changed = true; }
    if (changed) tellHolders();
  }
  const ticketsAt = (holder) => [...people.values()].filter((one) => one.able && one.key !== holder && site.isLinked(one.key)).map((one) => {
    if (!one.tickets[holder]) { one.tickets[holder] = randomBytes(32).toString("base64url"); saveOne(one); }
    return hash(one.tickets[holder]);
  });
  async function askToHold(key) {
    const tickets = ticketsAt(key), reply = await ask(key, { ask: "held-for", tickets }).catch(() => null);
    if (!reply) return false;
    if (reply.ok !== true || !isKey(reply.door)) { const had = Boolean(state.holders[key]); dropHolder(key); personOf(key).willing = false; saveOne(personOf(key)); if (had) tellHolders(); return false; }
    const before = state.holders[key]?.told ?? [];
    state.holders[key] = { door: reply.door, told: tickets };
    save();
    tellHolders([...people.values()].filter((one) => one.tickets[key] && tickets.includes(hash(one.tickets[key])) && !before.includes(hash(one.tickets[key]))));
    return true;
  }
  function dropHolder(key) {
    if (!state.holders[key]) return;
    delete state.holders[key];
    for (const one of people.values()) if (one.tickets[key]) { delete one.tickets[key]; saveOne(one); }
    save();
  }
  async function tellTickets() {
    for (const [key, one] of Object.entries(state.holders)) if (site.isHere(key) && one.told.join() !== ticketsAt(key).join()) await askToHold(key);
  }
  function tellHolders(list = people.values()) {
    for (const one of list) if (one.able && site.isHere(one.key) && site.isLinked(one.key)) { const holders = holdersFor(one); saveOne(one); quietly(ask(one.key, { ask: "held-by", holders })); }
  }

  const waitsAll = () => Object.values(state.holds).flatMap((one) => one.waits);
  function dropWaits(key, test) {
    const one = state.holds[key];
    for (const wait of one.waits.filter(test)) rmSync(inFile(key, wait.id), { force: true });
    one.waits = one.waits.filter((wait) => !test(wait));
  }
  function endHold(key) {
    if (!state.holds[key]) return;
    dropWaits(key, () => true);
    delete state.holds[key];
    save();
    doors.get(key)?.stop();
    doors.delete(key);
  }
  function openDoors() {
    opening = opening.then(async () => {
      for (const key of Object.keys(state.holds)) {
        const here = net;
        if (!here || doors.has(key)) continue;
        const door = await here.open(await doorOf(key), { most: 10, waiting: 40, onCaller: (socket) => void takeIn(key, socket) });
        if (net !== here || !state.holds[key]) await door.stop(); else doors.set(key, door);
      }
    }).catch((e) => site.trouble(e));
    return opening;
  }
  const doorOf = async (key) => pairOfKeys(await derive(unb64(data.me.secret), `hold ${key}`));
  async function takeIn(key, socket) {
    for (let count = 0; count < ALL; count++) {
      const frame = await firstFrame(socket, WAIT);
      if (!frame) return;
      let ok = false;
      if (frame.length <= SEALED_MOST + 500) try { ok = keep(key, unpack(frame)); } catch {}
      if (!ok) { socket.write(pack({ ok })); return void socket.end(); }
      socket.write(pack({ ok }));
      socket.resume();
      if (site.isHere(key)) quietly(ask(key, { ask: "held-waits" }));
    }
    socket.end();
  }
  function keep(key, { ticket, bytes }) {
    const one = state.holds[key], from = isKey(ticket) && hash(ticket);
    if (!one || !willing() || !from || !one.tickets.includes(from) || !isSealed(bytes)) return false;
    const id = hash(bytes);
    if (one.waits.some((wait) => wait.id === id)) return true;
    if (one.waits.length >= ALL || one.waits.filter((wait) => wait.from === from).length >= EACH || waitsAll().reduce((sum, wait) => sum + wait.size, bytes.length) > space) return false;
    writeFileSync(inFile(key, id), bytes, { mode: 0o600 });
    one.waits.push({ id, from, at: now(), size: bytes.length });
    save();
    return true;
  }

  async function collect(key) {
    if (collecting.has(key)) return;
    collecting.add(key);
    try {
      const skip = [];
      for (let done; site.isHere(key);) {
        const reply = await ask(key, { ask: "held-take", ...(done && { done }), ...(skip.length && { skip }) });
        if (!reply.ok || !isId(reply.wait) || reply.wait === done || skip.includes(reply.wait)) return;
        if (await openOne(reply.bytes)) done = reply.wait; else { done = undefined; skip.push(reply.wait); }
      }
    } catch {} finally { collecting.delete(key); }
  }
  let turn = Promise.resolve();
  const openOne = (bytes) => (turn = turn.catch(() => {}).then(async () => {
    if (!isSealed(bytes)) return true;
    const single = singleOf(bytes), one = people.get(owners.get(single));
    if (!one || !site.isLinked(one.key)) return true;
    let value;
    try { value = await openFrom({ mine: data.me, theirPub: one.key, secret: one.mine[single], bytes }); } catch { return true; }
    if (!Object.hasOwn(one.mine, single)) return true;
    try {
      const { call } = value;
      if (isId(call?.id)) {
        const reply = site.take(one.key, call);
        if (reply?.full === true) return false;
        if (reply?.ok) one.owes = [...new Set([...one.owes, call.id])].slice(-OWED);
      }
      learn(one, value);
      if (Array.isArray(value.got)) settle(one.key, value.got);
    } catch (e) { site.trouble(e); }
    spend(one, single);
    saveOne(one);
    nudge(one.key);
    return true;
  }));

  function dropOut(id) { delete state.outs[id]; rmSync(outFile(id), { force: true }); }
  function settle(key, ids) {
    for (const id of ids.slice(0, OWED)) if (isId(id)) { if (state.outs[id]?.key === key) dropOut(id); site.got(key, id); }
    save();
  }
  async function sealOne(one, id, call) {
    const single = one.theirs[0], outstanding = Object.keys(one.mine).length, owed = [...one.owes];
    if (!single) return false;
    one.theirs = one.theirs.slice(1);
    const keys = await give(one, Math.min(SPARE, SINGLES - outstanding)), holders = holdersFor(one);
    saveOne(one);
    if (call) site.sealed(one.key, id);
    const bytes = await sealTo({ mine: data.me, theirPub: one.key, single, value: { at: now(), holds: willing(), keys, holders, ...(owed.length && { got: owed }), ...(call && { call: { ...call, id } }) } });
    write(outFile(id), bytes);
    state.outs[id] = { key: one.key, single, at: now(), with: [], got: owed, ...(!call && { bare: true }) };
    save();
    return true;
  }
  async function nudge(key) {
    const one = people.get(key);
    if (!net || stopped || !one?.able || nudging.has(key) || !site.isLinked(key) || site.isHere(key) || now() - Math.max(one.seen ?? 0, since) < after) return;
    nudging.add(key);
    try {
      const pending = site.pending(key), ids = new Set(pending.map(({ id }) => id));
      for (const [id, out] of Object.entries(state.outs)) if (out.key === key && ((!out.bare && !ids.has(id)) || now() - out.at > KEEP)) dropOut(id);
      if (!one.holders.length) return;
      for (const { id, value } of pending) if (!state.outs[id] && !(await sealOne(one, id, value))) break;
      const mine = () => Object.entries(state.outs).filter(([, out]) => out.key === key);
      if (one.owes.length && !mine().some(([, out]) => out.got.length)) await sealOne(one, randomUUID(), null);
      const due = mine().filter(([, out]) => one.holders.filter(({ door }) => out.with.includes(door)).length < Math.min(ENOUGH, one.holders.length) && now() - (out.tried ?? 0) >= again);
      if (!due.length) return;
      for (const [, out] of due) out.tried = now();
      await Promise.all(one.holders.map((holder) => leaveWith(holder, due.filter(([, out]) => !out.with.includes(holder.door)))));
      for (const [id, out] of due) if (out.with.length && state.outs[id]) {
        one.owes = one.owes.filter((owed) => !out.got.includes(owed));
        out.got = [];
        if (out.bare) dropOut(id);
      }
      saveOne(one);
      save();
    } catch (e) { site.trouble(e); } finally { nudging.delete(key); }
  }
  async function leaveWith({ door, ticket }, outs) {
    if (!outs.length || !net) return;
    let late;
    const calling = net.call(unb64(door), pairOfKeys(randomBytes(32))), socket = await Promise.race([calling, new Promise((done) => { late = setTimeout(done, ANSWER, null); })]);
    clearTimeout(late);
    if (!socket) return void calling.then((opened) => opened?.destroy());
    for (const [id, out] of outs) {
      if (socket.destroyed) return;
      if (!state.outs[id]) continue;
      const answered = firstFrame(socket, ANSWER);
      socket.resume();
      socket.write(pack({ ticket }, readFileSync(outFile(id))));
      const frame = await answered;
      if (!frame) break;
      if (unpack(frame).ok !== true) break;
      out.with.push(door);
      if (!out.bare) site.left(out.key, id);
    }
    socket.destroy();
  }

  function tidy() {
    for (const key of [...people.keys()]) if (!site.isLinked(key)) forget(key);
    for (const one of people.values()) {
      const old = Object.values(one.changes).filter((change) => change.text !== undefined && now() - change.since > KEEP);
      for (const change of old) delete change.text;
      if (old.length) saveOne(one);
    }
    for (const key of Object.keys(state.holds)) {
      if (!site.isLinked(key)) endHold(key);
      else if (state.holds[key].waits.some((wait) => now() - wait.at > KEEP)) { dropWaits(key, (wait) => now() - wait.at > KEEP); save(); }
    }
  }
  function forget(key) {
    const one = people.get(key), held = Boolean(state.holders[key]);
    if (one) for (const single of Object.keys(one.mine)) owners.delete(single);
    people.delete(key);
    rmSync(personFile(key), { force: true });
    for (const [id, out] of Object.entries(state.outs)) if (out.key === key) dropOut(id);
    delete state.days[key];
    dropHolder(key);
    endHold(key);
    save();
    if (held) tellHolders();
    quietly(tellTickets());
  }
  function tick() {
    const at = now(), spent = Math.min(at - ticked, LONGEST);
    ticked = at;
    tidy();
    quietly(tellTickets());
    for (const key of people.keys()) {
      if (site.isHere(key)) { people.get(key).seen = at; addOnline((state.days[key] ??= {}), spent, at); } else quietly(nudge(key));
    }
    if (at - savedDays > SAVE_DAYS) { savedDays = at; save(); quietly(choose()); }
  }

  const answers = {
    async "held-keys"(one, call) {
      learn(one, call);
      if (call.wants === false) endHold(one.key);
      const keys = await give(one, SINGLES - (Number.isInteger(call.have) && call.have >= 0 ? call.have : 0)), holders = holdersFor(one);
      saveOne(one);
      quietly(choose().then(() => tellTickets()));
      return { ok: true, keys, holders, holds: willing() };
    },
    async "held-for"({ key }, { tickets }) {
      if (!willing() || !Array.isArray(tickets) || tickets.length > TICKETS || !tickets.every(isKey) || (!state.holds[key] && Object.keys(state.holds).length >= HELD_FOR)) return { ok: false };
      state.holds[key] = { waits: [], ...state.holds[key], tickets };
      dropWaits(key, (wait) => !tickets.includes(wait.from));
      save();
      await openDoors();
      return { ok: true, door: b64((await doorOf(key)).publicKey) };
    },
    async "held-by"(one, { holders }) { one.holders = tidyHolders(holders); saveOne(one); return { ok: true }; },
    async "held-got"({ key }, { ids }) { if (Array.isArray(ids)) settle(key, ids); return { ok: true }; },
    async "held-waits"({ key }) { if (state.holders[key]) quietly(collect(key)); return { ok: true }; },
    async "held-unwanted"({ key }) { endHold(key); return { ok: true }; },
    async "held-ended"(one) { dropHolder(one.key); one.willing = false; saveOne(one); tellHolders(); quietly(choose()); return { ok: true }; },
    async "held-take"({ key }, { done, skip }) {
      const one = state.holds[key];
      if (!one) return { ok: false };
      if (isId(done)) { dropWaits(key, (wait) => wait.id === done); save(); }
      dropWaits(key, (wait) => !existsSync(inFile(key, wait.id)));
      const passed = new Set(Array.isArray(skip) ? skip.slice(0, ALL) : []), wait = one.waits.find(({ id }) => !passed.has(id));
      return wait ? { ok: true, wait: wait.id, bytes: readFileSync(inFile(key, wait.id)) } : { ok: true };
    },
  };

  return {
    asks: (name) => Object.hasOwn(answers, name),
    answer: async (key, call) => (site.isLinked(key) ? answers[call.ask](personOf(key), call) : { ok: false }),
    arrived(key) { if (site.isLinked(key)) quietly(greet(key)); },
    gone(key) { const one = people.get(key); if (one) { one.seen = now(); saveOne(one); } },
    nudge: (key) => quietly(nudge(key)),
    connect(session) {
      net = session.net;
      since = ticked = now();
      timer = setInterval(tick, every);
      timer.unref();
      return openDoors();
    },
    async disconnect() {
      net = null;
      clearInterval(timer);
      await opening;
      await Promise.all([...doors.values()].map((door) => door.stop()));
      doors.clear();
      save();
    },
    stop() { stopped = true; clearInterval(timer); save(); },
    single: (id) => state.outs[id]?.single,
    sent(key, id) { if (state.outs[id]?.key === key) { dropOut(id); save(); } },
    spent(key, single) { const one = people.get(key); if (one && isKey(single) && Object.hasOwn(one.mine, single)) { spend(one, single); saveOne(one); } },
    changed(key, id, at, change, arrived) {
      const one = personOf(key), last = one.changes[id];
      if (last && last.at >= at) return false;
      delete one.changes[id];
      one.changes[id] = { at, ...(arrived && !change.gone ? {} : change), since: now() };
      one.changes = Object.fromEntries(Object.entries(one.changes).slice(-CHANGES));
      saveOne(one);
      return true;
    },
    changeOf: (key, id) => people.get(key)?.changes[id],
    applied(key, id) { const change = people.get(key)?.changes[id]; if (change?.text !== undefined) { delete change.text; saveOne(people.get(key)); } },
    forget,
    holding: willing,
    set(on) {
      data.holds = on;
      if (!on) for (const key of Object.keys(state.holds)) { endHold(key); if (site.isHere(key)) quietly(ask(key, { ask: "held-ended" })); }
      for (const one of people.values()) if (one.able && site.isHere(one.key)) quietly((greeting.get(one.key) ?? Promise.resolve()).then(() => greet(one.key)));
      show();
    },
  };
}
