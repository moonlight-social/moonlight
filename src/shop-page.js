import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countryName, listed } from "../public/countries.js";
import { HOME, isFilm, money, nameFor, safe, shell } from "./web-page.js";

const WORKER = readFileSync(join(import.meta.dirname, "checkout", "worker.js"), "utf8"), SCRIPT = readFileSync(join(import.meta.dirname, "checkout", "shop.js"), "utf8");
const ROUTES = JSON.stringify({ version: 1, include: ["/shop/api/*"], exclude: [] });
const HEADERS = `/shop/*
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
`;
const BASKET = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5h18l-1.8 9a2 2 0 0 1-2 1.5H6.800a2 2 0 0 1-2-1.500zM8 9.500l3-6M16 9.500l-3-6"/></svg>`;
const STYLE = `
.bar{display:flex;align-items:center;gap:16px}.bar h1{flex:1;min-width:0;font-size:clamp(26px,5vw,38px)}.bar h1 a{color:inherit;text-decoration:none}
.basket{position:relative;display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink)}.basket b{position:absolute;top:-8px;right:-8px;min-width:22px;padding:0 6px;border-radius:11px;background:var(--red);color:#fff;font-size:13px;line-height:22px;text-align:center}[hidden]{display:none!important}
.goods{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:18px}.goods a{display:grid;gap:4px;align-content:start;color:inherit;text-decoration:none}.goods img,.goods video,.goods i{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px;background:var(--deep)}.goods strong{margin-top:6px;color:var(--ink)}
.shots{display:grid;grid-auto-flow:column;grid-auto-columns:100%;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory}.shots:has(:nth-child(2)){grid-auto-columns:88%}.shots img,.shots video{scroll-snap-align:start;width:100%;height:100%;max-height:58vh;object-fit:contain;border-radius:16px;background:var(--deep)}
.price{font-size:22px;font-weight:600;color:var(--ink)}form.add{display:flex;flex-wrap:wrap;align-items:end;gap:12px}label{display:grid;gap:4px;font-size:15px;color:var(--soft)}
select{min-height:46px;max-width:100%;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);font:inherit}button.btn{border:0;font:inherit;font-weight:600;cursor:pointer;justify-content:center}button:disabled{opacity:.55;cursor:default}
.words{white-space:pre-wrap}.facts{display:grid;gap:14px;border-top:1px solid var(--line);padding-top:20px}.facts h2{font-size:18px}.facts p{white-space:pre-wrap}
.lines{display:grid;gap:18px}.rows{display:grid;gap:14px}.rows li{display:flex;align-items:center;gap:14px;padding-bottom:14px;border-bottom:1px solid var(--line)}.rows img{width:64px;height:64px;border-radius:10px;object-fit:cover}.what{flex:1;min-width:0;display:grid}.what a{color:var(--ink);font-weight:600}
.plain{width:40px;height:40px;border:0;background:none;color:var(--soft);font-size:24px;cursor:pointer}.wrong{color:var(--pink)}.wrong:empty{display:none}dl{display:grid;grid-template-columns:1fr auto;gap:8px;margin:0}dd{margin:0;text-align:right}.total{font-size:20px;font-weight:600;color:var(--ink)}
@media(max-width:520px){.rows li{flex-wrap:wrap}.what{flex-basis:60%}}`;

