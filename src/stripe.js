export const CURRENCIES = { gbp: 30, eur: 50, usd: 50, aud: 50, cad: 50 };
export const PRICE_MAX = 100_000;
const APART = 60, GOODS_PAGES = 20, VERSION = "2026-09-30.endive", PAY_PAGE = "https://buy.stripe.com/", BASKET_PAGE = "https://checkout.stripe.com/", CUSTOMER_PAGE = "https://billing.stripe.com/p/login/";
const isUnder = (url, page, most = 500) => typeof url === "string" && url.length < most && URL.canParse(url) && new URL(url).href.startsWith(page);
export const isPayPage = (url) => isUnder(url, PAY_PAGE);
export const isBasketPage = (url) => isUnder(url, BASKET_PAGE, 4000);
export const isCustomerPage = (url) => isUnder(url, CUSTOMER_PAGE) && new URL(url).href.length > CUSTOMER_PAGE.length;
export const isTestPage = (url) => isUnder(url, `${CUSTOMER_PAGE}test_`);
const isSubscription = (id) => typeof id === "string" && /^sub_[A-Za-z0-9_-]{1,200}$/.test(id);
export const tidyPrice = (price) => (Object.hasOwn(CURRENCIES, price?.currency) && Number.isInteger(price.amount) && price.amount >= CURRENCIES[price.currency] && price.amount <= PRICE_MAX ? { amount: price.amount, currency: price.currency } : null);
export class StripeTrouble extends Error { constructor(status, message) { super(message); this.status = status; } }

const permission = (message) => {
  const found = /'(?:rak_)?([a-z_]+)_(read|write)'/.exec(message ?? "");
  return found ? `That key needs ${found[1].replace(/^plan$/, "price").replaceAll("_", " ")} set to ${found[2]}` : "That key is missing a permission";
};

