import { extname } from "node:path";
import { blake3 } from "./blake3.js";

export const PAGE_FILE_MAX = 25 * 1024 * 1024;
const NOT_A_TOKEN = [1000, 1001, 6003, 6111, 9109], NO_PROJECT = 8000007, OLD_PASS = 8000013;
const BATCH_BYTES = 30_000_000, BATCH_FILES = 1000, ANSWER = 30_000, CARRY = 15 * 60_000, LIVE_LOOKS = 30, LIVE_EVERY = 2000, LISTED = 25;
const BRANCH = "main", WORKS_AS_OF = "2026-11-01";
export class CloudTrouble extends Error { constructor(kind, message, accounts) { super(message); this.kind = kind; this.accounts = accounts; } }
const isAccount = (value) => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);

function troubleOf(status, { code, message } = {}) {
  if (code === OLD_PASS) return new CloudTrouble("pass", "Cloudflare didn't answer. Try again.");
  if (status === 401 || NOT_A_TOKEN.includes(code)) return new CloudTrouble("token", "Cloudflare doesn't recognise that token");
  if (status === 403) return new CloudTrouble("permission", "That token can't make your page. Get a new one.");
  if (status === 404 || code === NO_PROJECT) return new CloudTrouble("gone", "That page is no longer in Cloudflare");
  if (status === 429 || status >= 500) return new CloudTrouble("away", "Cloudflare didn't answer. Try again.");
  return new CloudTrouble("refused", typeof message === "string" && message ? `Cloudflare: ${message.slice(0, 200)}` : "Cloudflare refused that. Try again.");
}

