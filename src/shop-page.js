import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countryName, listed } from "../public/countries.js";
import { RED, shadesOf } from "./shop-colour.js";
import { faceName, isFilm, MADE, money, nameFor, safe, shell } from "./web-page.js";

const WORKER = readFileSync(join(import.meta.dirname, "checkout", "worker.js"), "utf8"), SCRIPT = readFileSync(join(import.meta.dirname, "checkout", "shop.js"), "utf8");
const ART = ["icons.js", "stroke.svg", "wash.svg", "wash-light.svg"].map((file) => ({ file, bytes: readFileSync(join(import.meta.dirname, "..", "public", file)) }));
const PETAL = `<svg viewBox="-4 -5 8 10"><path fill="currentColor" d="M0-4C2.6-2 2.6 2 0 4C-2.6 2-2.6-2 0-4z"/></svg>`, PETALS = Array.from({ length: 14 }, (_, n) => `<i style="left:${(n * 37 + 9) % 100}%;--by:${(n * 53) % 160 - 110}px;--turn:${300 + (n * 71) % 500}deg;--wide:${9 + (n * 5) % 9}px;animation-delay:${(0.9 + (n * 0.37) % 2.2).toFixed(2)}s;animation-duration:${(4.5 + (n * 0.83) % 3).toFixed(1)}s">${PETAL}</i>`).join("");
const ROUTES = JSON.stringify({ version: 1, include: ["/shop/api/*"], exclude: [] });
const HEADERS = `/shop/*
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
`;
const BASKET = `<i data-ico="basket" data-size="26"></i>`;
const STYLE = `
body{position:relative;min-height:100vh}body::before{content:"";position:absolute;z-index:-1;top:0;right:0;width:min(640px,100%);height:460px;background:url(/shop/wash-light.svg) 100% 0 no-repeat}@media(prefers-color-scheme:dark){body::before{background-image:url(/shop/wash.svg)}}
.ico{display:inline-flex;--star:var(--red)}.ico svg{display:block;overflow:visible}
.wet{stroke-dasharray:1 2;stroke-dashoffset:1;animation:brush-in .2s ease-out forwards}@keyframes brush-in{to{stroke-dashoffset:0}}
.lit{transform-box:fill-box;transform-origin:center;opacity:0;animation:light-up .2s ease-out forwards}@keyframes light-up{from{opacity:0;scale:0;rotate:-90deg}60%{opacity:1;scale:1.3}to{opacity:1;scale:1;rotate:0deg}}
.spark{position:fixed;z-index:9;width:var(--big);height:var(--big);translate:-50% -50%;color:var(--red);pointer-events:none;animation:spark .6s ease-out both}.spark svg{display:block;width:100%;height:100%}@keyframes spark{0%{opacity:0;scale:0;rotate:-120deg}40%{opacity:1;scale:1.25;rotate:0deg}65%{opacity:1;scale:.9}100%{opacity:0;scale:0;rotate:90deg}}
.bar{display:flex;align-items:center;gap:16px}.bar .face{flex:none;width:56px;height:56px;border-radius:50%;overflow:hidden;background:var(--deep)}.bar .face img{width:100%;height:100%;object-fit:cover;object-position:50% 25%}.bar h1{flex:1;min-width:0;font-size:clamp(26px,5vw,38px)}.bar h1::after{content:"";display:block;width:58px;height:8px;margin-top:4px;background:url(/shop/stroke.svg) 0 0/100% 100% no-repeat}
.cover{width:100%;height:clamp(120px,26vw,200px);border-radius:16px;object-fit:cover}
.done{display:grid;justify-items:center;gap:14px;padding:12px 0 8px;text-align:center}.ring{position:relative;display:grid;place-items:center;width:176px;height:176px;color:var(--ink)}.ring>*{grid-area:1/1}.ring img{width:112px;height:112px;border-radius:50%;object-fit:cover;object-position:50% 25%}
.ring .tick{display:grid;place-items:center;color:var(--red)}.ring img~.tick{position:absolute;right:14px;bottom:14px;width:46px;height:46px;border-radius:50%;background:var(--red);color:var(--words,#fff);box-shadow:0 0 0 5px var(--bg)}
.done h2{font-size:clamp(38px,8vw,54px)}.done h2::after{content:"";display:block;width:170px;height:14px;margin:6px auto 0;background:url(/shop/stroke.svg) 0 0/100% 100% no-repeat}.done>p{font-size:19px}
.bought{display:grid;gap:12px;width:100%;margin:10px 0}.bought:empty{display:none}.bought li{display:flex;align-items:center;gap:14px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--panel);text-align:left}.bought img{width:52px;height:52px;border-radius:10px;object-fit:cover}.bought strong{color:var(--ink)}
.petals{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none}.petals i{position:absolute;top:-24px;width:var(--wide);color:var(--red);opacity:0}.petals i:nth-child(3n){color:var(--soft)}.petals svg{display:block}
@media(prefers-reduced-motion:no-preference){.ring img{animation:face-in .7s .35s ease-out both}.ring .tick{opacity:0}.lands .tick{opacity:1;animation:land .45s ease-out}.done h2::after{animation:sweep .6s 1.1s ease-out both}.petals i{animation:fall 5s ease-in both}}
@keyframes face-in{from{opacity:0;scale:.8}}@keyframes land{from{scale:0}60%{scale:1.18}}@keyframes sweep{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}@keyframes fall{0%{opacity:0;transform:none}12%{opacity:.8}75%{opacity:.7}100%{opacity:0;transform:translate(var(--by),92vh) rotate(var(--turn))}}.bar h1 a{color:inherit;text-decoration:none}
.basket{position:relative;display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink)}.basket b{position:absolute;top:-8px;right:-8px;min-width:22px;padding:0 6px;border-radius:11px;background:var(--red);color:var(--words,#fff);font-size:13px;line-height:22px;text-align:center}[hidden]{display:none!important}
.goods{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:18px}.goods a{display:grid;gap:4px;align-content:start;color:inherit;text-decoration:none}.goods img,.goods video,.goods i{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:14px;background:var(--deep)}.goods strong{margin-top:6px;color:var(--ink)}
.shots{display:grid;grid-auto-flow:column;grid-auto-columns:100%;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory}.shots:has(:nth-child(2)){grid-auto-columns:88%}.shots img,.shots video{scroll-snap-align:start;width:100%;height:100%;max-height:58vh;object-fit:contain;border-radius:16px;background:var(--deep)}
.price{font-size:22px;font-weight:600;color:var(--ink)}form.add{display:flex;flex-wrap:wrap;align-items:end;gap:12px}label{display:grid;gap:4px;font-size:15px;color:var(--soft)}
select{min-height:46px;max-width:100%;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);font:inherit}.btn{color:var(--words,#fff);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--words,transparent) 18%,transparent)}.btn:hover{background:var(--press,#c0173f)}button.btn{border:0;font:inherit;font-weight:600;cursor:pointer;justify-content:center}button:disabled{opacity:.55;cursor:default}
.words{white-space:pre-wrap}.facts{display:grid;gap:14px;border-top:1px solid var(--line);padding-top:20px}.facts h2{font-size:18px}.facts p{white-space:pre-wrap}
.lines{display:grid;gap:18px}.rows{display:grid;gap:14px}.rows li{display:flex;align-items:center;gap:14px;padding-bottom:14px;border-bottom:1px solid var(--line)}.rows img{width:64px;height:64px;border-radius:10px;object-fit:cover}.what{flex:1;min-width:0;display:grid}.what a{color:var(--ink);font-weight:600}
.plain{width:40px;height:40px;border:0;background:none;color:var(--soft);font-size:24px;cursor:pointer}.wrong{color:var(--pink)}.wrong:empty{display:none}dl{display:grid;grid-template-columns:1fr auto;gap:8px;margin:0}dd{margin:0;text-align:right}.total{font-size:20px;font-weight:600;color:var(--ink)}
@media(max-width:700px){body::before{height:320px}}@media(max-width:520px){.rows li{flex-wrap:wrap}.what{flex-basis:60%}}`;

