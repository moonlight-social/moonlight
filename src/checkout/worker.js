const HELD = 30 * 60_000, LASTS = 31 * 60, RELEASED = 10, ITEMS_MOST = 20, EACH_MOST = 10, BODY_MOST = 20_000, SHOWN_MOST = 10, UNPAID_MOST = 5, VERSION = "2026-09-30.endive";
const TABLES = [
  "create table if not exists item (id text primary key, name text not null, product text not null, amount integer not null, open integer not null, room integer check (room is null or room >= 0))",
  "create table if not exists hold (id text primary key, at integer not null, items text not null, session text, who text)",
  "create index if not exists hold_at on hold (at)",
  "create index if not exists hold_who on hold (who) where who is not null",
  "create table if not exists rate (id text primary key, name text not null, amount integer not null, countries text not null, place integer not null)",
  "create table if not exists shop (one integer primary key check (one = 1), currency text not null, web integer not null)",
];
const LINES = "(select json_extract(value, '$.id') as id, json_extract(value, '$.count') as count from json_each(?1))";
const isId = (value) => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);
const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } });
class Refused extends Error { constructor(status, value) { super(value.error); this.status = status; this.value = value; } }
const refuse = (status, error, more) => { throw new Refused(status, { error, ...more }); };

async function stripe(env, path, form, once) {
  const reply = await fetch(`${env.STRIPE_AT ?? "https://api.stripe.com"}/v1/${path}`, {
    method: form ? "POST" : "GET", signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${env.STRIPE_KEY}`, "stripe-version": VERSION, ...(once && { "idempotency-key": once }) },
    body: form && new URLSearchParams(form),
  });
  return { status: reply.status, answer: await reply.json() };
}

function tidyLines(items) {
  const lines = Array.isArray(items) ? items : [];
  if (!lines.length || lines.length > ITEMS_MOST || new Set(lines.map((line) => line?.id)).size < lines.length) refuse(400, "basket");
  if (!lines.every((line) => isId(line?.id) && Number.isInteger(line.count) && line.count > 0 && line.count <= EACH_MOST)) refuse(400, "basket");
  return lines.map(({ id, count }) => ({ id, count }));
}

async function outOf(env, lines) {
  const { results } = await env.DB.prepare(`select item.id from item join ${LINES} line on line.id = item.id where item.room < line.count`).bind(JSON.stringify(lines)).all();
  return results.map((one) => one.id);
}
async function take(env, id, lines, who) {
  const said = JSON.stringify(lines);
  try {
    const [, { results }] = await env.DB.batch([
      env.DB.prepare("insert into hold (id, at, items, who) select ?1, ?2, ?3, ?4 where ?4 is null or (select count(*) from hold where who = ?4) < ?5").bind(id, Date.now(), said, who, UNPAID_MOST),
      env.DB.prepare("select id from hold where id = ?1").bind(id),
      env.DB.prepare(`update item set room = room - line.count from ${LINES} line where line.id = item.id and exists (select 1 from hold where hold.id = ?2)`).bind(said, id),
    ]);
    return results.length ? "held" : "many";
  } catch (e) {
    if (/CHECK constraint/i.test(String(e?.message))) return "out";
    throw e;
  }
}
const release = (env, hold) => env.DB.batch([
  env.DB.prepare(`update item set room = room + line.count from ${LINES} line where line.id = item.id and exists (select 1 from hold where hold.id = ?2)`).bind(hold.items, hold.id),
  env.DB.prepare("delete from hold where id = ?1").bind(hold.id),
]);

async function settle(env, hold) {
  if (!hold.session) { await release(env, hold); return "released"; }
  const at = `checkout/sessions/${encodeURIComponent(hold.session)}`;
  let { status, answer } = await stripe(env, at);
  if (status === 200 && answer.status === "open") {
    const ended = await stripe(env, `${at}/expire`, {});
    ({ status, answer } = ended.status === 200 ? ended : await stripe(env, at));
  }
  if (status === 404 || (status === 200 && answer.status === "expired")) { await release(env, hold); return "released"; }
  if (status === 200 && answer.status === "complete") { await env.DB.prepare("delete from hold where id = ?1").bind(hold.id).run(); return "sold"; }
  return "waiting";
}
async function tend(env) {
  const { results } = await env.DB.prepare("select id, items, session from hold where at <= ?1 order by at limit ?2").bind(Date.now() - HELD, RELEASED).all(), done = { released: 0, sold: 0, waiting: 0 };
  for (const hold of results) done[await settle(env, hold).catch(() => "waiting")]++;
  return done;
}

async function pay(env, origin, { id, items, country, web, who = null }) {
  const lines = tidyLines(items), said = JSON.stringify(lines);
  const [shops, met, rates] = await env.DB.batch([
    env.DB.prepare("select currency, web from shop"),
    env.DB.prepare(`select item.id, item.name, item.product, item.amount, item.open, line.count from item join ${LINES} line on line.id = item.id`).bind(said),
    env.DB.prepare("select name, amount, countries from rate order by place"),
  ]);
  const shop = shops.results[0], rate = rates.results.map((one) => ({ ...one, countries: JSON.parse(one.countries) })).find((one) => one.countries.includes(country));
  if (!shop || (web && !shop.web)) refuse(409, "closed");
  const known = new Set(met.results.filter((one) => !web || one.open).map((one) => one.id)), gone = lines.filter((line) => !known.has(line.id)).map((line) => line.id);
  if (gone.length) refuse(409, "gone", { items: gone });
  if (!rate) refuse(409, "country");
  let taken = await take(env, id, lines, who);
  if (taken !== "held") { await tend(env); taken = await take(env, id, lines, who); }
  if (taken === "many") refuse(429, "many");
  if (taken === "out") refuse(409, "out", { items: await outOf(env, lines) });
  const form = {
    mode: "payment", "allowed_payment_method_types[0]": "card", expires_at: String(Math.floor(Date.now() / 1000) + LASTS), success_url: `${origin}/shop/paid`,
    "metadata[moonlight]": id, "metadata[via]": web ? "web" : "moonlight", "metadata[country]": country,
    "shipping_options[0][shipping_rate_data][type]": "fixed_amount", "shipping_options[0][shipping_rate_data][display_name]": rate.name,
    "shipping_options[0][shipping_rate_data][fixed_amount][amount]": String(rate.amount), "shipping_options[0][shipping_rate_data][fixed_amount][currency]": shop.currency,
  };
  met.results.forEach((one, i) => Object.assign(form, {
    [`line_items[${i}][quantity]`]: String(one.count), [`line_items[${i}][price_data][currency]`]: shop.currency, [`line_items[${i}][price_data][unit_amount]`]: String(one.amount), [`line_items[${i}][price_data][product]`]: one.product,
    [`metadata[item_${i}]`]: `${one.id} ${one.count} ${one.amount} ${one.name}`.slice(0, 480),
  }));
  if (web) {
    form.cancel_url = `${origin}/shop/basket`;
    rate.countries.forEach((code, i) => { form[`shipping_address_collection[allowed_countries][${i}]`] = code; });
  }
  let made = null;
  try {
    const { status, answer } = await stripe(env, "checkout/sessions", form, id);
    if (status === 200 && typeof answer.url === "string") made = answer;
  } catch {}
  if (!made) { await release(env, { id, items: said }); refuse(502, "stripe"); }
  const kept = await env.DB.prepare("update hold set session = ?2 where id = ?1 returning id").bind(id, made.id).first();
  if (!kept) { await stripe(env, `checkout/sessions/${encodeURIComponent(made.id)}/expire`, {}).catch(() => {}); refuse(409, "closed"); }
  return { url: made.url, session: made.id };
}

const OWNER = {
  async set(env, { shop, items, rates }) {
    await env.DB.batch([
      ...TABLES.map((table) => env.DB.prepare(table)),
      env.DB.prepare("insert into shop (one, currency, web) values (1, ?1, ?2) on conflict (one) do update set currency = excluded.currency, web = excluded.web").bind(shop.currency, shop.web ? 1 : 0),
      env.DB.prepare("insert into item (id, name, product, amount, open, room) select json_extract(value, '$.id'), json_extract(value, '$.name'), json_extract(value, '$.product'), json_extract(value, '$.amount'), json_extract(value, '$.open'), json_extract(value, '$.room') from json_each(?1) where true on conflict (id) do update set name = excluded.name, product = excluded.product, amount = excluded.amount, open = excluded.open").bind(JSON.stringify(items)),
      env.DB.prepare("delete from item where id not in (select json_extract(value, '$.id') from json_each(?1))").bind(JSON.stringify(items)),
      env.DB.prepare("delete from rate"),
      env.DB.prepare("insert into rate (id, name, amount, countries, place) select json_extract(value, '$.id'), json_extract(value, '$.name'), json_extract(value, '$.amount'), json_extract(value, '$.countries'), key from json_each(?1)").bind(JSON.stringify(rates)),
    ]);
    return OWNER.read(env);
  },
  async read(env) {
    const { results } = await env.DB.prepare("select id, room from item").all();
    return { rooms: Object.fromEntries(results.map(({ id, room }) => [id, room])) };
  },
  async stock(env, { items }) {
    await env.DB.prepare("update item set room = case when line.room is null then null when item.room is null or line.was is null then line.room else max(0, line.room + item.room - line.was) end from (select json_extract(value, '$.id') as id, json_extract(value, '$.room') as room, json_extract(value, '$.was') as was from json_each(?1)) line where line.id = item.id").bind(JSON.stringify(items)).run();
    return OWNER.read(env);
  },
  hold: (env, ask, origin) => pay(env, origin, { ...ask, web: false }),
  async drop(env, { id }) {
    const hold = await env.DB.prepare("select id, items, session from hold where id = ?1").bind(id).first();
    return { state: hold ? await settle(env, hold) : "none" };
  },
  async end(env) {
    const { results } = await env.DB.prepare("select id, items, session from hold order by at limit ?1").bind(RELEASED).all();
    await env.DB.prepare("update shop set web = 0").run();
    for (const hold of results) await settle(env, hold).catch(() => {});
    const { left } = await env.DB.prepare("select count(*) as left from hold").first(), read = await OWNER.read(env);
    if (!left) await env.DB.prepare("delete from item").run();
    return { left, ...read };
  },
  tend: async (env) => ({ ...(await tend(env)), ...(await OWNER.read(env)) }),
};
const digest = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
function networkOf(from) {
  if (!from.includes(":")) return from;
  const mapped = /^(?:0*:)*:?(?:ffff:)(\d+\.\d+\.\d+\.\d+)$/i.exec(from);
  if (mapped) return mapped[1];
  const [head, tail] = from.toLowerCase().replace(/%.*$/, "").split("::"), left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}
async function buyerOf(request, env) {
  const from = request.headers.get("cf-connecting-ip");
  if (!from || !env.OWNER) return null;
  return [...(await digest(`${env.OWNER} ${networkOf(from)}`))].slice(0, 16).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function isOwner(request, env) {
  const [given, held] = await Promise.all([digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${env.OWNER}`)]);
  return Boolean(env.OWNER) && given.reduce((sum, byte, i) => sum | (byte ^ held[i]), 0) === 0;
}
async function bodyOf(request, most) {
  if (Number(request.headers.get("content-length") ?? 0) > most) refuse(413, "large");
  const text = await request.text();
  if (text.length > most) refuse(413, "large");
  try { return JSON.parse(text) ?? {}; } catch { return refuse(400, "basket"); }
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (!pathname.startsWith("/shop/api/")) return env.ASSETS.fetch(request);
    try {
      if (pathname === "/shop/api/stock" && request.method === "GET") {
        const [shops, items] = await env.DB.batch([env.DB.prepare("select web from shop"), env.DB.prepare("select id, amount, room from item where open = 1")]);
        return json(200, { open: Boolean(shops.results[0]?.web), items: Object.fromEntries(items.results.map(({ id, amount, room }) => [id, { amount, left: Math.min(room ?? SHOWN_MOST, SHOWN_MOST) }])) });
      }
      if (request.method !== "POST") return json(404, { error: "none" });
      if (pathname === "/shop/api/owner") {
        if (!(await isOwner(request, env))) return json(401, { error: "owner" });
        const { do: name, ...ask } = await bodyOf(request, 2_000_000);
        return Object.hasOwn(OWNER, name) ? json(200, await OWNER[name](env, ask, origin)) : json(404, { error: "none" });
      }
      if (pathname !== "/shop/api/pay") return json(404, { error: "none" });
      if (request.headers.get("origin") !== origin || !(request.headers.get("content-type") ?? "").startsWith("application/json")) return json(403, { error: "origin" });
      const { items, country } = await bodyOf(request, BODY_MOST);
      return json(200, { url: (await pay(env, origin, { id: crypto.randomUUID(), items, country: String(country ?? ""), web: true, who: await buyerOf(request, env) })).url });
    } catch (e) {
      return e instanceof Refused ? json(e.status, e.value) : json(503, { error: "away" });
    }
  },
};
