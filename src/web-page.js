import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { handleOf } from "../public/handle.js";
import { PAGE_FILE_MAX } from "./cloudflare.js";
import { LIST_FILE, writeList } from "./page-list.js";

export const HOME = "https://mymoonlight.social";
const MOON = readFileSync(join(import.meta.dirname, "..", "public", "icon.svg"), "utf8").replace(/<rect[^>]*>/, "").replace('fill="#ecedef"', 'fill="currentColor"').replace("<svg ", '<svg width="20" height="20" aria-hidden="true" ');
export const MADE = `<a class="made" href="${HOME}">${MOON}Made with Moonlight</a>`;
export const faceName = (kind, { id, type }) => `${kind}-${id}.${ENDS[type]}`;
const ENDS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm" };
const PRIVATE_CODE = /^[0-9a-hjkmnp-tv-z]{4}(-[0-9a-hjkmnp-tv-z]{4}){3}$/;
const HEADERS = `/*
  Content-Security-Policy: default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
`;
export const safe = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const money = ({ amount, currency }) => new Intl.NumberFormat("en-GB", { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" }).format(amount / 100);
const dayOf = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
export const isFilm = (type) => type.startsWith("video/");
export const tooLarge = (post) => !post.price && post.media.some((m) => m.size > PAGE_FILE_MAX);

const STYLE = `:root{color-scheme:light dark;--bg:#f7f7f8;--panel:#fff;--deep:#eceded;--line:#d3d5da;--ink:#16181c;--text:#33363d;--soft:#585c66;--red:#d81f4a;--pink:#b3173c;--serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif}
@media(prefers-color-scheme:dark){:root{--bg:#131417;--panel:#1c1e22;--deep:#0d0e10;--line:#30333a;--ink:#ecedef;--text:#cfd2d8;--soft:#a3a7b0;--pink:#ff7a93}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:17px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
h1,h2,p,ul{margin:0}ul{padding:0;list-style:none}img,video{display:block;max-width:100%}a{color:var(--pink)}:focus-visible{outline:2px solid var(--pink);outline-offset:3px}
h1,h2{color:var(--ink);font-family:var(--serif);line-height:1.12}h1{font-size:clamp(34px,6vw,52px)}h2{font-size:24px}
.wrap{max-width:760px;margin:0 auto;padding:clamp(28px,6vw,64px) 20px 40px;display:grid;gap:24px}
.who{display:flex;align-items:center;gap:22px}.who img{flex:none;width:clamp(84px,18vw,128px);height:clamp(84px,18vw,128px);border-radius:50%;object-fit:cover;object-position:50% 25%;background:var(--deep)}.who div{min-width:0}
.handle{margin-top:6px;font-size:19px;color:var(--soft)}
.about{white-space:pre-wrap;font-size:19px;color:var(--ink)}
.find,article{border:1px solid var(--line);border-radius:16px;background:var(--panel);overflow:hidden}
.find{padding:20px;display:grid;gap:14px;justify-items:start}.find ul{display:flex;flex-wrap:wrap;gap:8px}.find li{padding:5px 14px;border-radius:18px;background:var(--deep);color:var(--ink)}
.btn{display:inline-flex;align-items:center;min-height:46px;padding:0 20px;border-radius:12px;background:var(--red);color:#fff;font-weight:600;text-decoration:none}.btn:hover{background:#c0173f}
article img,article video{width:100%;max-height:80vh;object-fit:contain;background:var(--deep)}
article div{padding:16px 20px 18px;display:grid;gap:8px}article p{white-space:pre-wrap}time,.soft,footer{color:var(--soft);font-size:15px}
.made{display:inline-flex;align-items:center;gap:7px;color:inherit;text-decoration:none}.made:hover{color:var(--ink)}
.paid div{display:flex;flex-wrap:wrap;align-items:center;gap:8px 20px;padding:20px}.paid h2{flex:1 1 200px}.paid span{font-size:19px;font-weight:600;color:var(--ink)}`;

function openPost(post) {
  if (post.price) return { title: post.title, price: { amount: post.price.amount, currency: post.price.currency } };
  return { text: post.text, at: post.at, media: post.media.map(({ id, type }) => ({ id, type })) };
}
export const nameFor = ({ id, type }) => `media/${id}.${ENDS[type]}`;

function drawPost(post, place) {
  if (post.price) return `<article class="paid"><div><h2>${safe(post.title)}</h2><span>${safe(money(post.price))}</span><a class="btn" href="${HOME}">Unlock on Moonlight</a></div></article>`;
  const media = post.media.map((m) => (isFilm(m.type) ? `<video src="${nameFor(m)}" controls playsinline preload="metadata"></video>` : `<img src="${nameFor(m)}" alt="Photo"${place ? ` loading="lazy"` : ""}>`)).join("");
  return `<article>${media}<div>${post.text ? `<p>${safe(post.text)}</p>` : ""}<time datetime="${new Date(post.at).toLocaleDateString("sv-SE")}">${dayOf(post.at)}</time></div></article>`;
}
export const shell = (title, head, body, { style = "", page = "", script = "" } = {}) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
${head}<style>
${STYLE}${style}
</style></head><body${page && ` data-page="${page}"`}><main class="wrap">
${body}
</main>${script && `<script type="module" src="${script}"></script>`}</body></html>
`;

export function drawPage({ data, photoFile, mediaDir, author, door, kindOf, address = "", whole = true, card, shop = null }) {
  const open = whole ? data.posts.filter((post) => post.public === true && !tooLarge(post)) : [], posts = open.map(openPost), shown = whole || data.username.shown;
  const called = shown ? data.name : "", handle = handleOf(card?.names[0]), name = safe(called || handle || "Moonlight"), about = shown ? data.page.text : "", photo = shown && data.photoType ? faceName("photo", { id: data.photoId, type: data.photoType }) : null;
  const topics = !whole ? [] : data.topics.filter((topic) => topic.on === true && !PRIVATE_CODE.test(topic.word)).map((topic) => topic.word);
  const shot = posts.flatMap((post) => post.media ?? []).find((m) => !isFilm(m.type)), picture = shot ? nameFor(shot) : photo, link = address && `${address}/`;
  const words = safe((about || posts.find((post) => post.text)?.text || (whole ? `${data.name}'s posts on Moonlight` : `${handle} on Moonlight`)).replace(/\s+/g, " ").slice(0, 200));
  const head = [
    `<meta name="description" content="${words}">`, photo && `<link rel="icon" href="${photo}">`, link && `<link rel="canonical" href="${link}">`,
    `<meta property="og:type" content="profile">`, `<meta property="og:title" content="${name}">`, `<meta property="og:description" content="${words}">`, link && `<meta property="og:url" content="${link}">`,
    picture && `<meta property="og:image" content="${link}${picture}">`, `<meta name="twitter:card" content="${shot ? "summary_large_image" : "summary"}">`,
  ].filter(Boolean).join("\n") + "\n";
  const body = [
    `<header class="who">${photo ? `<img src="${photo}" alt="${name}">` : ""}<div><h1>${name}</h1>${called && handle ? `<p class="handle">${handle}</p>` : ""}</div></header>`,
    about && `<p class="about">${safe(about)}</p>`,
    `<section class="find"><h2>${whole ? "Follow" : "Find"} me on Moonlight</h2><p class="soft">${handle ? `Search for ${handle}` : "Paste this page's address into Search"}</p>${topics.length ? `<p class="soft">Or search for</p><ul>${topics.map((word) => `<li>${safe(word)}</li>`).join("")}</ul>` : ""}<a class="btn" href="${HOME}">Get Moonlight</a></section>`,
    shop && `<p><a class="btn" href="/shop/">Shop</a></p>`,
    ...posts.map(drawPost),
    `<footer>${MADE}</footer>`,
  ].filter(Boolean).join("\n");
  const html = shell(name, head, body), lost = shell("Not found", "", `<h1>Not found</h1><p><a href="/">${name}</a></p>`);
  const written = (file, text) => ({ name: file, type: "text/html; charset=utf-8", read: () => Buffer.from(text) });
  const kept = (file, type, from) => ({ name: file, type, lasting: true, from, read: () => readFileSync(from) });
  const list = writeList({ data, author, door, kindOf, photo, photoFile, posts: open, name: called, about, card, shop: Boolean(shop), nameFor, mediaFile: (id) => join(mediaDir, id) });
  const files = [written("index.html", html), written("404.html", lost), { ...written(LIST_FILE, list), type: "application/json" }, ...(photo ? [kept(photo, data.photoType, photoFile)] : []), ...posts.flatMap((post) => post.media ?? []).map((m) => kept(nameFor(m), m.type, join(mediaDir, m.id)))];
  const sum = createHash("sha256").update(HEADERS).update(html).update(lost).update(list);
  if (!shop) return { files, headers: HEADERS, sum: sum.digest("base64url") };
  const had = new Set(files.map((file) => file.name));
  return { ...shop, files: [...files, ...shop.files.filter((file) => !had.has(file.name))], headers: HEADERS + shop.headers, sum: sum.update(shop.sum).digest("base64url") };
}

export function saveFolder({ files }, within) {
  const base = within ?? [join(homedir(), "Downloads"), homedir()].find((folder) => existsSync(folder));
  let folder = join(base, "Moonlight page");
  for (let n = 2; existsSync(folder); n++) folder = join(base, `Moonlight page ${n}`);
  mkdirSync(folder);
  try {
    mkdirSync(join(folder, "media"));
    for (const file of files) if (file.from) copyFileSync(file.from, join(folder, file.name)); else writeFileSync(join(folder, file.name), file.read());
  } catch (e) { rmSync(folder, { recursive: true, force: true }); throw e; }
  return folder;
}