function dressed(colour) {
  if (!colour) return { style: "", art: ART };
  const { fill, words, press, light, dark } = shadesOf(colour), art = ART.map(({ file, bytes }) => ({ file, bytes: file.endsWith(".svg") ? Buffer.from(bytes.toString().replaceAll(RED, fill)) : bytes }));
  return { style: `\n:root{--red:${fill};--words:${words};--press:${press};--pink:${light}}@media(prefers-color-scheme:dark){:root{--pink:${dark}}}`, art };
}

export function drawShop({ address, colour = "", name, details, currency, rates, products, photo = null, cover = null, mediaDir, bind }) {
  const { style, art } = dressed(colour), called = safe(name), from = (product) => { const least = Math.min(...product.options.map((option) => option.amount)); return `${product.options.some((option) => option.amount !== least) ? "From " : ""}${money({ amount: least, currency })}`; };
  const shot = (product) => product.media.find((m) => !isFilm(m.type)), face = photo && faceName("photo", photo), wide = cover && faceName("cover", cover), bar = `<header class="bar">${face ? `<a class="face" href="/" tabindex="-1" aria-hidden="true"><img src="/${face}" alt=""></a>` : ""}<h1><a href="/shop/">${called}</a></h1><a class="basket" href="/shop/basket" aria-label="Basket">${BASKET}<b hidden></b></a></header>`;
  const foot = `<footer>${MADE}</footer>`;
  const draw = (title, page, body, head = "") => shell(title, `${face ? `<link rel="icon" href="/${face}">\n` : ""}${head}`, [bar, body, foot].join("\n"), { style: STYLE + style, page, script: "/shop/shop.js" });
  const about = (title, text, path, picture) => ["title", "description"].map((one, i) => `<meta property="og:${one}" content="${safe([title, text][i].replace(/\s+/g, " ").slice(0, 200))}">`).join("\n") + `\n<meta name="description" content="${safe(text.replace(/\s+/g, " ").slice(0, 200))}">\n<meta property="og:type" content="website">\n<meta property="og:url" content="${address}${path}">\n${picture ? `<meta property="og:image" content="${address}/${nameFor(picture)}">\n<meta name="twitter:card" content="summary_large_image">\n` : ""}`;
  const seen = (m, cls = "") => (isFilm(m.type) ? `<video src="/${nameFor(m)}"${cls ? " muted" : " controls"} playsinline preload="metadata"></video>` : `<img src="/${nameFor(m)}" alt=""${cls && ' loading="lazy"'}>`);
  const deliver = rates.map((rate) => `<p>${safe(rate.name)}: ${rate.amount ? safe(money({ amount: rate.amount, currency })) : "Free"}, ${safe(listed(rate.countries))}</p>`).join("");
  const seller = `<section class="facts"><h2>Delivery</h2>${deliver}<h2>Returns</h2><p>${safe(details.returns)}</p><h2>Seller</h2><p>${safe(details.name)}\n${safe(details.address)}\n${safe(details.contact)}</p></section>`;
  const pages = {
    "shop/index.html": draw(called, "shop", (wide ? `<img class="cover" src="/${wide}" alt="">` : "") + (products.length ? `<div class="goods">${products.map((product) => `<a href="/shop/${product.id}" data-options="${product.options.map((option) => option.id).join(" ")}">${product.media[0] ? seen(product.media[0], "small") : "<i></i>"}<strong>${safe(product.name)}</strong><span class="price">${safe(from(product))}</span></a>`).join("")}</div>${seller}` : `<p class="soft">Nothing for sale yet</p>${seller}`), about(name, `Shop with ${name}`, "/shop/", products.map(shot).find(Boolean))),
    "shop/basket.html": draw(`Basket · ${called}`, "basket", `<h2>Basket</h2><div class="lines"></div>`),
    "shop/paid.html": draw(`Paid · ${called}`, "paid", `<div class="petals" aria-hidden="true">${PETALS}</div><section class="done"><div class="ring" aria-hidden="true">${face ? `<img src="/${face}" alt="">` : ""}<span class="tick"></span></div><h2>Thank you</h2><p>${called} has your order.</p><ul class="bought"></ul><a class="btn" href="/shop/">Shop</a></section>`),
    ...Object.fromEntries(products.map((product) => {
      const { options } = product, choose = options.length > 1 ? `<label>Option<select name="option">${options.map((option) => `<option value="${option.id}">${safe(option.label)}</option>`).join("")}</select></label>` : `<input type="hidden" name="option" value="${options[0].id}">`;
      return [`shop/${product.id}.html`, draw(`${safe(product.name)} · ${called}`, "product", `${product.media.length ? `<div class="shots">${product.media.map((m) => seen(m)).join("")}</div>` : ""}<h2>${safe(product.name)}</h2><p class="price">${safe(money({ amount: options[0].amount, currency }))}</p><form class="add" data-currency="${currency}">${choose}<label>How many<select name="count"><option value="1">1</option></select></label><button class="btn" disabled>Add to basket</button><span role="status"></span></form>${product.text ? `<p class="words">${safe(product.text)}</p>` : ""}<p>Delivery: ${safe(product.delivery)}</p>${seller}`, about(product.name, product.text || `From ${name}`, `/shop/${product.id}`, shot(product)))];
    })),
  };
  const goods = JSON.stringify({ currency, rates: rates.map(({ name: called_, amount, countries }) => ({ name: called_, amount, countries })), countries: Object.fromEntries(rates.flatMap((rate) => rate.countries).map((code) => [code, countryName(code)])), products: products.map((product) => ({ id: product.id, name: product.name, ...(shot(product) && { picture: nameFor(shot(product)) }), options: product.options.map(({ id, label, amount }) => ({ id, label, amount })) })) });
  const written = (file, type, text) => ({ name: file, type, read: () => Buffer.from(text) });
  const files = [
    ...Object.entries(pages).map(([file, text]) => written(file, "text/html; charset=utf-8", text)), written("shop/goods.json", "application/json", goods), written("shop/shop.js", "text/javascript; charset=utf-8", SCRIPT), ...art.map(({ file, bytes }) => ({ name: `shop/${file}`, type: file.endsWith(".js") ? "text/javascript; charset=utf-8" : "image/svg+xml", read: () => bytes })),
    ...[["photo", photo], ["cover", cover]].filter(([, one]) => one).map(([kind, one]) => ({ name: faceName(kind, one), type: one.type, lasting: true, from: one.from, read: () => readFileSync(one.from) })),
    ...products.flatMap((product) => product.media).map((m) => ({ name: nameFor(m), type: m.type, lasting: true, from: join(mediaDir, m.id), read: () => readFileSync(join(mediaDir, m.id)) })),
  ];
  const mark = createHash("sha256").update(JSON.stringify(bind)).digest("base64url"), sum = createHash("sha256").update(HEADERS).update(WORKER).update(SCRIPT).update(goods).update(mark);
  for (const text of [...Object.values(pages), ...art.map(({ bytes }) => bytes)]) sum.update(text);
  return { files, headers: HEADERS, worker: WORKER, routes: ROUTES, bind: { ...bind, mark }, sum: sum.digest("hex") };
}
