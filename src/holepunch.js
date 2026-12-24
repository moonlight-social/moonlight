// Holepunch's public network (HyperDHT): notes left for others to find, and direct connections between two computers.
import HyperDHT from "hyperdht";

export const pairOfKeys = (seed) => HyperDHT.keyPair(Buffer.from(seed));

export async function joinHolepunch() {
  // Ephemeral: this computer uses the network and carries nothing for it.
  const dht = new HyperDHT({ ephemeral: true });
  await dht.fullyBootstrapped();
  if (!dht.bootstrapped) { await dht.destroy(); throw new Error("Can't reach Holepunch's network"); }
  return {
    ready: () => dht.online !== false,
    stop: () => dht.destroy(),

    // A signed note under a key. A newer note replaces it, and it fades if it isn't left again.
    leave: (keys, bytes) => dht.mutablePut(keys, Buffer.from(bytes), { seq: Date.now() }),
    read: async (key) => (await dht.mutableGet(key))?.value ?? null,

    // Says "someone with this key is under this topic", with no address in it.
    announce: (topic, keys) => dht.announce(topic, keys, []).finished(),
    unannounce: (topic, keys) => dht.unannounce(topic, keys),
    async lookup(topic) {
      const keys = new Map();
      for await (const { peers } of dht.lookup(topic)) for (const p of peers) keys.set(p.publicKey.toString("hex"), p.publicKey);
      return [...keys.values()];
    },

    // Keeps a direct, encrypted connection to one person whenever both are online. Both sides know both key pairs,
    // and nobody else does, so nobody else can look for it, and a caller with another key is refused unanswered.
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
