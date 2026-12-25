import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import Corestore from "corestore";
import Hyperdrive from "hyperdrive";
import Hyperswarm from "hyperswarm";

export const RELEASE_KEY = "ee9be7f465c7c167e21029d41a2a70ec3dfc00be96169e2316502e237d37eecc";
const TOP = ["README.md", "START HERE.txt", "Start Moonlight.command", "Start Moonlight.bat", "package.json", "package-lock.json", "start.mjs"];
const FILES_MAX = 500, BYTES_MAX = 30_000_000, CHECK_EVERY = 10 * 60_000, QUIET_AFTER = 10_000;
export const shipped = (path) => typeof path === "string" && !path.includes("\\") && path.split("/").every((part) => part && part !== "." && part !== "..") && (TOP.includes(path) || /^(src|public)\/./.test(path));
const parts = (version) => (/^\d+\.\d+\.\d+$/.test(version) ? version.split(".").map(Number) : null);
const packages = (bytes) => { const lock = JSON.parse(bytes); delete lock.version; if (lock.packages?.[""]) delete lock.packages[""].version; return JSON.stringify(lock); };
export function newer(version, than) {
  const a = parts(version), b = parts(than);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

async function open(storePath, key, serve) {
  mkdirSync(storePath, { recursive: true, mode: 0o700 });
  chmodSync(storePath, 0o700);
  const store = new Corestore(storePath), drive = new Hyperdrive(store, key ? Buffer.from(key, "hex") : undefined);
  await drive.ready();
  let serving = serve;
  const swarm = new Hyperswarm(), allow = swarm.server.firewall;
  swarm.server.firewall = (peer, payload, address) => !serving || allow(peer, payload, address);
  swarm.on("connection", (socket) => { socket.on("error", () => {}); if (!serving && !socket.isInitiator) return socket.destroy(); store.replicate(socket); });
  const found = drive.findingPeers();
  const session = swarm.join(drive.discoveryKey, { server: serve, client: true });
  swarm.flush().then(found, found);
  const serveNow = async (on) => {
    if (on === serving) return;
    serving = on;
    if (!on) for (const socket of swarm.connections) if (!socket.isInitiator) socket.destroy();
    await session.refresh({ server: on, client: true }).catch(() => {});
  };
  const look = () => session.refresh({ server: serving, client: true }).catch(() => {});
  return { drive, swarm, look, peer: swarm.keyPair.publicKey, serve: serveNow, announcing: () => Boolean(swarm.status(drive.discoveryKey)?.isServer), async close() { await swarm.destroy(); await drive.close(); await store.close(); } };
}

export async function publish({ store, root, files, notes }) {
  const version = JSON.parse(readFileSync(join(root, "package.json"))).version, held = await open(store, null, true), { drive } = held;
  try {
    const last = JSON.parse((await drive.get("/release.json")) ?? "null");
    if (last && !newer(version, last.version)) throw new Error(`Version ${version} isn't newer than the published ${last.version}. Raise the version in package.json first.`);
    const wanted = files.filter(shipped);
    for (const path of wanted) {
      const bytes = readFileSync(join(root, path)), was = await drive.get(`/${path}`);
      if (!was || !was.equals(bytes)) await drive.put(`/${path}`, bytes);
    }
    for await (const entry of drive.list("/")) if (entry.key !== "/release.json" && !wanted.includes(entry.key.slice(1))) await drive.del(entry.key);
    await drive.put("/release.json", Buffer.from(JSON.stringify({ version, at: Date.now(), notes: String(notes ?? "").slice(0, 500) })));
    await held.swarm.flush();
  } catch (e) { await held.close(); throw e; }
  return { key: drive.key.toString("hex"), version, peers: () => held.swarm.connections.size, close: held.close };
}
export async function releaseKey(store) {
  mkdirSync(store, { recursive: true, mode: 0o700 });
  chmodSync(store, 0o700);
  const held = new Corestore(store), drive = new Hyperdrive(held);
  await drive.ready();
  const key = drive.key.toString("hex");
  await drive.close(); await held.close();
  return key;
}

export async function startUpdates({ folder, root, key, version, serve = false, changed = () => {}, quietAfter = QUIET_AFTER }) {
  const held = await open(join(folder, "updates"), key, serve), { drive } = held;
  let state = { version, state: "checking" }, busy = false, stopped = false, quit = null;
  const set = (next) => { state = { version, ...next }; changed(); };
  async function check() {
    if (busy || stopped || state.state === "restart") return;
    try {
      await drive.update({ wait: true });
      const info = JSON.parse((await drive.get("/release.json")) ?? "null");
      if (info && newer(info.version, version)) set({ state: "available", next: info.version, notes: String(info.notes ?? "").slice(0, 500) });
      else set({ state: "current" });
    } catch {}
  }
  const timer = setInterval(check, CHECK_EVERY);
  timer.unref();
  drive.core.on("append", check);
  drive.core.on("peer-add", check);
  check();
  async function install() {
    if (busy || state.state !== "available") throw new Error("No update to install");
    busy = true;
    const { next, notes } = state, staged = join(folder, "staged"), cancelled = new Error("Cancelled");
    let share = 0, waiting = false, quiet = null, blobs = null;
    const tell = () => set({ state: "installing", next, notes, share, waiting });
    const stir = () => {
      clearInterval(quiet);
      quiet = setInterval(() => { held.look(); if (!waiting) { waiting = true; tell(); } }, quietAfter);
      quiet.unref();
      if (waiting) { waiting = false; tell(); }
    };
    const ended = new Promise((_, no) => { quit = () => no(cancelled); });
    ended.catch(() => {});
    const orEnded = (work) => Promise.race([work, ended]);
    tell(); stir();
    drive.core.on("download", stir);
    try {
      blobs = (await orEnded(drive.getBlobs())).core;
      blobs.on("download", stir);
      const at = drive.checkout(drive.version), info = JSON.parse(await orEnded(at.get("/release.json"))), paths = [];
      if (!newer(info.version, version)) throw new Error("That release is no newer");
      let size = 0, arrived = 0;
      const sizes = new Map(), list = at.list("/")[Symbol.asyncIterator]();
      for (let item; !(item = await orEnded(list.next())).done;) {
        const entry = item.value, path = entry.key.slice(1);
        if (path === "release.json") continue;
        if (!shipped(path)) throw new Error("The release holds a file Moonlight doesn't expect");
        sizes.set(path, entry.value.blob?.byteLength ?? 0);
        size += sizes.get(path);
        if (paths.push(path) > FILES_MAX || size > BYTES_MAX) throw new Error("The release is too large");
      }
      rmSync(staged, { recursive: true, force: true });
      for (const path of paths) {
        const bytes = await orEnded(at.get(`/${path}`));
        if (!bytes) throw new Error("A file of the release didn't arrive");
        mkdirSync(dirname(join(staged, path)), { recursive: true });
        writeFileSync(join(staged, path), bytes);
        arrived += sizes.get(path);
        share = Math.floor((arrived / size) * 100);
        waiting = false;
        tell(); stir();
      }
      if (JSON.parse(readFileSync(join(staged, "package.json"))).version !== info.version || !paths.includes("start.mjs") || !paths.includes("package-lock.json")) throw new Error("The release isn't complete");
      const sweep = (dir) => { for (const item of existsSync(join(root, dir)) ? readdirSync(join(root, dir), { withFileTypes: true }) : []) { const path = `${dir}/${item.name}`; if (item.isDirectory()) sweep(path); else if (!paths.includes(path)) rmSync(join(root, path), { force: true }); } };
      const lock = existsSync(join(root, "package-lock.json")) ? readFileSync(join(root, "package-lock.json")) : null;
      if (!lock || packages(lock) !== packages(readFileSync(join(staged, "package-lock.json")))) writeFileSync(join(root, ".setup-again"), "");
      for (const path of [...paths.filter((path) => path !== "package.json"), "package.json"]) {
        if (path === "package.json") { sweep("src"); sweep("public"); }
        if (existsSync(join(root, path)) && readFileSync(join(root, path)).equals(readFileSync(join(staged, path)))) continue;
        mkdirSync(dirname(join(root, path)), { recursive: true });
        renameSync(join(staged, path), join(root, path));
        if (path.endsWith(".command")) chmodSync(join(root, path), 0o755);
      }
      rmSync(staged, { recursive: true, force: true });
      set({ state: "restart", next: info.version });
    } catch (e) {
      rmSync(staged, { recursive: true, force: true });
      set({ state: "available", next, notes, ...(e !== cancelled && { trouble: e.message }) });
      if (e !== cancelled) throw e;
    } finally {
      clearInterval(quiet);
      drive.core.off("download", stir);
      blobs?.off("download", stir);
      quit = null; busy = false;
    }
  }
  const cancel = () => quit?.();
  return { view: () => state, install, cancel, peer: held.peer, serve: held.serve, announcing: held.announcing, async stop() { stopped = true; clearInterval(timer); await held.close(); } };
}