export function cloudflareAt(base = "https://api.cloudflare.com/client/v4") {
  async function ask(key, path, { method = "GET", json, form, signal, within = ANSWER } = {}) {
    const limit = AbortSignal.timeout(within);
    let reply, answer;
    try {
      reply = await fetch(`${base}${path}`, {
        method, redirect: "error", signal: signal ? AbortSignal.any([signal, limit]) : limit,
        headers: { authorization: `Bearer ${key}`, ...(json !== undefined && { "content-type": "application/json" }) },
        body: json === undefined ? form : JSON.stringify(json),
      });
      answer = await reply.json().catch((e) => { if (reply.ok) throw e; return {}; });
    } catch { throw new CloudTrouble("away", "Cloudflare didn't answer. Try again."); }
    if (reply.ok && answer?.success !== false) return answer?.result ?? null;
    throw troubleOf(reply.status, answer?.errors?.[0]);
  }
  const projects = (account) => `/accounts/${account}/pages/projects`;
  const project = (site) => `${projects(site.account)}/${encodeURIComponent(site.project)}`;
  const failing = (kind) => (e) => { if (e.kind === kind) return e; throw e; };

  async function accountFor(token, given) {
    const reaches = (account) => ask(token, projects(account)).then(() => true, failing("permission"));
    if (given) {
      if (!isAccount(given)) throw new CloudTrouble("refused", "Choose a Cloudflare account");
      const answer = await reaches(given);
      if (answer !== true) throw answer;
      return given;
    }
    const listed = await ask(token, "/accounts?per_page=50").catch(failing("permission")), open = [];
    let refused = null;
    for (const { id, name } of (Array.isArray(listed) ? listed : []).filter((one) => isAccount(one?.id))) {
      const answer = await reaches(id);
      if (answer === true) open.push({ id, name: typeof name === "string" && name ? name.slice(0, 100) : id }); else refused = answer;
    }
    if (open.length === 1) return open[0].id;
    if (!open.length && refused) throw refused;
    if (!open.length) throw new CloudTrouble("permission", "That token can't reach your Cloudflare account. Get a new one.");
    throw new CloudTrouble("account", "Choose a Cloudflare account", open);
  }

  async function make(token, account, name) {
    if (!(await ask(token, project({ account, project: name })).catch(failing("gone")) instanceof CloudTrouble)) throw new CloudTrouble("refused", "Your Cloudflare account already uses that name");
    return `https://${await create(token, account, name)}`;
  }
  async function create(token, account, name) {
    const made = await ask(token, projects(account), { method: "POST", json: { name, production_branch: BRANCH } });
    if (!/^[a-z0-9-]+\.pages\.dev$/.test(made?.subdomain)) throw new CloudTrouble("refused", "Cloudflare gave no address. Try again.");
    return made.subdomain;
  }
  async function find(site) {
    const held = await ask(site.token, project(site)).catch(failing("gone"));
    if (held instanceof CloudTrouble) return null;
    return { subdomain: held.subdomain, empty: (await ask(site.token, `${project(site)}/deployments?page=1&per_page=1`)).length === 0 };
  }

  async function send(site, { files, headers, worker, routes }, { signal, still, hashes, unsure }) {
    const pass = async () => (await ask(site.token, `${project(site)}/upload-token`, { signal })).jwt;
    let jwt = await pass();
    const asset = async (path, json) => {
      const carry = () => ask(jwt, `/pages/assets/${path}`, { method: "POST", json, signal, within: CARRY });
      try { return await carry(); } catch (e) {
        if (e.kind !== "pass" && e.kind !== "token") throw e;
        jwt = await pass();
        return carry();
      }
    };
    const keyed = new Map(), manifest = {};
    for (const file of files) {
      const key = hashes.get(file.name) ?? blake3(Buffer.from(file.read().toString("base64") + extname(file.name).slice(1))).slice(0, 32);
      if (file.lasting) hashes.set(file.name, key);
      keyed.set(key, file);
      manifest[`/${file.name}`] = key;
    }
    const all = [...keyed.keys()], missing = await asset("check-missing", { hashes: all });
    if (!Array.isArray(missing)) throw new CloudTrouble("away", "Cloudflare didn't answer. Try again.");
    let batch = [], held = 0;
    const flush = async () => {
      if (!batch.length) return;
      const sent = await asset("upload", batch);
      if (sent?.unsuccessful_keys?.length) throw new CloudTrouble("away", "Cloudflare didn't take every file. Try again.");
      batch = []; held = 0;
    };
    for (const key of all.filter((one) => missing.includes(one))) {
      const file = keyed.get(key), bytes = file.read();
      if (held + bytes.length > BATCH_BYTES || batch.length >= BATCH_FILES) await flush();
      batch.push({ key, value: bytes.toString("base64"), metadata: { contentType: file.type }, base64: true });
      held += bytes.length;
    }
    await flush();
    await asset("upsert-hashes", { hashes: all });
    if (!still()) return null;
    const form = new FormData();
    form.append("manifest", JSON.stringify(manifest));
    form.append("branch", BRANCH);
    form.append("_headers", new File([headers], "_headers"));
    if (worker) {
      form.append("_worker.js", new File([worker], "_worker.js", { type: "application/javascript+module" }));
      form.append("_routes.json", new File([routes], "_routes.json"));
    }
    unsure();
    let made = await ask(site.token, `${project(site)}/deployments`, { method: "POST", form, signal, within: CARRY });
    if (typeof made?.id !== "string") throw new CloudTrouble("away", "Cloudflare didn't answer. Try again.");
    for (let looks = 0; made.latest_stage?.name !== "deploy" || made.latest_stage.status !== "success"; looks++) {
      if (["failure", "canceled"].includes(made.latest_stage?.status)) throw new CloudTrouble("refused", "Cloudflare couldn't put the page up. Try again.");
      if (looks >= LIVE_LOOKS) throw new CloudTrouble("away", "Cloudflare didn't answer. Try again.");
      await new Promise((ready) => setTimeout(ready, LIVE_EVERY));
      made = await ask(site.token, `${project(site)}/deployments/${encodeURIComponent(made.id)}`, { signal });
    }
    return made.id;
  }

  async function clear(site, keep, signal) {
    for (const dropped = new Set(); ;) {
      const listed = await ask(site.token, `${project(site)}/deployments?page=1&per_page=${LISTED}`, { signal }), old = listed.filter((one) => one.id !== keep);
      if (!old.length) return;
      if (old.every(({ id }) => dropped.has(id))) throw new CloudTrouble("away", "Cloudflare didn't answer. Try again.");
      for (const { id } of old) { dropped.add(id); await ask(site.token, `${project(site)}/deployments/${encodeURIComponent(id)}?force=true`, { method: "DELETE", signal }).catch(failing("gone")); }
    }
  }
  const bind = (site, bound) => ask(site.token, project(site), { method: "PATCH", json: { deployment_configs: { production: {
    compatibility_date: WORKS_AS_OF, d1_databases: { DB: bound && { id: bound.db } },
    env_vars: Object.fromEntries(["STRIPE_KEY", "OWNER"].map((name) => [name, bound && { type: "secret_text", value: bound.secrets[name] }])),
  } } } });
  const databases = (account) => `/accounts/${account}/d1/database`;
  async function makeDatabase({ token, account }, name) {
    const had = await ask(token, `${databases(account)}?${new URLSearchParams({ name })}`).catch((e) => { throw e.kind === "permission" || e.kind === "token" ? new CloudTrouble(e.kind, "That Cloudflare token can't make a shop. Get a new one.") : e; });
    const mine = (Array.isArray(had) ? had : []).find((one) => one?.name === name) ?? (await ask(token, databases(account), { method: "POST", json: { name } }).catch((e) => { throw e.kind === "permission" ? new CloudTrouble("permission", "That Cloudflare token can't make a shop. Get a new one.") : e; }));
    if (typeof mine?.uuid !== "string") throw new CloudTrouble("away", "Cloudflare didn't answer. Try again.");
    return mine.uuid;
  }
  const dropDatabase = ({ token, account }, id) => ask(token, `${databases(account)}/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(failing("gone"));
  const remove = (site) => ask(site.token, project(site), { method: "DELETE" }).catch(failing("gone"));
  return { accountFor, make, create, find, send, clear, remove, bind, makeDatabase, dropDatabase };
}
