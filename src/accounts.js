import { createServer } from "node:http";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { patienceOf, Refusal, startSite } from "./site.js";
import { clearShared, putAway } from "./leave.js";

export const ACCOUNTS_MOST = 10;
const FIRST = "first";

export async function startAccounts({ folder, port, updates, restart, gone = () => {}, limits = {}, ...more }) {
  const rooms = join(folder, "accounts"), lastFile = join(folder, "last"), sites = new Map(), heard = new Map(), serving = new Map(), endings = new Set();
  const isHeld = (path) => existsSync(join(path, "data.json")), pathOf = (id) => (id === FIRST ? folder : join(rooms, id));
  const others = (id) => [...sites].filter(([one]) => one !== id).map(([, site]) => site);
  const siteOf = (id) => sites.get(id) ?? (() => { throw new Refusal(404, "That account has gone"); })();
  let updater = null, updaterStopped = false, adding = false, restarting = false, last = existsSync(lastFile) ? readFileSync(lastFile, "utf8") : "";

  const front = () => sites.get(last) ?? sites.values().next().value;
  const server = createServer(patienceOf(limits), (request, response) => {
    const site = [...sites.values()].find((one) => one.claims(request)) ?? front();
    if (site) site.answer(request, response); else response.writeHead(503, { "content-type": "application/json" }).end('{"error":"Moonlight is starting"}');
  });

  async function stopUpdates() {
    if (updaterStopped || !updater) return;
    updaterStopped = true;
    await (await updater.catch(() => null))?.stop().catch(() => {});
  }
  const updatesFor = (id) => updates && (async (_, serve) => {
    serving.set(id, serve);
    const made = await (updater ??= updates(() => { for (const site of sites.values()) site.draw(); }, serve)), settle = () => made.serve([...serving.values()].some(Boolean));
    return {
      view: made.view, install: made.install, cancel: made.cancel,
      serve(on) { serving.set(id, on); settle(); },
      async stop() { serving.delete(id); if (serving.size) settle(); else await stopUpdates(); },
    };
  });

  const amongOf = (id) => ({
    list: () => [...sites].map(([one, site]) => ({ id: one, ...(one === id && { mine: true }), ...site.about() })),
    calling: () => others(id).some((site) => site.busy()),
    held: () => adding || others(id).some((site) => site.held()),
    watched: () => others(id).some((site) => site.watched()),
    settle: () => { for (const site of sites.values()) site.settle(); },
    opened() { if (last !== id) { last = id; writeFileSync(lastFile, id, { mode: 0o600 }); } },
    told() {
      const site = sites.get(id), now = site && JSON.stringify(site.about());
      if (!site || heard.get(id) === now) return;
      heard.set(id, now);
      for (const other of others(id)) other.draw();
    },
    lend: (from) => (from === id ? null : sites.get(from)?.token() ?? null),
    remain: () => others(id).length > 0,
    next: () => { const site = others(id)[0]; return site && { key: site.key, name: site.about().name }; },
    async act(action, ask) {
      if (action === "account-add") return add();
      if (action === "account-key") return { key: siteOf(ask.id).key };
      if (action === "account-cancel") {
        if (sites.get(id).about().name || !others(id).length) throw new Refusal(409, "This account is in use");
        const { key } = this.next(), site = sites.get(id), ending = site.stop().then(() => { putAway(pathOf(id), false, undefined, true); tidy(); }).finally(() => endings.delete(ending));
        endings.add(ending);
        await removed(id);
        return { key };
      }
      throw new Refusal(404, "No such action");
    },
    face: (from) => siteOf(from).face(),
  });

  const again = () => { if (restarting) return; restarting = true; restart(); };
  async function enter(id) {
    const site = await startSite({ ...more, limits, folder: pathOf(id), home: folder, port, updates: updatesFor(id), restart: restart && again, among: amongOf(id), gone: () => removed(id) });
    sites.set(id, site);
    for (const one of sites.values()) { one.draw(); one.settle(); }
    return site;
  }
  async function add() {
    if (sites.size >= ACCOUNTS_MOST) throw new Refusal(409, `Up to ${ACCOUNTS_MOST} accounts`);
    if (adding) throw new Refusal(409, "Still adding. Wait a moment.");
    adding = true;
    try {
      mkdirSync(rooms, { recursive: true, mode: 0o700 });
      let id = Date.now();
      while (existsSync(join(rooms, String(id)))) id++;
      return { key: (await enter(String(id))).key };
    } finally { adding = false; for (const site of sites.values()) site.again(); }
  }
  const tidy = () => { if (existsSync(rooms) && !readdirSync(rooms).length) rmdirSync(rooms); };
  async function removed(id) {
    sites.delete(id);
    heard.delete(id);
    for (const site of sites.values()) { site.draw(); site.again(); }
    tidy();
    if (sites.size) return;
    await Promise.allSettled(endings);
    tidy();
    await stopUpdates();
    close();
    clearShared(folder);
    gone();
  }
  const close = () => { server.closeAllConnections(); server.close(); };

  mkdirSync(folder, { recursive: true, mode: 0o700 });
  await new Promise((done, no) => server.once("error", no).listen(port, "127.0.0.1", done));
  const kept = existsSync(rooms) ? readdirSync(rooms).filter((id) => id !== FIRST && isHeld(join(rooms, id))).sort() : [];
  try {
    if (isHeld(folder) || !kept.length) await enter(FIRST);
    for (const id of kept) await enter(id);
  } catch (e) { close(); throw e; }

  return {
    url: `http://localhost:${port}`,
    get key() { return front().key; },
    ticket: () => front().ticket(),
    all: () => [...sites.values()],
    firstFolder: () => pathOf([...sites.keys()][0]),
    async stop() { await Promise.all([...sites.values()].map((site) => site.stop())); await Promise.allSettled(endings); await stopUpdates(); close(); },
  };
}
