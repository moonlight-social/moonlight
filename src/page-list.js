import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isName } from "../public/handle.js";
import { tidyAddress } from "./get-page.js";
import { tidySite } from "./website.js";
import { holdsOf, nextVersion, openSigned, tidySigned } from "./signed.js";

export const LIST_FILE = "moonlight.json", LIST_MOST = 2_000_000, POSTS_MOST = 50, PHOTO_MOST = 1_000_000;
const SAID_MOST = 8000, TEXT_MOST = 5000, LIST_SAID = 200_000, GONE_MOST = 500, NAMES_MOST = 6;
const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", MEDIA_PATH = new RegExp(`^media/(${ID})\\.(jpg|png|webp|mp4|webm)$`), PHOTO_PATH = /^photo-[\w-]{1,40}\.(jpg|png|webp)$/;
const isVersion = (value) => Number.isSafeInteger(value) && value > 0;
const isHash = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const sumOf = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

export function noteGone(data, post) {
  if (post.out) data.goneOut = [[post.id, data.rev], ...(data.goneOut ?? [])].slice(0, GONE_MOST);
}

export function writeList({ data, author, posts, nameFor, mediaFile, photo, photoFile, kindOf, door, name = data.name, about = data.page.text, card, shop = false }) {
  const passes = posts.slice(0, POSTS_MOST).map((post) => {
    post.out = true;
    const head = { id: post.id, rev: post.rev, at: post.at, name: data.name };
    if (post.price) return { pass: author.sign("page", { ...head, price: post.price, title: post.title, kind: kindOf(post), ...holdsOf(post) }), paths: [] };
    post.sums ??= {};
    const media = post.media.map(({ id, type, size }) => ({ hash: (post.sums[id] ??= sumOf(mediaFile(id))), type, size }));
    return { pass: author.sign("page", { ...head, media, ...(post.edited && { edited: true }) }, post.text), paths: post.media.map(nameFor) };
  });
  const body = {
    name, about, door: data.openFollow ? door : null, photo: photo && { path: photo, hash: sumOf(photoFile), type: data.photoType },
    posts: passes.map(({ pass, paths }) => [pass.sign, paths]), gone: data.goneOut ?? [], ...card, ...(shop && { shop: true }),
  };
  const mark = createHash("sha256").update(JSON.stringify(body)).digest("base64url");
  if (data.listed?.mark !== mark) { data.rev = nextVersion(data.rev); data.listed = { mark, rev: data.rev }; }
  const { said, sign } = author.sign("page list", { rev: data.listed.rev, ...body });
  return JSON.stringify({ said, sign, posts: passes.map(({ pass }) => pass) });
}

export function readList(text, tools) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  const told = openSigned("page list", { said: raw?.said, text: "", sign: raw?.sign }, { saidMax: LIST_SAID, textMax: 0 });
  if (!told || !Array.isArray(told.posts) || told.posts.length > POSTS_MOST || !Array.isArray(raw.posts) || raw.posts.length !== told.posts.length || !Array.isArray(told.gone)) return null;
  const posts = [], used = new Set();
  for (const [n, entry] of told.posts.entries()) {
    const [sign, paths] = Array.isArray(entry) ? entry : [], pass = raw.posts[n];
    if (pass?.sign !== sign || !Array.isArray(paths)) return null;
    const signed = openSigned("page", pass, { saidMax: SAID_MOST, textMax: TEXT_MOST });
    if (!signed || signed.by !== told.by || signed.who !== told.who) return null;
    const post = tidySigned(signed, pass.text, tools), ids = paths.map((path) => MEDIA_PATH.exec(path)?.[1]);
    if (!post || post.gone || ids.length !== post.media.length || ids.some((id) => !id) || [post.id, ...ids].some((id) => used.has(id) || !used.add(id))) return null;
    const { by: _, who: __, name: ___, ...rest } = post;
    posts.push({ ...rest, media: post.media.map((m, at) => ({ id: ids[at], ...m, path: paths[at] })) });
  }
  const photo = told.photo && PHOTO_PATH.test(told.photo.path) && isHash(told.photo.hash) && tools.photoTypes.includes(told.photo.type) ? { path: told.photo.path, hash: told.photo.hash, type: told.photo.type } : null;
  return {
    by: told.by, who: told.who, rev: told.rev, name: tools.flat(told.name, 40), text: tools.flat(told.about, 280), photo, door: isHash(told.door) ? told.door : null, posts,
    names: Array.isArray(told.names) ? told.names.slice(0, NAMES_MOST).filter(isName) : [], site: tidySite(told.site) ?? "", asks: told.asks === true, shop: told.shop === true, home: tidyAddress(told.home),
    gone: told.gone.slice(0, GONE_MOST).filter((one) => Array.isArray(one) && typeof one[0] === "string" && one[0].length === 36 && isVersion(one[1])).map(([id, rev]) => [id, rev]),
  };
}

const onlyPage = ({ hash: _, path: __, ...m }) => m;
export const asPost = ({ media, ...post }) => ({ ...post, public: true, at: Math.min(post.at, Date.now()), media: media.map(onlyPage), likes: {}, liked: null, comments: [] });

export function joinPosts({ posts: told = [], rev = 0, whole = true }, list) {
  if (!list) return told;
  const onPage = new Map(list.posts.map((post) => [post.id, post])), gone = new Map(list.gone), had = new Set(told.map((post) => post.id)), oldest = Math.min(...told.map((post) => post.at));
  const kept = told.filter((post) => post.bought || !((gone.get(post.id) ?? 0) > (post.rev ?? 0))).map((post) => {
    const page = onPage.get(post.id);
    if (!page) return post;
    const { pass: _, ...rest } = post, media = post.media.map((m) => (m.have || !page.media.some((one) => one.id === m.id && one.have) ? m : { ...m, have: true }));
    if (page.rev <= (post.rev ?? 0)) return { ...post, media };
    if (page.locked) return { ...rest, media, title: page.title, price: page.price, rev: page.rev };
    return { ...rest, media, text: page.text, public: true, rev: page.rev, ...(page.edited && { edited: true }) };
  });
  const more = list.posts.filter((post) => !had.has(post.id) && (list.rev > rev || (!whole && post.at < oldest)));
  return [...kept, ...more.map(asPost)].sort((a, b) => b.at - a.at);
}
