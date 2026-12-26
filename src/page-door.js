import { firstFrame } from "./flock.js";
import { pairOfKeys } from "./holepunch.js";
import { b64, derive, shared, unb64 } from "./seal.js";
import { isAuthor, isHex, tagOf } from "./signed.js";
import { dayOf, toPerson } from "./stamp.js";

const MOST = 20, WAITING = 100, SAY_WITHIN = 10_000, REPLY_WITHIN = 20_000;
const visitorPair = async (me, key) => pairOfKeys(await derive(await shared(me, key), "visitor"));
const holding = async (me, key, by, visits) => b64(await derive(await shared(me, key), `page door ${by} ${visits}`));
const pack = (value) => Buffer.from(JSON.stringify(value));
const parse = (frame) => { try { return JSON.parse(frame) ?? {}; } catch { return {}; } };

export async function pageDoor({ data, author, flock, flat, show, stamps, plainFollows }) {
  const pair = pairOfKeys(await derive(unb64(data.me.secret), "page door"));
  let open = null, by = null, turn = Promise.resolve();
  const wanted = () => data.openFollow && Boolean(data.listed);
  function roomToday() {
    if (data.doorToday?.day !== dayOf()) data.doorToday = { day: dayOf(), plain: 0 };
    return data.doorToday.plain++ < plainFollows;
  }
  async function answer(socket) {
    const ask = parse(await firstFrame(socket, SAY_WITHIN));
    if (socket.destroyed || !wanted()) return socket.destroy();
    if (ask.who === true) return socket.end(pack({ key: data.me.pub, ...author.claim, visits: flock.myVisits }));
    const { follow: key } = ask;
    if (!flock.isPub(key) || key === data.me.pub || data.blocked[key] || !(await visitorPair(data.me, key)).publicKey.equals(socket.remotePublicKey)) return socket.destroy();
    const proof = await holding(data.me, key, author.by, flock.myVisits), follows = flock.book.has(key);
    if (!wanted() || data.blocked[key] || (data.people[key] && !data.people[key].following && !follows)) return socket.destroy();
    if (!follows && !(await stamps.holds(toPerson(key, data.me.pub), ask.work)) && !roomToday()) return socket.destroy();
    if (!wanted() || data.blocked[key] || (data.people[key] && !data.people[key].following && !flock.book.has(key))) return socket.destroy();
    if (!flock.book.has(key)) { flock.follow(key, flat(ask.name, 40), true); show(); }
    socket.end(pack({ ok: true, proof }));
  }
  const settle = (session) => (turn = turn.then(async () => {
    const wants = Boolean(session?.net) && wanted();
    if (open && (!wants || by !== session)) { await open.stop(); open = by = null; }
    if (wants && !open) { open = await session.net.open(pair, { most: MOST, waiting: WAITING, onCaller: (socket) => { answer(socket).catch(() => socket.destroy()); } }); by = session; }
  }).catch(() => { open = by = null; }));
  return { key: pair.publicKey.toString("hex"), settle };
}

async function say(net, door, keys, value) {
  const socket = await net.call(Buffer.from(door, "hex"), keys);
  if (!socket) return null;
  try { socket.write(pack(value)); const frame = await firstFrame(socket, REPLY_WITHIN); return frame && parse(frame); } finally { socket.destroy(); }
}
export async function followThrough(net, { door, by, who }, { me, name, isPub, mayAsk, stamps }) {
  const told = await say(net, door, undefined, { who: true });
  if (!told || !isPub(told.key) || !isPub(told.visits) || told.by !== by || !isHex(told.proof, 128) || tagOf(told.key) !== who || !isAuthor(told.key, told)) return null;
  if (!mayAsk(told.key)) return { key: told.key, visits: null };
  const work = await stamps.make(toPerson(me.pub, told.key)).catch(() => "");
  const reply = await say(net, door, await visitorPair(me, told.key), { follow: me.pub, name, work });
  return reply?.ok === true && reply.proof === (await holding(me, told.key, by, told.visits)) ? { key: told.key, visits: told.visits } : null;
}
