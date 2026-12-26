import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

export const KEY = "rk_test_madeupforthistest01";
export async function fakeStripe(t) {
  const links = new Map(), sessions = [], calls = [], once = new Map(), products = new Map(), prices = new Map(), subscriptions = new Map(), DAY = 86_400, soon = () => Math.floor(Date.now() / 1000);
  const fake = { calls, links, sessions, products, prices, subscriptions, reaches: [], lacks: null, refuses: [], down: false, mayEnd: false, host: "https://buy.stripe.com/test_", linkFor: (title) => [...links.values()].findLast((link) => link.title === title), pay(link, status = "paid") { sessions.push({ id: `cs_test_${randomUUID()}`, payment_link: link.id, status: "complete", payment_status: status }); if (status === "paid") link.active = false; },
    subscribe(link) {
      const id = `sub_${randomUUID()}`, start = soon(), price = prices.get(link.price);
      subscriptions.set(id, { id, object: "subscription", status: "active", start_date: start, cancel_at_period_end: false, cancel_at: null, ended_at: null, cancellation_details: { reason: null }, items: { data: [{ current_period_start: start, current_period_end: start + 30 * DAY, price }] } });
      sessions.push({ id: `cs_test_${randomUUID()}`, mode: "subscription", payment_link: link.id, status: "complete", payment_status: "paid", subscription: id });
      link.active = false;
      return subscriptions.get(id);
    },
    turn(sub, { from, to, ...more }) { Object.assign(sub, more); const [item] = sub.items.data; if (from !== undefined) item.current_period_start = Math.floor(from / 1000); if (to !== undefined) item.current_period_end = Math.floor(to / 1000); } };
  const server = createServer(async (request, response) => {
    const parts = []; for await (const part of request) parts.push(part);
    const { pathname, searchParams } = new URL(request.url, "http://fake"), path = pathname.replace("/v1/", ""), form = Object.fromEntries(new URLSearchParams(Buffer.concat(parts).toString()));
    const say = (status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value)), refuse = (status, message) => say(status, { error: { type: "invalid_request_error", message } });
    calls.push({ method: request.method, path, form, version: request.headers["stripe-version"], agent: request.headers["user-agent"] });
    if (fake.down) return refuse(500, "down");
    if (request.headers.authorization !== `Bearer ${KEY}`) return refuse(401, "Invalid API Key provided");
    if (path === "refunds" || path === "payouts") return fake.reaches.includes(path) ? say(200, { data: [] }) : refuse(403, `Having the 'rak_${path.slice(0, -1)}_read' permission would allow this request to continue.`);
    if (fake.lacks && path.startsWith(fake.lacks.path)) return refuse(403, `Having the '${fake.lacks.right}' permission would allow this request to continue.`);
    const right = fake.refuses.find((one) => path.startsWith(one));
    if (right) return refuse(403, `Having the 'rak_${{ products: "product_write", prices: "plan_write", subscriptions: "subscription_read" }[right]}' permission would allow this request to continue.`);
    if (path === "products" && request.method === "POST") {
      if (!form.name) return refuse(400, "Missing required param: name.");
      const product = { id: `prod_${randomUUID()}`, name: form.name, active: true };
      products.set(product.id, product);
      return say(200, product);
    }
    if (path === "prices" && request.method === "POST") {
      if (!form.currency) return refuse(400, "Missing required param: currency.");
      if (!products.has(form.product) || form["recurring[interval]"] !== "month") return refuse(400, "unexpected form");
      const price = { id: `price_${randomUUID()}`, product: form.product, unit_amount: Number(form.unit_amount), currency: form.currency, active: true };
      prices.set(price.id, price);
      return say(200, price);
    }
    if (path.startsWith("prices/") && request.method === "POST") {
      const price = prices.get(path.slice(7));
      if (!price) return refuse(404, "No such price");
      price.active = form.active === "true";
      return say(200, price);
    }
    if (path === "subscriptions") return say(200, { data: [...subscriptions.values()].slice(0, 1) });
    if (path.startsWith("subscriptions/") && request.method === "DELETE") {
      const sub = subscriptions.get(path.slice(14));
      if (!fake.mayEnd) return refuse(403, "Having the 'rak_subscription_write' permission would allow this request to continue.");
      return sub ? say(200, Object.assign(sub, { status: "canceled", ended_at: soon() })) : refuse(404, "No such subscription");
    }
    if (path.startsWith("subscriptions/")) return subscriptions.has(path.slice(14)) ? say(200, subscriptions.get(path.slice(14))) : refuse(404, "No such subscription");
    if (path === "payment_links" && request.method === "POST") {
      const key = request.headers["idempotency-key"];
      if (key && once.has(key)) return say(200, once.get(key));
      if (form["restrictions[completed_sessions][limit]"] !== "1" || form["line_items[0][quantity]"] !== "1" || form["payment_method_types[0]"] !== "card" || form["after_completion[type]"] !== "hosted_confirmation") return refuse(400, "unexpected form");
      const monthly = prices.get(form["line_items[0][price]"]);
      if (form["line_items[0][price]"] && !monthly?.active) return refuse(400, "The price specified is inactive");
      const id = `plink_${randomUUID()}`, link = { id, url: fake.host + id.slice(6), active: true, ...(monthly ? { price: monthly.id, title: products.get(monthly.product).name, amount: monthly.unit_amount, currency: monthly.currency } : { title: form["line_items[0][price_data][product_data][name]"], amount: Number(form["line_items[0][price_data][unit_amount]"]), currency: form["line_items[0][price_data][currency]"] }) };
      links.set(id, link);
      if (key) once.set(key, link);
      return say(200, link);
    }
    if (path.startsWith("payment_links/") && request.method === "POST") {
      const link = links.get(path.slice(14));
      if (!link) return refuse(404, "No such payment link");
      link.active = form.active === "true";
      return say(200, link);
    }
    if (path === "checkout/sessions" && request.method === "GET") return links.has(searchParams.get("payment_link")) ? say(200, { data: sessions.filter((one) => one.payment_link === searchParams.get("payment_link") && one.status === searchParams.get("status")) }) : refuse(400, "No such payment link");
    refuse(404, "Unrecognized request URL");
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  t?.after(() => { server.closeAllConnections(); server.close(); });
  return Object.assign(fake, { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } });
}
