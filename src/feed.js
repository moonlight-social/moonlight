import { createHash, randomBytes, randomInt } from "node:crypto";
import { chmodSync, createReadStream, createWriteStream, existsSync, mkdirSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import Corestore from "corestore";
import Hypercore from "hypercore";
import Hyperdrive from "hyperdrive";
import Hyperswarm from "hyperswarm";
import sodium from "sodium-universal";
import { opening, seal, SEALED_MORE, sealing } from "./seal.js";

const LIST_WITHIN = 20_000, LOOK_AGAIN = 5_000, LOOK_SLOWEST = 60_000, REDIAL = 5_000, REDIALS = 5, SHORT_AFTER = 10_000, NEWEST = 500, READERS = 256, NOT_HERE = 1;
const PIECE = 65_536, PADDING = 8, SEALS = 2, NOTE_MOST = 1_000_000, ENTRIES_MOST = 500, NOTES_MOST = 150, LIST_MOST = 200_000_000, OFFSET_MOST = 2 ** 31, COMPACT_AFTER = 50_000_000, CLEAR_AGAIN = 200;
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const storeIn = (folder) => { mkdirSync(folder, { recursive: true, mode: 0o700 }); chmodSync(folder, 0o700); return new Corestore(folder); };
const oneAtATime = () => { let last = Promise.resolve(); return (work) => (last = last.catch(() => {}).then(work)); };
const claimOf = (who) => Buffer.from(`moonlight feed ${who}`);
function claim(who, { publicKey, secretKey }) {
  const proof = Buffer.alloc(sodium.crypto_sign_BYTES);
  sodium.crypto_sign_detached(proof, claimOf(who), secretKey);
  return { by: hex(publicKey), proof: hex(proof) };
}
export function isClaimed(who, { key, by, proof }) {
  if (![[by, 64], [proof, 128]].every(([text, size]) => typeof text === "string" && text.length === size && /^[0-9a-f]+$/.test(text))) return false;
  const signer = Buffer.from(by, "hex");
  return hex(Hypercore.key(signer)) === key && sodium.crypto_sign_verify_detached(Buffer.from(proof, "hex"), claimOf(who), signer);
}
function isSound(path, blob) {
  if (!blob || ![blob.byteOffset, blob.blockOffset, blob.blockLength, blob.byteLength].every((n) => Number.isSafeInteger(n) && n >= 0)) return false;
  const fewest = Math.ceil(blob.byteLength / PIECE);
  return blob.blockOffset + blob.blockLength < OFFSET_MOST && blob.byteLength < OFFSET_MOST * PIECE && blob.byteLength > 0 && (!path.endsWith(".json") || blob.byteLength <= NOTE_MOST) && blob.blockLength >= fewest && blob.blockLength <= fewest + SEALS;
}
async function listed(drive, opts, most = Infinity) {
  const found = new Map();
  for await (const { key, value } of drive.list("/", opts)) {
    if (found.size === most) throw new Error("too many entries");
    found.set(key, value);
  }
  return found;
}
const rangesOf = (entries) => [...entries.values()].filter((entry) => entry.blob?.blockLength).map(({ blob }) => [blob.blockOffset, blob.blockOffset + blob.blockLength]).sort((a, b) => a[0] - b[0]);
async function clearOutside(core, ranges) {
  let at = 0;
  for (const [from, to] of [...ranges, [core.length, core.length]]) {
    const until = Math.min(from, core.length);
    if (until > at) await core.clear(at, until);
    at = Math.max(at, to);
  }
}
const rawBlock = (core, index) => core.get(index, { wait: false, decrypt: false }).catch(() => null);

export function ownFeeds({ folder, who, held, save }) {
  const store = storeIn(folder), feeds = new Map(), inTurn = oneAtATime(), places = new Set(), callers = new Map();
  let server = null, sent = 0;
  const open = (name) => {
    if (!feeds.has(name)) feeds.set(name, (async () => {
      if (!held[name]) { held[name] = { turn: 0, secret: hex(randomBytes(32)) }; save(); }
      const { turn, secret } = held[name], drive = new Hyperdrive(store.namespace(`${name} ${turn}`), { encryptionKey: Buffer.from(secret, "hex") });
      await drive.ready();
      const { core } = await drive.getBlobs();
      core.on("upload", (_, bytes) => { sent += bytes; });
      return { drive, core, ranges: rangesOf(await listed(drive)) };
    })());
    return feeds.get(name);
  };
  async function startAgain(name) {
    const { drive } = await open(name);
    feeds.delete(name);
    held[name] = { turn: held[name].turn + 1, secret: hex(randomBytes(32)) };
    save();
    await drive.purge();
  }
  return {
    has: (name) => Object.hasOwn(held, name),
    keyOf: async (name) => { const { drive } = await open(name); return { name, key: hex(drive.key), secret: held[name].secret, ...(!drive.core.length && { empty: true }), ...claim(who, drive.core.keyPair) }; },
    write: (name, { notes, files }) => inTurn(async () => {
      if ((await open(name)).drive.core.byteLength > LIST_MOST / 2) await startAgain(name);
      const feed = await open(name), { drive, core } = feed, had = await listed(drive);
      for (const [path, { from, key }] of files) {
        if (had.has(path) || !existsSync(from)) continue;
        await pipeline([createReadStream(from), ...(key ? [sealing(key)] : []), drive.createWriteStream(path)]);
      }
      for (const [path, { open: seen, key, secret }] of notes) {
        const mark = createHash("sha256").update(JSON.stringify([seen, key, secret])).digest("base64url");
        if (had.get(path)?.metadata === mark) continue;
        await drive.put(path, Buffer.from(JSON.stringify({ ...seen, ...(key && { sealed: (await seal(Buffer.from(key, "base64url"), secret)).toString("base64") }) })), { metadata: mark });
      }
      let cleared = 0;
      for (const [path, { blob }] of had) if (!notes.has(path) && !files.has(path)) { await drive.del(path); cleared += blob?.byteLength ?? 0; }
      feed.ranges = rangesOf(await listed(drive));
      await clearOutside(core, feed.ranges);
      if (cleared > COMPACT_AFTER) await core.compact().catch(() => {});
    }),
    renew: (name) => inTurn(async () => { if (Object.hasOwn(held, name)) await startAgain(name); }),
    async pick(name) {
      const { core, ranges } = await open(name), blocks = ranges.reduce((sum, [from, to]) => sum + to - from, 0);
      if (!blocks) return null;
      let left = randomInt(blocks), index = 0;
      for (const [from, to] of ranges) { if (left < to - from) { index = from + left; break; } left -= to - from; }
      const block = await rawBlock(core, index);
      return block && { index, is: (bytes) => block.equals(bytes) };
    },
    async connect(net, keys) {
      server = net.dht.createServer({ firewall: (key) => !places.has(hex(key)) });
      server.on("connection", (socket) => {
        const peer = hex(socket.remotePublicKey);
        socket.on("error", () => {});
        if (!places.has(peer)) return socket.destroy();
        callers.get(peer)?.destroy();
        callers.set(peer, socket);
        socket.on("close", () => { if (callers.get(peer) === socket) callers.delete(peer); });
        store.replicate(socket);
      });
      await server.listen(keys);
    },
    async disconnect() {
      for (const socket of callers.values()) socket.destroy();
      places.clear();
      await server?.close().catch(() => {});
      server = null;
    },
    place(peers) {
      for (const peer of [...places]) if (!peers.has(peer)) { places.delete(peer); callers.get(peer)?.destroy(); }
      for (const peer of peers) places.add(peer);
    },
    here: (peer) => callers.has(peer),
    sent: () => sent,
    close: () => inTurn(async () => { for (const feed of feeds.values()) await (await feed).drive.close(); await store.close(); }),
  };
}

export function followedFeeds({ folder, changed, spent, mayPass, diskMax }) {
  const store = storeIn(folder), feeds = new Map(), inTurn = oneAtATime(), direct = new Map(), named = new Map(), guarded = new WeakSet();
  let net = null, swarm = null, timer = null;
  const passes = (feed) => feed.helps && mayPass();
  const passing = () => [...feeds.values()].some(passes);
  function gate(feed, core) {
    const guard = (peer) => {
      if (guarded.has(peer)) return;
      guarded.add(peer);
      const take = peer.onrequest.bind(peer);
      peer.onrequest = async (msg) => (passes(feed) ? take(msg) : void peer.wireNoData.send({ request: msg.id, reason: NOT_HERE }));
      const keep = peer.ondata.bind(peer);
      peer.ondata = async (msg) => (msg.block?.value?.byteLength > PIECE + PADDING ? void peer.stream.destroy() : keep(msg));
    };
    for (const peer of core.peers ?? []) guard(peer);
    core.on("peer-add", guard);
  }
  function join(feed) {
    if (!swarm || feed.session) return;
    feed.found = feed.drive.findingPeers();
    feed.session = swarm.join(feed.drive.discoveryKey, { server: passes(feed), client: true });
    feed.announced = passes(feed);
    swarm.flush().then(feed.found, feed.found);
  }
  const refresh = (feed) => { feed.announced = passes(feed); return feed.session?.refresh({ server: feed.announced, client: true }).catch(() => {}); };
  async function blobsOf(feed) {
    const { core } = await feed.drive.getBlobs(), expected = feed.drive._generateBlobsManifest();
    if (!expected || !core.key.equals(Hypercore.key(expected))) throw new Error("another feed's files");
    feed.sound = true;
    return core;
  }
  const isLong = ({ drive }) => drive.core.byteLength > LIST_MOST;
  async function look(feed) {
    if (isLong(feed)) return void feed.newest?.destroy();
    if (feed.looking) return void (feed.stale = true);
    feed.looking = true;
    try {
      const core = await blobsOf(feed), notes = new Map(), now = new Map([...(await listed(feed.drive, { timeout: LIST_WITHIN }, ENTRIES_MOST))].filter(([path, entry]) => isSound(path, entry.blob)));
      const told = [...now].filter(([path]) => path.endsWith(".json"));
      if (told.length > NOTES_MOST) throw new Error("too many notes");
      await Promise.all(told.map(async ([path, entry]) => {
        const had = feed.notes.get(path), at = entry.blob.blockOffset;
        notes.set(path, had?.at === at ? had : { at, value: JSON.parse(await feed.drive.blobs.get(entry.blob, { timeout: LIST_WITHIN })) });
      }));
      if (feed.closed) return;
      Object.assign(feed, { entries: now, notes, core, behind: false });
      await clearOutside(core, rangesOf(now));
      carry(feed);
      changed(feed.who);
    } catch { feed.behind = true; } finally {
      feed.looking = false;
      if (feed.stale && !feed.closed) { feed.stale = false; look(feed); }
    }
  }
  const files = (feed) => [...feed.entries].filter(([path, entry]) => path.startsWith("/media/") && entry.blob).sort((a, b) => b[1].blob.blockOffset - a[1].blob.blockOffset);
  const isShort = (feed) => (feed.bringing > 0 || feed.loads.some((load) => !load.done)) && Date.now() - Math.max(feed.got ?? 0, feed.asked ?? 0) > SHORT_AFTER;
  function load(feed, blob) {
    const range = feed.core.download({ start: blob.blockOffset, end: blob.blockOffset + blob.blockLength }), one = { done: false, destroy: () => range.destroy() };
    range.done().then(() => { one.done = true; }, () => {});
    feed.asked = Date.now();
    feed.loads.push(one);
  }
  function carry(feed) {
    for (const load of feed.loads.splice(0)) load.destroy();
    feed.carried = 0;
    if (!feed.helps || !feed.core) return;
    let room = diskMax() - [...feeds.values()].reduce((sum, other) => sum + (other === feed ? 0 : other.carried), 0);
    for (const [, { blob }] of files(feed)) {
      const takes = blob.blockLength * PIECE;
      if (takes > room) { feed.core.clear(blob.blockOffset, blob.blockOffset + blob.blockLength).catch(() => {}); continue; }
      room -= takes;
      feed.carried += takes;
      load(feed, blob);
    }
  }
  async function open(who, { name, key, secret }, helps) {
    const drive = new Hyperdrive(store.session(), Buffer.from(key, "hex"), { encryptionKey: Buffer.from(secret, "hex") });
    const feed = { who, name, key, drive, helps, entries: new Map(), notes: new Map(), loads: [], carried: 0, behind: true };
    feeds.set(key, feed);
    gate(feed, drive.core);
    await drive.ready();
    gate(feed, drive.core);
    drive.core.on("append", () => look(feed));
    drive.core.on("peer-add", () => { drive.update({ wait: true }).then(() => feed.behind && look(feed), () => {}); });
    blobsOf(feed).then((core) => { gate(feed, core); core.on("upload", (_, bytes) => { spent(bytes); }); core.on("download", () => { feed.got = Date.now(); }); }, () => {});
    feed.newest = drive.core.download({ start: Math.max(0, drive.core.length - NEWEST), end: -1 });
    join(feed);
    if (drive.core.length) look(feed);
  }
  async function shut(feed) {
    feed.closed = true;
    feeds.delete(feed.key);
    for (const load of feed.loads) load.destroy();
    await feed.session?.destroy().catch(() => {});
    await (feed.sound ? feed.drive : feed.drive.core).purge().catch(() => {});
  }
  function dial(who) {
    const line = direct.get(who);
    if (!line || line.socket || !net) return;
    const socket = (line.socket = net.dht.connect(line.peer, { keyPair: swarm.keyPair }));
    socket.on("error", () => {});
    socket.on("open", () => { line.tries = 0; store.replicate(socket); });
    socket.on("close", () => {
      line.socket = null;
      if (direct.get(who) === line && ++line.tries < REDIALS) line.timer = setTimeout(dial, REDIAL * line.tries, who).unref();
    });
  }
  function hangUp(who) {
    const line = direct.get(who);
    direct.delete(who);
    clearTimeout(line?.timer);
    line?.socket?.destroy();
  }
  function clearSoon(feed) {
    if (feed.clearing || feed.closed || feed.bringing || !feed.unwanted?.size) return;
    if (feed.core.peers.some((peer) => peer.inflight)) { clearTimeout(feed.clearLater); feed.clearLater = setTimeout(clearSoon, CLEAR_AGAIN, feed).unref(); return; }
    feed.clearing = clearNow(feed).catch(() => {}).finally(() => { feed.clearing = null; clearSoon(feed); });
  }
  async function clearNow(feed) {
    const blobs = [...feed.unwanted.values()];
    feed.unwanted.clear();
    for (const blob of blobs) {
      const until = Math.min(blob.blockOffset + blob.blockLength, feed.core.length);
      if (until > blob.blockOffset) await feed.core.clear(blob.blockOffset, until);
      feed.cleared = (feed.cleared ?? 0) + blob.byteLength;
    }
    if (feed.cleared < COMPACT_AFTER) return;
    feed.cleared = 0;
    await feed.core.compact();
  }
  const of = (who) => [...feeds.values()].filter((feed) => feed.who === who);
  function settle() {
    if (!swarm) return;
    for (const feed of feeds.values()) if (feed.session && feed.announced !== passes(feed)) refresh(feed);
    if (!passing()) for (const socket of swarm.connections) if (!socket.isInitiator) socket.destroy();
  }
  return {
    set: (who, keys, { helps = false } = {}) => inTurn(async () => {
      for (const feed of of(who)) if (!keys.some((k) => k.key === feed.key)) await shut(feed);
      for (const key of keys) {
        const feed = feeds.get(key.key);
        if (!feed) await open(who, key, helps);
        else if (feed.helps !== helps) { feed.helps = helps; carry(feed); }
      }
      settle();
    }),
    dial(who, peer) {
      if (!peer) return hangUp(who);
      const line = direct.get(who);
      if (line && hex(line.peer) === hex(peer)) { line.tries = 0; clearTimeout(line.timer); return dial(who); }
      hangUp(who);
      direct.set(who, { peer, tries: 0, socket: null });
      dial(who);
    },
    known: (who, empty = []) => { const mine = of(who); return mine.length > 0 && mine.every((feed) => feed.core || empty.includes(feed.key)); },
    notes: (who) => of(who).flatMap((feed) => [...feed.notes].map(([path, { value }]) => ({ feed: feed.name, path, value }))),
    file: (who, id) => of(who).some((feed) => feed.entries.has(`/media/${id}`)),
    async bring(who, id, size, to, key, signal) {
      const feed = of(who).find((one) => one.entries.has(`/media/${id}`)), { blob } = feed.entries.get(`/media/${id}`);
      if (blob.byteLength !== size + (key ? SEALED_MORE : 0)) throw new Error("another size");
      feed.unwanted?.delete(id);
      feed.bringing = (feed.bringing ?? 0) + 1;
      try {
        await feed.clearing;
        feed.asked = Date.now();
        await pipeline([feed.drive.blobs.createReadStream(blob), ...(key ? [opening(key, blob.byteLength)] : []), createWriteStream(to, { mode: 0o600 })], { signal });
      } finally { feed.bringing--; clearSoon(feed); }
    },
    letGo(who, id) {
      const feed = of(who).find((one) => one.entries.has(`/media/${id}`));
      if (!feed || feed.helps) return;
      (feed.unwanted ??= new Map()).set(id, feed.entries.get(`/media/${id}`).blob);
      clearSoon(feed);
    },
    async block(who, name, index) {
      const feed = of(who).find((one) => one.name === name);
      return feed?.core && feed.helps ? rawBlock(feed.core, index) : null;
    },
    lacks: (who) => { const mine = of(who); return !mine.length || mine.some((feed) => feed.behind || !feed.drive.core.length); },
    drive: (who) => of(who)[0]?.drive,
    peer: () => (swarm ? hex(swarm.keyPair.publicKey) : null),
    announcing: (who) => of(who).some((feed) => Boolean(swarm?.status(feed.drive.discoveryKey)?.isServer)),
    carried: (who) => of(who).reduce((sum, feed) => sum + feed.carried, 0),
    complete: (who) => of(who).every((feed) => files(feed).every(([, { blob }]) => feed.core.contiguousLength >= 0 && feed.core.core.bitfield.findFirst(false, blob.blockOffset) >= blob.blockOffset + blob.blockLength)),
    settle,
    seek(who, peers) {
      const wanted = of(who).some((feed) => feed.behind || !feed.drive.core.peers.length) ? peers : [];
      for (const peer of named.get(who) ?? []) if (!wanted.includes(peer)) swarm?.leavePeer(Buffer.from(peer, "hex"));
      for (const peer of wanted) swarm?.joinPeer(Buffer.from(peer, "hex"));
      named.set(who, wanted);
      if (wanted.length) for (const feed of of(who)) Object.assign(feed, { wait: LOOK_AGAIN / 2, next: 0 });
    },
    recarry() { for (const feed of feeds.values()) carry(feed); },
    async connect(given) {
      net = given;
      swarm = new Hyperswarm({ dht: net.dht, maxPeers: READERS });
      const allow = swarm.server.firewall;
      swarm.server.firewall = (peer, payload, address) => !passing() || allow(peer, payload, address);
      swarm.on("connection", (socket) => { socket.on("error", () => {}); if (!socket.isInitiator && !passing()) return socket.destroy(); store.replicate(socket); });
      for (const feed of feeds.values()) join(feed);
      timer = setInterval(() => {
        for (const feed of feeds.values()) {
          if (!feed.behind && feed.drive.core.peers.length && !isShort(feed)) { feed.wait = LOOK_AGAIN; continue; }
          if (Date.now() < (feed.next ?? 0)) continue;
          feed.wait = Math.min(LOOK_SLOWEST, (feed.wait ?? LOOK_AGAIN / 2) * 2);
          feed.next = Date.now() + feed.wait;
          refresh(feed);
          if (feed.behind && feed.drive.core.length) look(feed);
        }
      }, LOOK_AGAIN);
      timer.unref();
    },
    async disconnect() {
      clearInterval(timer);
      named.clear();
      for (const who of [...direct.keys()]) hangUp(who);
      const was = swarm;
      swarm = net = null;
      for (const feed of feeds.values()) feed.session = null;
      if (!was) return;
      for (const socket of was.connections) socket.destroy();
      await was.destroy().catch(() => {});
    },
    close: () => inTurn(async () => { for (const feed of feeds.values()) { feed.closed = true; await feed.drive.close().catch(() => {}); } await store.close(); }),
  };
}
