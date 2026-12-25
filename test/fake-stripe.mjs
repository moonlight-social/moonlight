import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

export const KEY = "rk_test_madeupforthistest01";
export async function fakeStripe(t) {
  const links = new Map(), sessions = [], calls = [], once = new Map();
  const fake = { calls, links, sessions, reaches: [], lacks: null, down: false, host: "https://buy.stripe.com/test_", linkFor: (title) => [...links.values()].findLast((link) => link.title === title), pay(link, status = "paid") { sessions.push({ id: `cs_test_${randomUUID()}`, payment_link: link.id, status: "complete", payment_status: status }); if (status === "paid") link.active = false; } };
  const server = createServer(async (request, response) => {
    const parts = []; for await (const part of request) parts.push(part);
    const { pathname, searchParams } = new URL(request.url, "http://fake"), path = pathname.replace("/v1/", ""), form = Object.fromEntries(new URLSearchParams(Buffer.concat(parts).toString()));
    const say = (status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value)), refuse = (status, message) => say(status, { error: { type: "invalid_request_error", message } });
    calls.push({ method: request.method, path, form, version: request.headers["stripe-version"], agent: request.headers["user-agent"] });
    if (fake.down) return refuse(500, "down");
    if (request.headers.authorization !== `Bearer ${KEY}`) return refuse(401, "Invalid API Key provided");
    if (path === "refunds" || path === "payouts") return fake.reaches.includes(path) ? say(200, { data: [] }) : refuse(403, `Having the 'rak_${path.slice(0, -1)}_read' permission would allow this request to continue.`);
    if (fake.lacks && path.startsWith(fake.lacks.path)) return refuse(403, `Having the '${fake.lacks.right}' permission would allow this request to continue.`);
    if (path === "payment_links" && request.method === "POST") {
      const key = request.headers["idempotency-key"];
      if (key && once.has(key)) return say(200, once.get(key));
      if (form["restrictions[completed_sessions][limit]"] !== "1" || form["line_items[0][quantity]"] !== "1" || form["payment_method_types[0]"] !== "card" || form["after_completion[type]"] !== "hosted_confirmation") return refuse(400, "unexpected form");
      const id = `plink_${randomUUID()}`, link = { id, url: fake.host + id.slice(6), active: true, title: form["line_items[0][price_data][product_data][name]"], amount: Number(form["line_items[0][price_data][unit_amount]"]), currency: form["line_items[0][price_data][currency]"] };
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
