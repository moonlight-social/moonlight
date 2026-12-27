import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

export const KEY = "rk_test_madeupforthistest01", CHECKOUT_KEY = "rk_test_madeupforthecheckout1";
const under = (form, name) => Object.fromEntries(Object.entries(form).filter(([key]) => key.startsWith(`${name}[`)).map(([key, value]) => [key.slice(name.length + 1, -1), value]));
export async function fakeStripe(t) {
  const links = new Map(), sessions = [], calls = [], once = new Map(), products = new Map(), prices = new Map(), subscriptions = new Map(), DAY = 86_400, soon = () => Math.floor(Date.now() / 1000);
  const baskets = new Map(), charges = [];
  const fake = { baskets, charges,
    good({ name, text = "", amount, currency = "gbp", metadata = {} }) {
      const product = { id: `prod_${randomUUID()}`, name, description: text, active: true, metadata, created: soon() }, price = { id: `price_${randomUUID()}`, product: product.id, unit_amount: amount, currency, active: true };
      product.default_price = price.id;
      products.set(product.id, product); prices.set(price.id, price);
      return product;
    },
    reprice(product, amount) {
      const old = prices.get(product.default_price), price = { ...old, id: `price_${randomUUID()}`, unit_amount: amount };
      prices.set(price.id, price); product.default_price = price.id; old.active = false;
    },
    newestBasket: () => [...baskets.values()].at(-1),
    payBasket(session, address) {
      if (session.status !== "open") throw new Error(`the page is ${session.status}`);
      if (session.countries.length && !session.countries.includes(address?.country)) throw new Error("Stripe's page doesn't take that country");
      const payment = `pi_${randomUUID()}`;
      Object.assign(session, { status: "complete", payment_status: "paid", payment_intent: payment, url: null });
      if (address) { const { name, email, ...at } = address; Object.assign(session, { customer_details: { email, name }, collected_information: { shipping_details: { name, address: at } } }); }
      charges.push({ id: `ch_${randomUUID()}`, payment_intent: payment, amount: session.amount_total, refunded: false });
      return session;
    },
    refund(session) { charges.find((one) => one.payment_intent === session.payment_intent).refunded = true; },
    calls, links, sessions, products, prices, subscriptions, reaches: [], lacks: null, refuses: [], down: false, mayEnd: false, host: "https://buy.stripe.com/test_", linkFor: (title) => [...links.values()].findLast((link) => link.title === title), pay(link, status = "paid") { sessions.push({ id: `cs_test_${randomUUID()}`, payment_link: link.id, status: "complete", payment_status: status }); if (status === "paid") link.active = false; },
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
    const second = request.headers.authorization === `Bearer ${CHECKOUT_KEY}`;
    if (second && !path.startsWith("checkout/sessions")) return refuse(403, "The provided key does not have the required permissions for this endpoint.");
    if (!second && request.headers.authorization !== `Bearer ${KEY}`) return refuse(401, "Invalid API Key provided");
    if (path === "refunds" && request.method === "GET") return say(200, { data: [] });
    if (path === "refunds") return refuse(400, "One of the following params should be provided for this request: payment_intent or charge.");
    if (path.startsWith("refunds/")) return fake.reaches.includes("refunds") ? refuse(404, "No such refund") : refuse(403, "The provided key does not have the required permissions for this endpoint. Enabling Charges and Refunds Write ('charge_write') permissions on this key would allow this request to continue.");
    if (path === "payouts") return fake.reaches.includes("payouts") ? say(200, { data: [] }) : refuse(403, "The provided key does not have the required permissions for this endpoint. Enabling ('payout_read') permissions on this key would allow this request to continue.");
    if (fake.lacks && path.startsWith(fake.lacks.path)) return refuse(403, `The provided key does not have the required permissions for this endpoint. Enabling ('${fake.lacks.right}') permissions on this key would allow this request to continue.`);
    const right = fake.refuses.find((one) => path.startsWith(one));
    if (right) return refuse(403, `The provided key does not have the required permissions for this endpoint. Enabling ('${{ products: "product_write", prices: "plan_write", subscriptions: "subscription_read" }[right]}') permissions on this key would allow this request to continue.`);
    if (path === "products" && request.method === "POST") {
      if (!form.name) return refuse(400, "Missing required param: name.");
      const priced = under(form, "default_price_data"), made = fake.good({ name: form.name, text: form.description, metadata: under(form, "metadata"), amount: Number(priced.unit_amount), currency: priced.currency });
      if (!priced.currency) { prices.delete(made.default_price); made.default_price = null; }
      return say(200, made);
    }
    if (path === "products") {
      const on = [...products.values()].filter((one) => one.active && one.default_price).reverse(), from = searchParams.has("starting_after") ? on.findIndex((one) => one.id === searchParams.get("starting_after")) + 1 : 0, most = Number(searchParams.get("limit") ?? 10);
      return say(200, { data: on.slice(from, from + most).map((one) => ({ ...one, default_price: prices.get(one.default_price) })), has_more: on.length > from + most });
    }
    if (path.startsWith("products/")) {
      const product = products.get(path.slice(9));
      if (!product) return refuse(404, "No such product");
      const { name, description, active, default_price: price } = form;
      Object.assign(product, { ...(name && { name }), ...(description !== undefined && { description }), ...(active && { active: active === "true" }), ...(price && { default_price: price }), metadata: { ...product.metadata, ...under(form, "metadata") } });
      return say(200, product);
    }
    if (path === "charges") {
      const payment = searchParams.get("payment_intent");
      return say(200, { data: charges.filter((one) => !payment || one.payment_intent === payment) });
    }
    if (path === "prices" && request.method === "POST") {
      if (!form.currency) return refuse(400, "Missing required param: currency.");
      if (!products.has(form.product) || ![undefined, "month"].includes(form["recurring[interval]"])) return refuse(400, "unexpected form");
      const price = { id: `price_${randomUUID()}`, product: form.product, unit_amount: Number(form.unit_amount), currency: form.currency, active: true };
      prices.set(price.id, price);
      return say(200, price);
    }
    if (path.startsWith("prices/") && request.method === "POST") {
      const price = prices.get(path.slice(7));
      if (!price) return refuse(404, "No such price");
      if (form.active === "false" && products.get(price.product)?.default_price === price.id) return refuse(400, "This price cannot be archived because it is the default price of its product.");
      price.active = form.active === "true";
      return say(200, price);
    }
    if (path === "subscriptions") return say(200, { data: [...subscriptions.values()].slice(0, 1) });
    if (path.startsWith("subscriptions/") && request.method === "DELETE") {
      const sub = subscriptions.get(path.slice(14));
      if (!fake.mayEnd) return refuse(403, "The provided key does not have the required permissions for this endpoint. Enabling ('subscription_write') permissions on this key would allow this request to continue.");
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
    if (path === "checkout/sessions" && request.method === "POST") {
      const key = request.headers["idempotency-key"], now = soon();
      if (key && once.has(key)) return say(200, once.get(key));
      if (form.expires_at && (form.expires_at < now + 30 * 60 || form.expires_at > now + 24 * 3600)) return refuse(400, "The `expires_at` timestamp must be between 30 minutes and 24 hours from Checkout Session creation.");
      const lines = Object.keys(form).filter((name) => /^line_items\[\d+\]\[quantity\]$/.test(name)).map((name, i) => ({ quantity: Number(form[name]), amount: Number(form[`line_items[${i}][price_data][unit_amount]`]), currency: form[`line_items[${i}][price_data][currency]`], product: form[`line_items[${i}][price_data][product]`] }));
      if (form["payment_method_types[0]"]) return refuse(400, "The `payment_method_types` parameter is no longer supported when creating a Checkout Session.");
      if (!lines.length || form.mode !== "payment" || !form.success_url || form["allowed_payment_method_types[0]"] !== "card") return refuse(400, "unexpected form");
      if (!lines.every((line) => products.get(line.product)?.active)) return refuse(400, "No such product");
      const post = Number(form["shipping_options[0][shipping_rate_data][fixed_amount][amount]"] ?? 0), id = `cs_test_${randomUUID()}`;
      const made = { id, object: "checkout.session", mode: "payment", status: "open", payment_status: "unpaid", created: now, expires_at: Number(form.expires_at), url: `https://checkout.stripe.com/c/pay/${id}`, metadata: under(form, "metadata"), currency: lines[0].currency, amount_total: lines.reduce((sum, line) => sum + line.quantity * line.amount, post), shipping_cost: { amount_total: post }, payment_intent: null, lines, delivery: form["shipping_options[0][shipping_rate_data][display_name]"], countries: Object.keys(form).filter((name) => name.startsWith("shipping_address_collection")).map((name) => form[name]), success_url: form.success_url, cancel_url: form.cancel_url };
      baskets.set(id, made);
      if (key) once.set(key, made);
      return say(200, made);
    }
    if (path.startsWith("checkout/sessions/")) {
      const [id, expire] = path.slice(18).split("/"), session = baskets.get(id);
      if (!session) return refuse(404, "No such checkout.session");
      if (session.status === "open" && session.expires_at <= soon()) Object.assign(session, { status: "expired", url: null });
      if (!expire) return say(200, session);
      if (session.status !== "open") return refuse(400, "Only Checkout Sessions with a status in [\"open\"] can be expired.");
      return say(200, Object.assign(session, { status: "expired", url: null }));
    }
    if (path === "checkout/sessions" && request.method === "GET" && !searchParams.has("payment_link")) {
      const since = Number(searchParams.get("created[gte]") ?? 0), found = [...baskets.values()].reverse().filter((one) => one.created >= since && (!searchParams.has("status") || one.status === searchParams.get("status"))), from = searchParams.has("starting_after") ? found.findIndex((one) => one.id === searchParams.get("starting_after")) + 1 : 0, most = Number(searchParams.get("limit") ?? 10);
      return say(200, { data: found.slice(from, from + most), has_more: found.length > from + most });
    }
    if (path === "checkout/sessions" && request.method === "GET") return links.has(searchParams.get("payment_link")) ? say(200, { data: sessions.filter((one) => one.payment_link === searchParams.get("payment_link") && one.status === searchParams.get("status")) }) : refuse(400, "No such payment link");
    refuse(404, "Unrecognized request URL");
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  t?.after(() => { server.closeAllConnections(); server.close(); });
  return Object.assign(fake, { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } });
}
