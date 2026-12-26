import { cloudflareAt, CloudTrouble } from "./cloudflare.js";

const GAP = 60_000, GAP_MOST = 60 * 60_000, NAME = /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/, TOKEN = /^[A-Za-z0-9_-]{20,300}$/;
const WAITS = ["away", "pass"], REFUSED = ["token", "permission"];

export function keepOnline({ data, base, draw, save, show, up }) {
  const cloud = cloudflareAt(base), hashes = new Map();
  let timer = null, running = null, stopper = null, leaving = false, joining = false, fails = 0;
  const due = (site) => site.sum !== draw(site.address).sum;
  const working = (site) => data.web === site && !leaving;

  function notice() {
    const site = data.web;
    if (!site || leaving || timer || running) return;
    const change = due(site);
    if (change !== (site.due === true)) { if (change) site.due = true; else delete site.due; save(); show(); }
    if (!change && !site.stale) return;
    const gap = fails > 1 ? Math.min(GAP * 2 ** (fails - 1), GAP_MOST) : GAP, wait = Math.min(gap, Math.max(0, (site.tried ?? 0) + gap - Date.now()));
    timer = setTimeout(() => { timer = null; running = upload(site).finally(() => { running = null; notice(); }); }, wait);
    timer.unref();
  }
  async function upload(site) {
    stopper = new AbortController();
    const { signal } = stopper;
    site.tried = Date.now();
    save();
    try {
      for (let page; working(site) && (page = draw(site.address)).sum !== site.sum;) {
        const still = () => working(site) && draw(site.address).sum === page.sum;
        const unsure = () => { delete site.sum; site.stale = true; save(); };
        let live;
        try { live = await cloud.send(site, page, { signal, still, hashes, unsure }); } catch (e) { if (e instanceof CloudTrouble || still()) throw e; continue; }
        if (!live) continue;
        const first = !site.live;
        Object.assign(site, { sum: page.sum, live, at: Date.now(), stale: true });
        if (first) up();
        break;
      }
      delete site.trouble;
      delete site.kind;
      save(); show();
      if (site.stale && working(site)) { await cloud.clear(site, site.live, signal); delete site.stale; }
      fails = 0;
    } catch (e) {
      if (!working(site)) return;
      const kind = e instanceof CloudTrouble ? e.kind : "refused";
      fails = WAITS.includes(kind) ? 0 : fails + 1;
      if (due(site) || !WAITS.includes(kind)) Object.assign(site, { trouble: e instanceof CloudTrouble ? e.message : "The page couldn't be uploaded", kind });
    } finally {
      if (data.web === site) { save(); show(); }
    }
  }
  async function rest() {
    leaving = true;
    clearTimeout(timer);
    timer = null;
    stopper?.abort();
    await running;
  }
  const once = async (work) => {
    if (joining) throw new CloudTrouble("refused", "Still checking. Wait a moment.");
    joining = true;
    try { return await work(); } finally { joining = false; }
  };
  const tidyToken = (token) => { if (typeof token !== "string" || !TOKEN.test(token.trim())) throw new CloudTrouble("token", "That isn't a Cloudflare API token"); return token.trim(); };

  return {
    notice,
    turnOn: ({ token, account, name }) => once(async () => {
      if (data.web) throw new CloudTrouble("refused", "Your page is already on");
      const key = tidyToken(token), project = typeof name === "string" ? name.trim().toLowerCase() : "";
      if (!NAME.test(project)) throw new CloudTrouble("refused", "Use letters, numbers and dashes in the address");
      const found = await cloud.accountFor(key, typeof account === "string" ? account.trim() : ""), address = await cloud.make(key, found, project);
      fails = 0;
      data.web = { token: key, account: found, project, address };
    }),
    changeToken: ({ token }) => once(async () => {
      const site = data.web, key = tidyToken(token);
      if (!site) throw new CloudTrouble("refused", "Turn on your page first");
      await cloud.accountFor(key, site.account);
      site.token = key;
      delete site.trouble; delete site.kind; delete site.tried;
      fails = 0;
      clearTimeout(timer);
      timer = null;
    }),
    turnOff: ({ forget }) => once(async () => {
      const site = data.web;
      if (!site) return;
      await rest();
      try {
        if (!(forget === true && REFUSED.includes(site.kind))) await cloud.remove(site);
        data.web = null;
        hashes.clear();
      } catch (e) {
        if (REFUSED.includes(e.kind)) Object.assign(site, { trouble: e.message, kind: e.kind });
        throw e;
      } finally { leaving = false; }
    }),
    stop: rest,
    view() {
      const site = data.web;
      if (!site) return null;
      const refused = REFUSED.includes(site.kind);
      return { address: site.address, project: site.project, at: site.at ?? null, refused, trouble: WAITS.includes(site.kind) ? null : site.trouble ?? null, state: site.trouble && WAITS.includes(site.kind) ? "waiting" : site.due || !site.sum ? "updating" : "on" };
    },
  };
}