export function drawShop({ address, name, details, currency, rates, products, mediaDir, bind }) {
  const called = safe(name), from = (product) => { const least = Math.min(...product.options.map((option) => option.amount)); return `${product.options.some((option) => option.amount !== least) ? "From " : ""}${money({ amount: least, currency })}`; };
  const shot = (product) => product.media.find((m) => !isFilm(m.type)), bar = `<header class="bar"><h1><a href="/shop/">${called}</a></h1><a class="basket" href="/shop/basket" aria-label="Basket">${BASKET}<b hidden></b></a></header>`;
  const foot = `<footer><a href="/">${called}</a> · Made with <a href="${HOME}">Moonlight</a></footer>`;
  const draw = (title, page, body, head = "") => shell(title, head, [bar, body, foot].join("\n"), { style: STYLE, page, script: "/shop/shop.js" });
  const about = (title, text, path, picture) => ["title", "description"].map((one, i) => `<meta property="og:${one}" content="${safe([title, text][i].replace(/\s+/g, " ").slice(0, 200))}">`).join("\n") + `\n<meta name="description" content="${safe(text.replace(/\s+/g, " ").slice(0, 200))}">\n<meta property="og:type" content="website">\n<meta property="og:url" content="${address}${path}">\n${picture ? `<meta property="og:image" content="${address}/${nameFor(picture)}">\n<meta name="twitter:card" content="summary_large_image">\n` : ""}`;
  const seen = (m, cls = "") => (isFilm(m.type) ? `<video src="/${nameFor(m)}"${cls ? " muted" : " controls"} playsinline preload="metadata"></video>` : `<img src="/${nameFor(m)}" alt=""${cls && ' loading="lazy"'}>`);
  const deliver = rates.map((rate) => `<p>${safe(rate.name)}: ${rate.amount ? safe(money({ amount: rate.amount, currency })) : "Free"}, ${safe(listed(rate.countries))}</p>`).join("");
  const seller = `<section class="facts"><h2>Delivery</h2>${deliver}<h2>Returns</h2><p>${safe(details.returns)}</p><h2>Seller</h2><p>${safe(details.name)}\n${safe(details.address)}\n${safe(details.contact)}</p></section>`;
  const pages = {
    "shop/index.html": draw(called, "shop", products.length ? `<div class="goods">${products.map((product) => `<a href="/shop/${product.id}" data-options="${product.options.map((option) => option.id).join(" ")}">${product.media[0] ? seen(product.media[0], "small") : "<i></i>"}<strong>${safe(product.name)}</strong><span class="price">${safe(from(product))}</span></a>`).join("")}</div>${seller}` : `<p class="soft">Nothing for sale yet</p>${seller}`, about(name, `Shop with ${name}`, "/shop/", products.map(shot).find(Boolean))),
    "shop/basket.html": draw(`Basket · ${called}`, "basket", `<h2>Basket</h2><div class="lines"></div>`),
    "shop/paid.html": draw(`Paid · ${called}`, "paid", `<h2>Thank you</h2><p>${called} has your order.</p>`),
    ...Object.fromEntries(products.map((product) => {
      const { options } = product, choose = options.length > 1 ? `<label>Option<select name="option">${options.map((option) => `<option value="${option.id}">${safe(option.label)}</option>`).join("")}</select></label>` : `<input type="hidden" name="option" value="${options[0].id}">`;
      return [`shop/${product.id}.html`, draw(`${safe(product.name)} · ${called}`, "product", `${product.media.length ? `<div class="shots">${product.media.map((m) => seen(m)).join("")}</div>` : ""}<h2>${safe(product.name)}</h2><p class="price">${safe(money({ amount: options[0].amount, currency }))}</p><form class="add" data-currency="${currency}">${choose}<label>How many<select name="count"><option value="1">1</option></select></label><button class="btn" disabled>Add to basket</button><span role="status"></span></form>${product.text ? `<p class="words">${safe(product.text)}</p>` : ""}<p>Delivery: ${safe(product.delivery)}</p>${seller}`, about(product.name, product.text || `From ${name}`, `/shop/${product.id}`, shot(product)))];
    })),
  };
  const goods = JSON.stringify({ currency, rates: rates.map(({ name: called_, amount, countries }) => ({ name: called_, amount, countries })), countries: Object.fromEntries(rates.flatMap((rate) => rate.countries).map((code) => [code, countryName(code)])), products: products.map((product) => ({ id: product.id, name: product.name, ...(shot(product) && { picture: nameFor(shot(product)) }), options: product.options.map(({ id, label, amount }) => ({ id, label, amount })) })) });
  const written = (file, type, text) => ({ name: file, type, read: () => Buffer.from(text) });
  const files = [
    ...Object.entries(pages).map(([file, text]) => written(file, "text/html; charset=utf-8", text)), written("shop/goods.json", "application/json", goods), written("shop/shop.js", "text/javascript; charset=utf-8", SCRIPT),
    ...products.flatMap((product) => product.media).map((m) => ({ name: nameFor(m), type: m.type, lasting: true, from: join(mediaDir, m.id), read: () => readFileSync(join(mediaDir, m.id)) })),
  ];
  const mark = createHash("sha256").update(JSON.stringify(bind)).digest("base64url"), sum = createHash("sha256").update(HEADERS).update(WORKER).update(SCRIPT).update(goods).update(mark);
  for (const text of Object.values(pages)) sum.update(text);
  return { files, headers: HEADERS, worker: WORKER, routes: ROUTES, bind: { ...bind, mark }, sum: sum.digest("hex") };
}
