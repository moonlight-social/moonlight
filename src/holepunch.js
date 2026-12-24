import HyperDHT from "hyperdht";
import sodium from "sodium-universal";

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

export async function joinHolepunch() {
  const dht = new HyperDHT({ ephemeral: true });
  await dht.fullyBootstrapped();
  if (!dht.bootstrapped) { await dht.destroy(); throw new Error("Can't reach Holepunch's network"); }
  return {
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

    link({ listens, listener, caller }, onOpen) {
      let stopped = false, server = null, socket = null, timer;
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
          try { await server.listen(listener); } catch { again(3000); }
        } else {
          const s = dht.connect(listener.publicKey, { keyPair: caller });
          socket = null;
          s.on("close", () => again(2000));
          take(s);
        }
      };
      go();
      return { async stop() { stopped = true; clearTimeout(timer); socket?.destroy(); await server?.close().catch(() => {}); } };
    },
  };
}