export function stripeAt(base = "https://api.stripe.com") {
  let next = 0;
  async function ask(key, path, form, once, method = form ? "POST" : "GET") {
    let reply, answer;
    next = Math.max(next + APART, Date.now());
    await new Promise((ready) => setTimeout(ready, next - Date.now()));
    try {
      reply = await fetch(`${base}/v1/${path}`, {
        method, redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { authorization: `Bearer ${key}`, "stripe-version": VERSION, ...(once && { "idempotency-key": once }) },
        body: form && new URLSearchParams(form),
      });
      answer = await reply.json();
    } catch { throw new StripeTrouble(0, "Stripe didn't answer. Try again."); }
    if (reply.ok) return answer;
    throw new StripeTrouble(reply.status, reply.status === 401 ? "Stripe doesn't recognise that key" : reply.status === 403 ? permission(answer.error?.message) : reply.status === 404 ? "Stripe no longer has that" : "Stripe refused that. Try again.");
  }
  const refuses = (key, path, form) => ask(key, path, form).then(() => false, (e) => { if (e.status === 403) return true; if (e.status === 400 || e.status === 404) return false; throw e; });
  const allows = (key, path) => ask(key, path).then(() => true, (e) => { if (e.status === 403) return false; throw e; });
  const link = async (key, { price, amount, currency, title, after = "Go back to Moonlight to see the post." }, once) => {
    const { id, url } = await ask(key, "payment_links", {
      "line_items[0][quantity]": "1", ...(price ? { "line_items[0][price]": price } : { "line_items[0][price_data][currency]": currency, "line_items[0][price_data][unit_amount]": String(amount), "line_items[0][price_data][product_data][name]": title }),
      "restrictions[completed_sessions][limit]": "1", "payment_method_types[0]": "card",
      "after_completion[type]": "hosted_confirmation", "after_completion[hosted_confirmation][custom_message]": after,
    }, once);
    return { id, url };
  };
  const turn = (key, id, on) => ask(key, `payment_links/${encodeURIComponent(id)}`, { active: String(on) });
  const paid = async (key, id) => {
    const { data } = await ask(key, `checkout/sessions?${new URLSearchParams({ payment_link: id, status: "complete", limit: "10" })}`);
    return data.find((session) => session.payment_link === id && session.payment_status === "paid") ?? null;
  };
  const product = async (key, name) => (await ask(key, "products", { name })).id;
  const monthly = async (key, { amount, currency, product: of }) => (await ask(key, "prices", { currency, unit_amount: String(amount), "recurring[interval]": "month", product: of })).id;
  const retire = (key, id) => ask(key, `prices/${encodeURIComponent(id)}`, { active: "false" });
  async function needs(key) {
    return [await refuses(key, "products/prod_moonlightcheck", { active: "false" }) && "Products: write", await refuses(key, "prices/price_moonlightcheck", { active: "false" }) && "Prices: write", await refuses(key, "subscriptions?limit=1") && "Subscriptions: read"].filter(Boolean);
  }
  async function subscription(key, id) {
    if (!isSubscription(id)) throw new StripeTrouble(404, "Stripe no longer has that");
    const told = await ask(key, `subscriptions/${encodeURIComponent(id)}`), item = told.items?.data?.[0], at = (seconds) => (Number.isFinite(seconds) ? seconds * 1000 : null);
    const start = at(item?.current_period_start), end = at(item?.current_period_end);
    if (told.id !== id || start === null || end === null) throw new StripeTrouble(0, "Stripe didn't answer. Try again.");
    return { status: told.status, began: at(told.start_date) ?? 0, start, end, cancelAt: at(told.cancel_at) ?? (told.cancel_at_period_end === true ? end : null), endedAt: at(told.ended_at), reason: told.cancellation_details?.reason ?? null };
  }
  const cancel = (key, id) => { if (!isSubscription(id)) throw new StripeTrouble(404, "Stripe no longer has that"); return ask(key, `subscriptions/${encodeURIComponent(id)}`, undefined, undefined, "DELETE"); };
  async function check(key, currency) {
    if (!(await refuses(key, "refunds/re_moonlightcheck", { "metadata[moonlight]": "check" }))) throw new StripeTrouble(400, "That key can make refunds. Set Charges and Refunds to read.");
    if (await allows(key, "payouts?limit=1")) throw new StripeTrouble(400, "That key can reach payouts. Set Payouts to none.");
    const made = await link(key, { amount: 100, currency, title: "Moonlight" });
    try {
      if (!isPayPage(made.url)) throw new StripeTrouble(400, "Turn off your custom domain for payment links in Stripe");
      await paid(key, made.id);
    } finally { await turn(key, made.id, false); }
  }
  async function shopNeeds(key) {
    return [await refuses(key, "products/prod_moonlightcheck", { active: "false" }) && "Products: write", await refuses(key, "prices/price_moonlightcheck", { active: "false" }) && "Prices: write", await refuses(key, "checkout/sessions?limit=1") && "Checkout Sessions: read", await refuses(key, "charges?limit=1") && "Charges and Refunds: read"].filter(Boolean);
  }
  async function checkoutKey(key) {
    if (await allows(key, "refunds?limit=1") || await allows(key, "payouts?limit=1")) throw new StripeTrouble(400, "That key can reach refunds or payouts. Set both to none.");
    if (await refuses(key, "checkout/sessions/none/expire", {})) throw new StripeTrouble(400, "That key needs Checkout Sessions set to write");
  }
  const at = (path, id) => `${path}/${encodeURIComponent(id)}`;
  async function goods(key) {
    const found = [];
    for (let after = null, page = 0; page < GOODS_PAGES; page++) {
      const { data, has_more: more } = await ask(key, `products?${new URLSearchParams({ active: "true", limit: "100", "expand[]": "data.default_price", ...(after && { starting_after: after }) })}`);
      for (const one of data) found.push({ id: one.id, name: String(one.name ?? ""), text: String(one.description ?? ""), meta: one.metadata ?? {}, price: one.default_price?.active && !one.default_price.recurring && Number.isInteger(one.default_price.unit_amount) ? { id: one.default_price.id, amount: one.default_price.unit_amount, currency: one.default_price.currency } : null });
      if (!more || !data.length) break;
      after = data.at(-1).id;
    }
    return found;
  }
  async function addGood(key, { name, text, amount, currency, meta }, once) {
    const { id, default_price: price } = await ask(key, "products", { name, ...(text && { description: text }), "default_price_data[currency]": currency, "default_price_data[unit_amount]": String(amount), ...Object.fromEntries(Object.entries(meta).map(([k, v]) => [`metadata[${k}]`, v])) }, once);
    return { id, price };
  }
  const wordGood = (key, id, { name, text, meta = {} }) => ask(key, at("products", id), { name, description: text, ...Object.fromEntries(Object.entries(meta).map(([k, v]) => [`metadata[${k}]`, v])) });
  async function priceGood(key, id, { amount, currency }, old) {
    const { id: price } = await ask(key, "prices", { product: id, currency, unit_amount: String(amount) });
    await ask(key, at("products", id), { default_price: price });
    if (old) await retire(key, old);
    return price;
  }
  const dropGood = (key, id) => ask(key, at("products", id), { active: "false" });
  const session = (key, id) => ask(key, at("checkout/sessions", id));
  const sessions = (key, { since = 0, after = null }) => ask(key, `checkout/sessions?${new URLSearchParams({ status: "complete", limit: "100", ...(since && { "created[gte]": String(Math.floor(since / 1000)) }), ...(after && { starting_after: after }) })}`);
  async function refunded(key, payment) {
    const { data } = await ask(key, `charges?${new URLSearchParams({ payment_intent: payment, limit: "10" })}`);
    return data.some((charge) => charge.refunded === true);
  }
  return { check, link, turn, paid, needs, product, monthly, retire, subscription, cancel, shopNeeds, checkoutKey, goods, addGood, wordGood, priceGood, dropGood, session, sessions, refunded };
}
