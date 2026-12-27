import { randomBytes } from "node:crypto";
import { projectOf, whyNot } from "../public/handle.js";
import { cloudflareAt, CloudTrouble } from "./cloudflare.js";

export const KEPT_MOST = 1;
const GAP = 60_000, GAP_MOST = 60 * 60_000, NAME = /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/, TOKEN = /^[A-Za-z0-9_-]{20,300}$/;
const WAITS = ["away", "pass"], REFUSED = ["token", "permission"];

export function keepOnline({ data, base, draw, save, show, up, signedByMe, lend = () => null, shopUp = () => {}, shopOpen = () => false }) {
  const cloud = cloudflareAt(base), hashes = new Map(), runs = new WeakMap();
  let joining = false, ending = null, clearing = null, stopped = false;
  const held = () => data.username.held, all = () => [data.web, ...held()].filter((site) => site?.project), saved = () => all()[0];
  const runOf = (site) => { if (!runs.has(site)) runs.set(site, { timer: null, running: null, stopper: null, leaving: false, fails: 0 }); return runs.get(site); };
  const main = () => (data.web?.project ? data.web.address : held()[0]?.address ?? "");
  const page = (site) => draw(main(), site === saved()), shown = () => data.web ?? ending;
  const working = (site) => all().includes(site) && !runOf(site).leaving;

  function notice() {
    if (stopped) return;
    clearLeftover();
    const sites = all();
    if (!sites.length) return;
    for (const site of sites) plan(site, site.sum !== page(site).sum);
  }
  function plan(site, change) {
    const run = runOf(site);
    if (run.leaving || run.timer || run.running) return;
    if (change !== (site.due === true)) { if (change) site.due = true; else delete site.due; save(); show(); }
    if (!change && !site.stale) return;
    const gap = run.fails > 1 ? Math.min(GAP * 2 ** (run.fails - 1), GAP_MOST) : GAP, wait = Math.min(gap, Math.max(0, (site.tried ?? 0) + gap - Date.now()));
    run.timer = setTimeout(() => { run.timer = null; run.running = upload(site, run).finally(() => { run.running = null; if (run.again) { delete site.tried; delete run.again; } if (all().includes(site)) notice(); }); }, wait);
    run.timer.unref();
  }
  async function upload(site, run) {
    run.stopper = new AbortController();
    const { signal } = run.stopper;
    site.tried = Date.now();
    save();
    try {
      for (let now; working(site) && (now = page(site)).sum !== site.sum;) {
        const still = () => working(site) && page(site).sum === now.sum;
        const unsure = () => { delete site.sum; site.stale = true; save(); };
        if (site.bound !== now.bind?.mark) {
          await cloud.bind(site, now.bind ?? null);
          if (now.bind) site.bound = now.bind.mark; else delete site.bound;
          save();
        }
        let live;
        try { live = await cloud.send(site, now, { signal, still, hashes, unsure }); } catch (e) { if (e instanceof CloudTrouble || still()) throw e; continue; }
        if (!live) continue;
        const first = !site.live;
        Object.assign(site, { sum: now.sum, live, at: Date.now(), stale: true });
        if (first) up();
        if (now.bind) shopUp(site.address);
        break;
      }
      delete site.trouble;
      delete site.kind;
      save(); show();
      if (site.stale && working(site)) { await cloud.clear(site, site.live, signal); delete site.stale; }
      run.fails = 0;
    } catch (e) {
      if (!working(site)) return;
      const kind = e instanceof CloudTrouble ? e.kind : "refused";
      run.fails = WAITS.includes(kind) ? 0 : run.fails + 1;
      if (site.sum !== page(site).sum || !WAITS.includes(kind)) Object.assign(site, { trouble: e instanceof CloudTrouble ? e.message : "The page couldn't be uploaded", kind });
    } finally {
      if (all().includes(site)) { save(); show(); }
    }
  }
  async function uploadNow(site) {
    const run = runOf(site);
    clearTimeout(run.timer);
    run.timer = null;
    await run.running;
    if (site.sum === page(site).sum) return;
    run.running = upload(site, run).finally(() => { run.running = null; });
    await run.running;
    if (site.sum !== page(site).sum && site.kind !== "gone") throw new CloudTrouble(site.kind ?? "refused", site.trouble ?? "The page couldn't be uploaded");
  }
  async function rest(site) {
    const run = runOf(site);
    run.leaving = true;
    clearTimeout(run.timer);
    run.timer = null;
    run.stopper?.abort();
    await run.running;
  }
  async function takeAway(site, forget) {
    await rest(site);
    try {
      if (!(forget === true && REFUSED.includes(site.kind))) await cloud.remove(site);
    } catch (e) {
      if (REFUSED.includes(e.kind)) Object.assign(site, { trouble: e.message, kind: e.kind });
      throw e;
    } finally { runOf(site).leaving = false; }
  }
  const once = async (work) => {
    if (joining) throw new CloudTrouble("refused", "Still checking. Wait a moment.");
    joining = true;
    try { return await work(); } finally { joining = false; }
  };
  const tidyToken = (token) => { if (typeof token !== "string" || !TOKEN.test(token.trim())) throw new CloudTrouble("token", "That isn't a Cloudflare token"); return token.trim(); };
  async function wayIn({ token, account, from }) {
    const site = saved();
    if (!site && from !== undefined) {
      const lent = lend(from);
      if (!lent) throw new CloudTrouble("token", "That account has no Cloudflare token");
      return { token: lent.token, account: await cloud.accountFor(lent.token, lent.account) };
    }
    if (site && !token) return { token: site.token, account: site.account };
    const key = tidyToken(token);
    return { token: key, account: await cloud.accountFor(key, site ? site.account : typeof account === "string" ? account.trim() : "") };
  }

  function clearLeftover() {
    const { begun } = data.username;
    if (!begun?.taken || clearing || stopped) return;
    const token = saved()?.token ?? begun.token;
    clearing = setTimeout(async () => {
      await dropLeftover({ ...begun, token }).catch(() => {});
      clearing = null;
      clearLeftover();
    }, GAP);
    clearing.unref();
  }
  async function dropLeftover(site) {
    const { begun } = data.username;
    if ((await cloud.find(site))?.empty) await cloud.remove(site);
    if (data.username.begun === begun) { delete data.username.begun; save(); }
  }
  async function claim(site, exact) {
    const was = data.username.begun, begun = was?.project === site.project && was.account === site.account ? was : null;
    if (was && !begun) await dropLeftover({ ...was, token: site.token });
    const there = await cloud.find(site), mine = there && begun && there.empty;
    if (there && !mine && !(there.subdomain === exact && (await signedByMe(site.name)))) throw new CloudTrouble("refused", "Your Cloudflare account already uses that name");
    let subdomain = there?.subdomain;
    if (!there) {
      data.username.begun = { project: site.project, account: site.account, token: site.token };
      save();
      try { subdomain = await cloud.create(site.token, site.account, site.project); } catch (e) { if (!WAITS.includes(e.kind)) delete data.username.begun; throw e; }
    }
    if (subdomain === exact) return;
    data.username.begun = { project: site.project, account: site.account, token: site.token, taken: true };
    save();
    await dropLeftover(site).catch(clearLeftover);
    throw new CloudTrouble("taken", "Taken");
  }

  async function clearOld(site) {
    try { await cloud.clear(site, site.live); } catch (e) { if (REFUSED.includes(e.kind)) Object.assign(site, { trouble: e.message, kind: e.kind }); throw e; }
    delete site.stale;
    save();
  }
  async function pageOff({ forget }) {
    const site = data.web;
    if (site?.project) await takeAway(site, forget);
    data.web = null;
    if (site) {
      if (site.named) ending = site;
      try { for (const one of held()) if (!(forget === true && REFUSED.includes(one.kind))) await uploadNow(one); } catch (e) { data.web = { named: true }; throw e; } finally { ending = null; }
    }
    if (!all().length) hashes.clear();
  }

  return {
    notice, main,
    pageAt: () => (shown()?.project ? [shown()] : shown() ? held() : []).find((site) => site.live)?.address ?? null,
    nameNow: () => held().find((site) => site.live)?.name ?? "",
    turnOn: (ask) => once(async () => {
      if (data.web) throw new CloudTrouble("refused", "Your page is already on");
      if (ask.name === undefined && held().length) { data.web = { named: true }; return; }
      const project = typeof ask.name === "string" ? ask.name.trim().toLowerCase() : "";
      if (ask.token !== undefined || !(saved() || ask.from !== undefined)) tidyToken(ask.token);
      if (!NAME.test(project)) throw new CloudTrouble("refused", "Use letters, numbers and dashes in the address");
      const { token, account } = await wayIn(ask), address = await cloud.make(token, account, project);
      data.web = { token, account, project, address };
    }),
    changeToken: ({ token }) => once(async () => {
      const sites = all(), key = tidyToken(token);
      if (!sites.length) throw new CloudTrouble("refused", "Turn on your page first");
      await cloud.accountFor(key, sites[0].account);
      for (const site of sites) {
        const run = runOf(site);
        site.token = key;
        delete site.trouble; delete site.kind; delete site.tried;
        run.fails = 0;
        clearTimeout(run.timer);
        run.timer = null;
      }
    }),
    turnOff: (ask) => once(() => pageOff(ask)),
    reserve: (ask) => once(async () => {
      const name = String(ask.name ?? "").trim().toLowerCase().replace(/^[@＠]/u, ""), why = whyNot(name), had = held().find((site) => site.name === name);
      if (why) throw new CloudTrouble("refused", why);
      const others = held().filter((site) => site !== had);
      if (had && had.kind !== "gone") data.username.held = [had, ...others];
      else {
        if (others.length > KEPT_MOST) throw new CloudTrouble("refused", "You can keep one old username. Give it up first.");
        const { token, account } = await wayIn(ask), project = projectOf(name), site = { name, token, account, project, address: `https://${project}.pages.dev` };
        if (had) await rest(had);
        await claim(site, `${project}.pages.dev`);
        delete data.username.begun;
        data.username.held = [site, ...others];
      }
      if (ask.page === true && !data.web) data.web = { named: true };
    }),
    async refusedSites(keepNames) {
      const sites = all().filter((site) => !keepNames || data.web || site.stale || site.sum !== page(site).sum);
      for (const site of sites) {
        try { await cloud.accountFor(site.token, site.account); } catch (e) { if (!REFUSED.includes(e.kind)) throw e; Object.assign(site, { trouble: e.message, kind: e.kind }); }
      }
      return sites.filter((site) => REFUSED.includes(site.kind));
    },
    endAll: ({ keepNames, known }) => once(async () => {
      const skips = (site) => REFUSED.includes(site.kind) && known(site), web = data.web;
      if (keepNames) {
        if (web?.project) await takeAway(web, skips(web));
        data.web = null;
        try {
          for (const site of held().filter((one) => !skips(one))) {
            await uploadNow(site);
            if (site.stale) await clearOld(site);
          }
        } catch (e) { if (web) data.web = { named: true }; throw e; }
        return;
      }
      if (data.username.begun) await dropLeftover({ ...data.username.begun, token: saved()?.token ?? data.username.begun.token }).catch(() => {});
      if (web && !web.project) data.web = null;
      for (const site of all()) {
        await takeAway(site, skips(site));
        if (site === data.web) data.web = null; else data.username.held = held().filter((one) => one !== site);
        save();
      }
    }),
    giveUp: ({ name, forget }) => once(async () => {
      const site = held().find((one) => one.name === name);
      if (!site) return;
      if (data.web?.named && held().length === 1) throw new CloudTrouble("refused", "Turn off your public page first");
      if (site === saved() && shopOpen()) throw new CloudTrouble("refused", "Close your shop first");
      await takeAway(site, forget);
      data.username.held = held().filter((one) => one !== site);
      if (!all().length) hashes.clear();
    }),
    stop: async () => { stopped = true; clearTimeout(clearing); await Promise.all(all().map(rest)); },
    stateOf(site) {
      const refused = REFUSED.includes(site.kind);
      return { address: site.address, project: site.project, at: site.at ?? null, refused, trouble: WAITS.includes(site.kind) ? null : site.trouble ?? null, state: site.trouble && WAITS.includes(site.kind) ? "waiting" : site.due || !site.sum ? "updating" : "on" };
    },
    view() {
      const site = shown()?.named ? held()[0] : shown();
      return site ? { ...this.stateOf(site), ...(shown().named && { named: true }) } : null;
    },
    async openDatabase(shop) {
      const site = saved();
      if (!site) throw new CloudTrouble("refused", "Turn on your public page first");
      shop.base ??= `moonlight-shop-${randomBytes(4).toString("hex")}`;
      save();
      shop.db = await cloud.makeDatabase(site, shop.base);
      save();
    },
    dropDatabase: async (id) => { const site = saved(); if (site) await cloud.dropDatabase(site, id); },
    async drawNow() { const site = saved(); if (site) await uploadNow(site); },
    soon() {
      const site = saved(), run = site && runOf(site);
      if (site && run.running) run.again = true;
      if (!site || run.running) return notice();
      clearTimeout(run.timer);
      run.timer = null;
      delete site.tried;
      notice();
    },
    hasToken: () => Boolean(saved()),
    token: () => { const site = saved(); return site ? { token: site.token, account: site.account } : null; },
  };
}
