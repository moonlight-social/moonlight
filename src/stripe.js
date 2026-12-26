export const CURRENCIES = { gbp: 30, eur: 50, usd: 50, aud: 50, cad: 50 };
export const PRICE_MAX = 100_000;
const APART = 60, VERSION = "2026-09-30.endive", PAY_PAGE = "https://buy.stripe.com/";
export const isPayPage = (url) => typeof url === "string" && url.length < 500 && URL.canParse(url) && new URL(url).href.startsWith(PAY_PAGE);
export const tidyPrice = (price) => (Object.hasOwn(CURRENCIES, price?.currency) && Number.isInteger(price.amount) && price.amount >= CURRENCIES[price.currency] && price.amount <= PRICE_MAX ? { amount: price.amount, currency: price.currency } : null);
export class StripeTrouble extends Error { constructor(status, message) { super(message); this.status = status; } }

const permission = (message) => {
  const found = /rak_([a-z_]+)_(read|write)/.exec(message ?? "");
  return found ? `That key needs ${found[1].replaceAll("_", " ")} set to ${found[2]}` : "That key is missing a permission";
};

export function stripeAt(base = "https://api.stripe.com") {
  let next = 0;
  async function ask(key, path, form, once) {
    let reply, answer;
    next = Math.max(next + APART, Date.now());
    await new Promise((ready) => setTimeout(ready, next - Date.now()));
    try {
      reply = await fetch(`${base}/v1/${path}`, {
        method: form ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { authorization: `Bearer ${key}`, "stripe-version": VERSION, ...(once && { "idempotency-key": once }) },
        body: form && new URLSearchParams(form),
      });
      answer = await reply.json();
    } catch { throw new StripeTrouble(0, "Stripe didn't answer. Try again."); }
    if (reply.ok) return answer;
    throw new StripeTrouble(reply.status, reply.status === 401 ? "Stripe doesn't recognise that key" : reply.status === 403 ? permission(answer.error?.message) : reply.status === 404 ? "Stripe no longer has that" : "Stripe refused that. Try again.");
  }
  const allows = (key, path) => ask(key, path).then(() => true, (e) => { if (e.status === 403) return false; throw e; });
  const link = async (key, { amount, currency, title, after = "Go back to Moonlight to see the post." }, once) => {
    const { id, url } = await ask(key, "payment_links", {
      "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": currency, "line_items[0][price_data][unit_amount]": String(amount), "line_items[0][price_data][product_data][name]": title,
      "restrictions[completed_sessions][limit]": "1", "payment_method_types[0]": "card",
      "after_completion[type]": "hosted_confirmation", "after_completion[hosted_confirmation][custom_message]": after,
    }, once);
    return { id, url };
  };
  const turn = (key, id, on) => ask(key, `payment_links/${encodeURIComponent(id)}`, { active: String(on) });
  const paid = async (key, id) => {
    const { data } = await ask(key, `checkout/sessions?${new URLSearchParams({ payment_link: id, status: "complete", limit: "10" })}`);
    return data.some((session) => session.payment_link === id && session.payment_status === "paid");
  };
  async function check(key, currency) {
    if (await allows(key, "refunds?limit=1") || await allows(key, "payouts?limit=1")) throw new StripeTrouble(400, "That key can reach refunds or payouts. Set both to none.");
    const made = await link(key, { amount: 100, currency, title: "Moonlight" });
    try {
      if (!isPayPage(made.url)) throw new StripeTrouble(400, "Turn off your custom domain for payment links in Stripe");
      await paid(key, made.id);
    } finally { await turn(key, made.id, false); }
  }
  return { check, link, turn, paid };
}
