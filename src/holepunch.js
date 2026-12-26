import HyperDHT from "hyperdht";
import sodium from "sodium-universal";

const ANNOUNCE_AGAIN = 30_000;

export const pairOfKeys = (seed) => HyperDHT.keyPair(Buffer.from(seed));

export function sealingPub(notePub) {
  const pub = Buffer.alloc(32);
  sodium.crypto_sign_ed25519_pk_to_curve25519(pub, notePub);
  return pub;
}
export function sealingSecret(noteSecret) {
  const secret = Buffer.alloc(32);
  sodium.crypto_sign_ed25519_sk_to_curve25519(secret, noteSecret);
  return secret;
}

function recheckLocalAddresses(dht) {
  const check = dht.validateLocalAddresses.bind(dht);
  dht.validateLocalAddresses = async (addresses) => {
    const reached = await check(addresses);
    for (const address of addresses) if (!reached.includes(address)) dht._validatedLocalAddresses.delete(address.host);
    return reached;
  };
}

export async function joinHolepunch() {
  const dht = new HyperDHT({ ephemeral: true });
  await dht.fullyBootstrapped();
  recheckLocalAddresses(dht);
  if (!dht.bootstrapped) { await dht.destroy(); throw new Error("Can't reach Holepunch's network"); }
  const shared = new Proxy(dht, { get: (_, name) => (name === "destroy" ? async () => {} : typeof dht[name] === "function" ? dht[name].bind(dht) : dht[name]) });
  return {
    dht: shared,
    ready: () => dht.online !== false,
    stop: () => dht.destroy(),

    leave: (keys, bytes) => dht.mutablePut(keys, Buffer.from(bytes), { seq: Date.now() }),
    read: async (key) => (await dht.mutableGet(key))?.value ?? null,

    announce: (topic, keys) => dht.announce(topic, keys, []).finished(),
    unannounce: (topic, keys) => dht.unannounce(topic, keys),
    async lookup(topic) {
      const keys = new Map();
      for await (const { peers } of dht.lookup(topic)) for (const p of peers) keys.set(p.publicKey.toString("hex"), p.publicKey);
      return [...keys.values()];
    },

    async open(keys, { most, waiting, onCaller }) {
      const here = new Set(), queue = [];
      let visited = false;
      const next = () => { while (queue.length && here.size < most) begin(queue.shift()); };
      const begin = (socket) => {
        here.add(socket);
        socket.on("close", () => { here.delete(socket); next(); });
        onCaller(socket);
      };
      const server = dht.createServer({ firewall: () => here.size + queue.length >= most + waiting });
      server.on("connection", (socket) => {
        socket.on("error", () => {});
        socket.on("close", () => { const at = queue.indexOf(socket); if (at >= 0) queue.splice(at, 1); });
        socket.setKeepAlive(5000);
        visited = true;
        queue.push(socket);
        next();
      });
      await server.listen(keys);
      const announcing = setInterval(() => { if (!visited) server.refresh(); visited = false; }, ANNOUNCE_AGAIN);
      return { count: () => here.size, async stop() { clearInterval(announcing); for (const socket of [...queue.splice(0), ...here]) socket.destroy(); await server.close().catch(() => {}); } };
    },
    call(key, keyPair) {
      return new Promise((done) => {
        const socket = dht.connect(key, { keyPair });
        socket.on("error", () => {});
        socket.once("open", () => { socket.setKeepAlive(5000); done(socket); });
        socket.once("close", () => done(null));
      });
    },

    link({ listens, listener, caller }, onOpen) {
      let stopped = false, server = null, socket = null, timer, announcing;
      const take = (s) => {
        s.on("error", () => {});
        const open = () => { if (stopped) return s.destroy(); socket?.destroy(); socket = s; s.setKeepAlive(5000); onOpen(s); };
        if (s.connected) open(); else s.once("open", open);
      };
      const again = (ms) => { if (!stopped) { clearTimeout(timer); timer = setTimeout(go, ms); } };
      const go = async () => {
        if (listens) {
          server = dht.createServer({ firewall: (key) => !key.equals(caller.publicKey) });
          server.on("connection", take);
          try {
            await server.listen(listener);
            if (!stopped) announcing = setInterval(() => { if (!socket || socket.destroyed) server.refresh(); }, ANNOUNCE_AGAIN);
          } catch { again(3000); }
        } else {
          const s = dht.connect(listener.publicKey, { keyPair: caller });
          socket = null;
          s.on("close", () => again(2000));
          take(s);
        }
      };
      go();
      return { async stop() { stopped = true; clearTimeout(timer); clearInterval(announcing); socket?.destroy(); await server?.close().catch(() => {}); } };
    },
  };
}
