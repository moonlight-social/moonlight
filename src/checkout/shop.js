import { ico, paint } from "./icons.js";

const $ = (at, from = document) => from.querySelector(at), all = (at) => [...document.querySelectorAll(at)];
const MOST = 10, KINDS = 20, page = document.body.dataset.page;
const read = () => { try { const held = JSON.parse(localStorage.getItem("basket")); return Array.isArray(held) ? held.filter((line) => typeof line?.id === "string" && Number.isInteger(line.count) && line.count > 0) : []; } catch { return []; } };
const keep = (lines) => { localStorage.setItem("basket", JSON.stringify(lines)); count(); };
const money = (amount, currency) => new Intl.NumberFormat("en-GB", { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" }).format(amount / 100);
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) { if (k in e) e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
function count() {
  const total = read().reduce((sum, line) => sum + line.count, 0), badge = $(".basket b");
  badge.textContent = total;
  badge.hidden = !total;
  $(".basket").setAttribute("aria-label", total ? `Basket, ${total}` : "Basket");
}
for (const spot of all("[data-ico]")) spot.replaceWith(ico(spot.dataset.ico, Number(spot.dataset.size)));
const getStock = () => fetch("/shop/api/stock").then((r) => (r.ok ? r.json() : null)).catch(() => null);
const getGoods = () => fetch("/shop/goods.json").then((r) => r.json());

function product(stock) {
  const form = $("form.add"), pick = form.elements.option, many = form.elements.count, price = $(".price"), go = $("button", form), done = $("[role=status]", form), { currency } = form.dataset;
  const now = () => stock?.items[pick.value];
  function draw() {
    const at = now(), left = at?.left ?? 0;
    if (at) price.textContent = money(at.amount, currency);
    go.disabled = !stock?.open || !left;
    go.textContent = !stock ? "Try again later" : !stock.open ? "Closed" : left ? "Add to basket" : "Sold out";
    many.replaceChildren(...Array.from({ length: Math.max(1, Math.min(left, MOST)) }, (_, i) => h("option", { value: String(i + 1), textContent: String(i + 1) })));
  }
  if (stock && pick.options) for (const option of pick.options) if (!stock.items[option.value]?.left) option.textContent += " (sold out)";
  pick.addEventListener?.("change", () => { done.textContent = ""; draw(); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const lines = read(), line = lines.find((one) => one.id === pick.value), left = Math.min(now().left, MOST);
    if (!line && lines.length >= KINDS) { done.textContent = "Your basket is full"; return; }
    if (line) line.count = Math.min(left, line.count + Number(many.value)); else lines.push({ id: pick.value, count: Number(many.value) });
    keep(lines);
    paint($(".basket .ico"));
    done.replaceChildren(h("a", { href: "/shop/basket", textContent: "Go to basket" }));
  });
  draw();
}

async function basket(stock) {
  const box = $(".lines"), goods = await getGoods(), { currency, rates } = goods, options = new Map(goods.products.flatMap((one) => one.options.map((option) => [option.id, { ...option, of: one }])));
  let country = localStorage.getItem("country") ?? navigator.language.split("-")[1] ?? "", wrong = "", paying = false, out = [];
  const countries = Object.entries(goods.countries).sort(([, a], [, b]) => a.localeCompare(b));
  if (!goods.countries[country]) country = countries.length === 1 ? countries[0][0] : "";
  async function pay() {
    paying = true; wrong = ""; out = [];
    draw();
    try {
      const r = await fetch("/shop/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: read(), country }) }), said = await r.json();
      if (r.ok && /^https:\/\/checkout\.stripe\.com\//.test(said.url)) { sessionStorage.setItem("bought", JSON.stringify(read().filter((line) => options.has(line.id)).map((line) => { const { label, of } = options.get(line.id); return { count: line.count, name: of.name, label, picture: of.picture }; }))); return void location.assign(said.url); }
      out = said.items ?? [];
      wrong = { out: "Sold out", gone: "No longer for sale", country: "No delivery there", closed: "This shop is closed", many: "Finish your other payment first", basket: "Check your basket" }[said.error] ?? "That didn't work. Try again.";
    } catch { wrong = "That didn't work. Try again."; }
    stock = (await getStock()) ?? stock;
    paying = false;
    draw();
  }
  function draw() {
    const lines = read().filter((line) => options.has(line.id)), priced = lines.map((line) => ({ ...line, ...options.get(line.id), amount: stock?.items[line.id]?.amount ?? options.get(line.id).amount, left: stock?.items[line.id]?.left ?? 0 }));
    if (!lines.length) return void box.replaceChildren(h("p", { className: "soft", textContent: "Your basket is empty" }), h("a", { className: "btn", href: "/shop/", textContent: "Shop" }));
    const rate = rates.find((one) => one.countries.includes(country)), sum = priced.reduce((total, line) => total + line.count * line.amount, 0), short = priced.some((line) => line.count > line.left);
    const change = (id, amount) => { keep(read().map((line) => (line.id === id ? { ...line, count: amount } : line)).filter((line) => line.count)); wrong = ""; out = []; draw(); };
    box.replaceChildren(
      h("ul", { className: "rows" }, priced.map((line) => h("li", {},
        line.of.picture ? h("img", { src: `/${line.of.picture}`, alt: "" }) : null,
        h("div", { className: "what" }, h("a", { href: `/shop/${line.of.id}`, textContent: line.of.name }), line.label ? h("span", { className: "soft", textContent: line.label }) : null, stock && (!line.left || out.includes(line.id)) ? h("strong", { className: "wrong", textContent: line.left ? `Only ${line.left} left` : "Sold out" }) : null),
        h("select", { ariaLabel: `How many ${line.of.name}`, disabled: paying, onchange: (e) => change(line.id, Number(e.target.value)) }, Array.from({ length: Math.max(line.count, Math.min(line.left, MOST)) }, (_, i) => h("option", { value: String(i + 1), selected: i + 1 === line.count, textContent: String(i + 1) }))),
        h("span", { textContent: money(line.count * line.amount, currency) }),
        h("button", { type: "button", className: "plain", ariaLabel: `Remove ${line.of.name}`, disabled: paying, onclick: () => change(line.id, 0) }, ico("close", 18))))),
      h("label", { className: "to" }, "Deliver to", h("select", { name: "country", disabled: paying, onchange: (e) => { country = e.target.value; localStorage.setItem("country", country); wrong = ""; draw(); } }, h("option", { value: "", textContent: "Choose a country", disabled: true, selected: !country }), countries.map(([code, name]) => h("option", { value: code, selected: code === country, textContent: name })))),
      h("dl", {}, rate ? [h("dt", { textContent: rate.name }), h("dd", { textContent: rate.amount ? money(rate.amount, currency) : "Free" })] : null, h("dt", { textContent: "Total" }), h("dd", { className: "total", textContent: money(sum + (rate?.amount ?? 0), currency) })),
      h("p", { className: "wrong", role: "alert", textContent: wrong }),
      h("button", { type: "button", className: "btn", disabled: paying || !rate || !stock?.open || short, onclick: pay, textContent: paying ? "Opening Stripe…" : stock?.open === false ? "Closed" : "Pay" }));
  }
  draw();
}

function paid() {
  const spot = $(".done"), face = $(".ring img"), wait = matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 1;
  let bought = [];
  try { bought = JSON.parse(sessionStorage.getItem("bought")) ?? []; } catch {}
  localStorage.removeItem("basket");
  $(".ring").prepend(ico("moon-hidden", 176));
  paint($(".ring .ico"), 2.4);
  const tick = ico("tick", face ? 26 : 84);
  $(".ring .tick").append(tick);
  setTimeout(() => { spot.classList.add("lands"); paint(tick, 1.4); }, wait * 800);
  $(".bought").replaceChildren(...bought.map((line) => h("li", {}, line.picture ? h("img", { src: `/${line.picture}`, alt: "" }) : null, h("div", { className: "what" }, h("strong", { textContent: line.name }), line.label ? h("span", { className: "soft", textContent: line.label }) : null), line.count > 1 ? h("span", { textContent: `× ${line.count}` }) : null)));
}

if (page === "paid") paid();
count();
if (page === "product") product(await getStock());
if (page === "basket") await basket(await getStock());
if (page === "shop") { const stock = await getStock(); if (stock) for (const card of all("[data-options]")) if (!card.dataset.options.split(" ").some((id) => stock.items[id]?.left)) $(".price", card).textContent = "Sold out"; }
