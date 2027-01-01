import { createServer } from "node:http";
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pipeline } from "node:stream/promises";
import { appendFileSync, closeSync, createReadStream, createWriteStream, readdirSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statfsSync, statSync, truncateSync, writeFileSync, writeSync, existsSync } from "node:fs";
import { join } from "node:path";
import { endianness } from "node:os";
import { startHeld } from "./held.js";
import { joinHolepunch, pairOfKeys, sealingPub, sealingSecret } from "./holepunch.js";
import qrcode from "qrcode-generator";
import { startTor } from "./tor.js";
import { CURRENCIES, isPayPage, PRICE_MAX, stripeAt, StripeTrouble, tidyPrice } from "./stripe.js";
import { giveTips, takeTips, TIP_NOTE } from "./tips.js";
import { holdSubscriptions, takeSubscriptions } from "./subscriptions.js";
import { startShop, tidyShop } from "./shop.js";
import { fitting } from "./space.js";
import { CloudTrouble, PAGE_FILE_MAX } from "./cloudflare.js";
import { keepOnline } from "./web.js";
import { drawPage, saveFolder, tooLarge } from "./web-page.js";
import { pageDoor } from "./page-door.js";
import { noteGone } from "./page-list.js";
import { leftOf, putAway } from "./leave.js";
import { startReader } from "./reader.js";
import { authorOf, holdsOf, nextVersion, tidyHolds } from "./signed.js";
import { DISK, GB, KEPT, PLACES, startFlock, UPLOAD } from "./flock.js";
import { startNames } from "./username.js";
import { startAi } from "./ai.js";
import { onlyHere } from "./ai-ask.js";
import { isMeantAsHandle } from "../public/handle.js";
import { dayOf, onTopic, startStamps, toPerson } from "./stamp.js";
import { sharedFile, startShares } from "./share.js";
import { startReferrals } from "./referrals.js";
import { b64, derive, keysFrom, newKeys, sameWords, seal, shared, unb64, unseal, wordsKey } from "./seal.js";
import { behindVpn } from "./vpn.js";

const EVERY = 5_000;
const GONE = 90_000, ON_ONE_CODE = 10, ABOUT = 280, TOPICS_MAX = 10, TOPIC_TEXT = 80, OUTLINE_MAX = 900, NOTE = 1000;
const MAPS = ["asked", "asking", "accepted", "met", "declined", "follows"];
const QUIET = 30_000;
const RING = 45_000;
const CLOSED = 5_000;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PHOTO_MAX = 1_000_000;
const MEDIA_TYPES = [...PHOTO_TYPES, "video/mp4", "video/webm"];
const ALONE_MOST = 50_000_000, MEDIA_EACH = 4, CHUNK = 400_000, POSTS_SENT = 50, POST_TEXT = 5000, KEPT_MAX = 500_000_000, HEAD_MAX = 1_000_000;
const FILE = "application/octet-stream", FILE_NAME = 120, SPARE = 500_000_000, LINK_LASTS = 60_000, FILM_LASTS = 3_600_000, SEEN = ".seen", ASK_WITHIN = 300_000, AI_ASK = 200_000, IDLE = 120_000, BLOCK = 65_536, BLOCKS = 64;
const KEEP = {
  top: ["ftyp", "styp", "moov", "moof", "mdat", "sidx", "mfra"], moov: ["mvhd", "trak", "mvex"], trak: ["tkhd", "edts", "mdia"], mdia: ["mdhd", "hdlr", "minf"], minf: ["vmhd", "smhd", "hdlr", "dinf", "stbl"],
  stbl: ["stsd", "stts", "ctts", "cslg", "stsc", "stsz", "stco", "co64", "stss", "sdtp", "sbgp", "sgpd", "saiz", "saio", "subs"], moof: ["mfhd", "traf"], traf: ["tfhd", "tfdt", "trun", "sbgp", "sgpd", "saiz", "saio", "senc", "subs"],
  mvex: ["mehd", "trex"], mfra: ["tfra", "mfro"], edts: ["elst"], dinf: ["dref"],
};
const ONCE = {
  top: ["ftyp", "moov", "mfra"], moov: ["mvhd", "mvex"], trak: ["tkhd", "edts", "mdia"], mdia: ["mdhd", "hdlr", "minf"], minf: ["vmhd", "smhd", "hdlr", "dinf", "stbl"],
  stbl: ["stsd", "stts", "ctts", "stsc", "stsz", "stco", "co64", "stss"], moof: ["mfhd"], traf: ["tfhd", "tfdt"], mvex: ["mehd"], mfra: ["mfro"], edts: ["elst"], dinf: ["dref"],
};
const TIMED = ["mvhd", "tkhd", "mdhd"], SHOWN = ["vide", "soun"], CODEC = ["avcC", "hvcC", "av1C", "vpcC", "esds", "dOps", "dfLa", "dac3", "dec3", "wave", "chan", "colr", "pasp", "clap", "btrt", "fiel"];
function onDisk(file, length) {
  const held = new Map();
  const block = (n) => {
    let found = held.get(n);
    if (found) held.delete(n);
    else {
      found = Buffer.alloc(Math.min(BLOCK, length - n * BLOCK));
      readSync(file, found, 0, found.length, n * BLOCK);
      if (held.size >= BLOCKS) held.delete(held.keys().next().value);
    }
    held.set(n, found);
    return found;
  };
  const take = (at, count) => {
    if (!(at >= 0 && at + count <= length)) throw new RangeError("Outside the file");
    const n = Math.floor(at / BLOCK), from = at - n * BLOCK;
    if (from + count <= BLOCK) return block(n).subarray(from, from + count);
    const got = Buffer.alloc(count);
    for (let done = 0; done < count;) { const here = Math.floor((at + done) / BLOCK), start = at + done - here * BLOCK; done += block(here).copy(got, done, start); }
    return got;
  };
  const put = (at, bytes) => {
    if (!(at >= 0 && at + bytes.length <= length)) throw new RangeError("Outside the file");
    writeSync(file, bytes, 0, bytes.length, at);
    for (let n = Math.floor(at / BLOCK); n * BLOCK < at + bytes.length; n++) { const from = Math.max(at, n * BLOCK); held.get(n)?.set(bytes.subarray(from - at, Math.min(at + bytes.length, (n + 1) * BLOCK) - at), from - n * BLOCK); }
  };
  return {
    length, readUInt8: (at) => take(at, 1)[0], readUInt16BE: (at) => take(at, 2).readUInt16BE(), readUInt32BE: (at) => take(at, 4).readUInt32BE(), readInt32BE: (at) => take(at, 4).readInt32BE(), readBigUInt64BE: (at) => take(at, 8).readBigUInt64BE(),
    toString: (coding, from, to) => take(from, to - from).toString(coding), write: (text, at, coding) => put(at, Buffer.from(text, coding)),
    fill(value, from, to) { const some = Buffer.alloc(Math.min(1_000_000, Math.max(0, to - from)), value); for (let at = from; at < to; at += some.length) put(at, some.subarray(0, to - at)); },
  };
}
function boxes(bytes, from, to) {
  const list = [];
  for (let at = from; at < to;) {
    if (at + 8 > to) return null;
    let size = bytes.readUInt32BE(at), head = 8;
    if (size === 1) {
      if (at + 16 > to || bytes.readBigUInt64BE(at + 8) > BigInt(to - at)) return null;
      size = Number(bytes.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head || at + size > to) return null;
    list.push({ type: bytes.toString("latin1", at + 4, at + 8), at, body: at + head, end: at + size });
    at += size;
  }
  return list;
}
const boxIn = (list, type) => list?.find((box) => box.type === type);
const inside = (bytes, box) => (box ? boxes(bytes, box.body, box.end) : null);
const blank = (bytes, box) => { bytes.write("free", box.at + 4, "latin1"); bytes.fill(0, box.body, box.end); };
function tidy(bytes, list, level) {
  if (!list) return false;
  for (const box of list) {
    if (!KEEP[level].includes(box.type)) blank(bytes, box);
    else if (TIMED.includes(box.type) && box.end - box.body >= 20) bytes.fill(0, box.body + 4, box.body + (bytes.readUInt8(box.body) === 1 ? 20 : 12));
    else if (box.type === "hdlr" && box.end - box.body > 24) bytes.fill(0, box.body + 24, box.end);
  }
  return ONCE[level].every((type) => list.filter((box) => box.type === type).length < 2);
}
function codecs(bytes, stsd, kind) {
  if (!stsd || stsd.end - stsd.body < 8) return false;
  const list = boxes(bytes, stsd.body + 8, stsd.end);
  if (!list?.length || list.length !== bytes.readUInt32BE(stsd.body + 4)) return false;
  for (const entry of list) {
    if (entry.end - entry.body < 28) return false;
    const head = kind === "vide" ? 78 : [28, bytes.readUInt8(stsd.body) ? 28 : 44][bytes.readUInt16BE(entry.body + 8)], kids = head && entry.body + head <= entry.end && boxes(bytes, entry.body + head, entry.end);
    if (!kids) return false;
    bytes.fill(0, entry.body + 12, entry.body + 16);
    if (kind === "vide") bytes.fill(0, entry.body + 42, entry.body + 74);
    for (const kid of kids) if (!CODEC.includes(kid.type)) blank(bytes, kid);
  }
  return true;
}
function spans(bytes, table) {
  const stsz = boxIn(table, "stsz"), stsc = boxIn(table, "stsc"), offs = boxIn(table, "stco") ?? boxIn(table, "co64"), found = [];
  if (!stsz && !stsc && !offs) return found;
  if (!stsz || !stsc || !offs || stsz.end - stsz.body < 12 || stsc.end - stsc.body < 8 || offs.end - offs.body < 8) return null;
  const u32 = (at) => bytes.readUInt32BE(at), wide = offs.type === "co64", each = u32(stsz.body + 4), count = u32(stsz.body + 8), runs = u32(stsc.body + 4), chunks = u32(offs.body + 4);
  if ((!each && stsz.body + 12 + count * 4 > stsz.end) || stsc.body + 8 + runs * 12 > stsc.end || offs.body + 8 + chunks * (wide ? 8 : 4) > offs.end) return null;
  for (let chunk = 1, run = 0, sample = 0; chunk <= chunks; chunk++) {
    while (run + 1 < runs && u32(stsc.body + 8 + (run + 1) * 12) <= chunk) run++;
    const held = Math.min(runs ? u32(stsc.body + 12 + run * 12) : 0, count - sample), at = wide ? Number(bytes.readBigUInt64BE(offs.body + 8 + (chunk - 1) * 8)) : u32(offs.body + 8 + (chunk - 1) * 4);
    let size = each * held;
    if (!each) for (let i = 0; i < held; i++) size += u32(stsz.body + 12 + (sample + i) * 4);
    sample += held;
    found.push([at, at + size]);
  }
  return found;
}
function pieces(bytes, top, sizes) {
  const u32 = (at) => bytes.readUInt32BE(at), found = [];
  for (const moof of top.filter((box) => box.type === "moof")) {
    const kids = inside(bytes, moof);
    if (!tidy(bytes, kids, "moof")) return null;
    let next = moof.at;
    for (const traf of kids.filter((box) => box.type === "traf")) {
      const parts = inside(bytes, traf), tfhd = boxIn(parts, "tfhd");
      if (!tfhd || tfhd.end - tfhd.body < 8 || !tidy(bytes, parts, "traf")) return null;
      const flags = u32(tfhd.body) & 0xffffff, needs = 8 + (flags & 1 ? 8 : 0) + (flags & 2 ? 4 : 0) + (flags & 8 ? 4 : 0) + (flags & 16 ? 4 : 0);
      if (tfhd.body + needs > tfhd.end) return null;
      const base = flags & 1 ? Number(bytes.readBigUInt64BE(tfhd.body + 8)) : flags & 0x20000 ? moof.at : next, each = flags & 16 ? u32(tfhd.body + needs - 4) : sizes.get(u32(tfhd.body + 4)) ?? 0;
      let spot = base;
      for (const trun of parts.filter((box) => box.type === "trun")) {
        if (trun.end - trun.body < 8) return null;
        const has = u32(trun.body) & 0xffffff, count = u32(trun.body + 4), start = trun.body + 8 + (has & 1 ? 4 : 0) + (has & 4 ? 4 : 0), step = (has & 0x100 ? 4 : 0) + (has & 0x200 ? 4 : 0) + (has & 0x400 ? 4 : 0) + (has & 0x800 ? 4 : 0);
        if (start + count * step > trun.end) return null;
        if (has & 1) spot = base + bytes.readInt32BE(trun.body + 8);
        let size = has & 0x200 ? 0 : each * count;
        if (has & 0x200) for (let i = 0; i < count; i++) size += u32(start + i * step + (has & 0x100 ? 4 : 0));
        found.push([spot, spot + size]);
        spot += size;
      }
      next = spot;
    }
  }
  return found;
}
function untag(bytes) {
  const top = boxes(bytes, 0, bytes.length), moov = boxIn(top, "moov"), parts = inside(bytes, moov);
  if (!parts || top[0].type !== "ftyp") return false;
  const split = top.some((box) => box.type === "moof"), used = [], sizes = new Map();
  for (const trak of parts.filter((box) => box.type === "trak")) {
    const kids = inside(bytes, trak), media = inside(bytes, boxIn(kids, "mdia")), hdlr = boxIn(media, "hdlr"), deep = inside(bytes, boxIn(media, "minf")), table = inside(bytes, boxIn(deep, "stbl"));
    if (!hdlr || hdlr.end - hdlr.body < 12) return false;
    const kind = bytes.toString("latin1", hdlr.body + 8, hdlr.body + 12);
    if (!SHOWN.includes(kind)) {
      if (split) return false;
      blank(bytes, trak);
      continue;
    }
    const found = table && spans(bytes, table), dinf = boxIn(deep, "dinf"), data = inside(bytes, dinf), dref = boxIn(data, "dref"), edts = boxIn(kids, "edts");
    if (!found || (dinf && !tidy(bytes, data, "dinf")) || (edts && !tidy(bytes, inside(bytes, edts), "edts")) || !codecs(bytes, boxIn(table, "stsd"), kind)) return false;
    for (const span of found) used.push(span);
    for (const entry of (dref && dref.end - dref.body >= 8 && boxes(bytes, dref.body + 8, dref.end)) || []) bytes.fill(0, Math.min(entry.body + 4, entry.end), entry.end);
    if (!tidy(bytes, kids, "trak") || !tidy(bytes, media, "mdia") || !tidy(bytes, deep, "minf") || !tidy(bytes, table, "stbl")) return false;
  }
  const mvex = boxIn(parts, "mvex"), extra = inside(bytes, mvex), mfra = boxIn(top, "mfra");
  if ((mvex && !tidy(bytes, extra, "mvex")) || (mfra && !tidy(bytes, inside(bytes, mfra), "mfra"))) return false;
  for (const trex of extra?.filter((box) => box.type === "trex" && box.end - box.body >= 24) ?? []) sizes.set(bytes.readUInt32BE(trex.body + 4), bytes.readUInt32BE(trex.body + 16));
  const more = split ? pieces(bytes, top, sizes) : [];
  if (!more) return false;
  for (const span of more) used.push(span);
  const film = top.filter((box) => box.type === "mdat"), real = used.filter(([from, to]) => to > from).sort((a, b) => a[0] - b[0]);
  if (!real.length || !real.every(([from, to]) => film.some((box) => from >= box.body && to <= box.end))) return false;
  if (!tidy(bytes, top, "top") || !tidy(bytes, parts, "moov")) return false;
  for (const box of film) {
    let at = box.body;
    for (const [from, to] of real) {
      if (to <= at) continue;
      if (from >= box.end) break;
      if (from > at) bytes.fill(0, at, from);
      at = to;
    }
    if (at < box.end) bytes.fill(0, at, box.end);
  }
  return true;
}
const isId = (value) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const tidyMedia = (m) => (m && isId(m.id) && MEDIA_TYPES.includes(m.type) && Number.isSafeInteger(m.size) && m.size > 0 ? { id: m.id, type: m.type, size: m.size } : null);
const tidyName = (value) => {
  const name = flat(value, 1000).toWellFormed().replace(/[\\/:*?"<>|]/g, "_").replace(/^[.\s]+/, ""), end = /\.[^.]{1,15}$/.exec(name)?.[0] ?? "";
  return (name.length > FILE_NAME ? name.slice(0, FILE_NAME - end.length).toWellFormed() + end : name) || "File";
};
const isLarge = (m) => m.size > ALONE_MOST;
const comesAlone = (m) => MEDIA_TYPES.includes(m.type) && !isLarge(m);
const tidyFile = (m) => (m && isId(m.id) && [...MEDIA_TYPES, FILE].includes(m.type) && Number.isSafeInteger(m.size) && m.size > 0 && !comesAlone(m) ? { id: m.id, type: m.type, size: m.size, name: tidyName(m.name) } : null);
const FADES = [5 * 60_000, 24 * 3_600_000, 7 * 24 * 3_600_000], RECEIPTS = 100, SWEEP = 5000;
const STORY_LASTS = 24 * 3_600_000, STORIES_MAX = 20, STORY_TEXT = 500, STORIES_BYTES = 200_000_000;
const ASKS_A_DAY = 20, PLAIN_ASKS_A_DAY = 5, PLAIN_FOLLOWS_A_DAY = 20, LISTED_MAX = 100, LOOKED_AT = 100, KNOWN_FIRST = 60;
const GROUP_SIZE = 20, GROUP_KEPT = 500, GROUPS_EACH = 50;
const UNREAD_MAX = 500, ASKING_MAX = 100, ASKING_AWAY = 7 * 86_400_000, AWAY_KEPT = 60_000, STALLED = 60_000, TRY_AGAIN = 15_000, REPLIES_HELD = 8_000_000, PICTURES_HELD = 2_000_000, HELD_MAX = 16_000_000, LARGE_REPLIES = ["said", "group-photo", "posts", "shares", "shared", "media", "photo", "cover"];
const REACTIONS = ["❤️", "👍", "😂", "😮", "😢", "🔥"], COMMENT_TEXT = 500, COMMENTS_MAX = 100, COMMENTS_EACH = 10, POSTS_BYTES = 700_000;
const GONE_FROM_STRIPE = [400, 404], SALE_LOOK = 5_000, SALE_FRESH = 15 * 60_000, SALE_SLOW = 10 * 60_000, SALE_OPEN = 24 * 3_600_000, SALE_ENDS = 25 * 3_600_000, SALES_QUICK = 5, KEY_REFUSED = [401, 403], TITLE = 80, PREVIEW_MAX = 4000, PREVIEW_SIDE = 40, BOUGHT_FIRST = 10, KINDS = ["photo", "video", "text"];
const flat = (value, max) => clip(typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ") : "", max);
const tally = (likes = {}, viewer) => ({ likes: Object.values(likes).reduce((sum, emoji) => ({ ...sum, [emoji]: (sum[emoji] ?? 0) + 1 }), {}), liked: likes[viewer] ?? null });
const tidyLikes = (from) => ({ likes: Object.fromEntries(REACTIONS.filter((emoji) => Number.isInteger(from?.likes?.[emoji]) && from.likes[emoji] > 0).map((emoji) => [emoji, Math.min(from.likes[emoji], 9999)])), liked: REACTIONS.includes(from?.liked) ? from.liked : null });
const tidyPreview = (value) => {
  if (typeof value !== "string" || value.length > PREVIEW_MAX) return null;
  const bytes = Buffer.from(value, "base64");
  return bytes.toString("base64") === value && jpegSize(bytes)?.every((side) => side > 0 && side <= PREVIEW_SIDE) ? value : null;
};
const kindOf = (post) => (!post.media.length ? "text" : post.media[0].type.startsWith("video/") ? "video" : "photo");
const tidyRev = ({ rev }) => (Number.isSafeInteger(rev) && rev > 0 ? { rev } : {});
const tidyPost = (post) => {
  if (!post || !isId(post.id) || !Number.isFinite(post.at) || !Array.isArray(post.media ?? [])) return null;
  const price = tidyPrice(post.price), title = flat(post.title, TITLE);
  if (post.locked === true) return price && title && KINDS.includes(post.kind) ? { id: post.id, ...tidyRev(post), at: Math.min(post.at, Date.now()), locked: true, price, title, kind: post.kind, ...tidyHolds(post, MEDIA_EACH), preview: tidyPreview(post.preview), ...(post.public === true && { public: true }), text: "", media: [], likes: {}, liked: null, comments: [] } : null;
  const media = (post.media ?? []).slice(0, MEDIA_EACH).filter((m) => m && isId(m.id) && MEDIA_TYPES.includes(m.type) && Number.isSafeInteger(m.size) && m.size > 0).map(({ id, type, size }) => ({ id, type, size }));
  const text = clip(post.text, POST_TEXT), comments = (Array.isArray(post.comments) ? post.comments : []).slice(0, COMMENTS_MAX).filter((c) => c && isId(c.id) && Number.isFinite(c.at) && flat(c.text, COMMENT_TEXT))
    .map((c) => ({ id: c.id, name: flat(c.name, 40), text: flat(c.text, COMMENT_TEXT), at: Math.min(c.at, Date.now()), mine: c.mine === true, ...(c.supporter === true && { supporter: true }), ...tidyLikes(c) }));
  return text || media.length ? { id: post.id, ...tidyRev(post), at: Math.min(post.at, Date.now()), text, media, ...(post.edited === true && { edited: true }), ...(post.public === true && { public: true }), ...(price && title && { price, title }), ...(post.subscribers === true && { subscribers: true }), ...tidyLikes(post), comments } : null;
};
const tidyStory = (story) => {
  if (!story || !isId(story.id) || !Number.isFinite(story.at)) return null;
  const media = tidyMedia(Array.isArray(story.media) ? story.media[0] : null), text = clip(story.text, STORY_TEXT);
  return text || media ? { id: story.id, at: Math.min(story.at, Date.now()), text, media: media ? [media] : [] } : null;
};
const isMessageId = (value) => typeof value === "string" && value.length > 0 && value.length <= 64;
const isKept = (m) => !m.gone;
const isLinked = (person) => Boolean(person && !person.follower && !person.following);
const TALK = ["message", "file", "passing", "fade", "groups", "group-say", "group-post", "group-revise", "group-fix", "group-photo", "referral"];
const mixed = (list) => list.map((one) => [Math.random(), one]).sort(([a], [b]) => a - b).map(([, one]) => one);
const CODE_LASTS = 5 * 60_000, CODE_TRIES = 5;
const PASSPHRASE_MIN = 12, WRONG_MAX = 10, WRONG_FOR = 60 * 60_000;
const SIGNED_IN = 10;
const slowHash = promisify(scrypt);
const CODE_COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const securityCode = async (one, other) => (BigInt(`0x${(await slowHash([one, other].sort().join(":"), "moonlight security code", 16, CODE_COST)).toString("hex")}`) % 10n ** 24n).toString().padStart(24, "0").match(/.{4}/g).join(" ");
const hashOf = (key) => createHash("sha256").update(key).digest("base64url");
const PAGE = new URL("../public/", import.meta.url);
const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const isKey = (value) => typeof value === "string" && value.length === 43 && b64(unb64(value)) === value;
const socketEnd = (address, port) => {
  const parts = address.replace("::ffff:", "").split(".").map((n) => Number(n).toString(16).padStart(2, "0"));
  return `${(endianness() === "LE" ? parts.reverse() : parts).join("")}:${port.toString(16).padStart(4, "0")}`.toUpperCase();
};
export const socketOwner = (table, from, to) => table.split("\n").map((line) => line.trim().split(/\s+/)).find((row) => row[1] === from && row[2] === to)?.[7];
function sameUser(socket) {
  if (process.platform !== "linux") return true;
  try {
    return socketOwner(readFileSync("/proc/net/tcp", "utf8"), socketEnd(socket.remoteAddress, socket.remotePort), socketEnd(socket.localAddress, socket.localPort)) === String(process.getuid());
  } catch { return false; }
}

function qrOf(text) {
  const qr = qrcode(0, "M"), edge = 4;
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(); let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x + edge} ${y + edge}h1v1h-1z`;
  return { size: n + 2 * edge, path };
}
const jpegSize = (b) => {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    const mark = b[i + 1];
    if (mark < 0xc0 || (mark >= 0xd0 && mark <= 0xda) || mark === 0xff || b.readUInt16BE(i + 2) < 2) return null;
    if (mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  return null;
};
export class Refusal extends Error { constructor(status, message, more) { super(message); this.status = status; this.more = more; } }

export const patienceOf = ({ askWithin = ASK_WITHIN }) => ({ requestTimeout: 0, headersTimeout: Math.min(60_000, askWithin), connectionsCheckingInterval: Math.min(30_000, askWithin) });

export async function startSite({ folder, home = folder, among = null, port, updates, restart, root = "", gone = () => {}, stripe: stripeBase, cloudflare, pagesIn, pagesFrom, websites, limits = {} }) {
  const stripe = stripeAt(stripeBase);
  const { spare = SPARE, keptMax = KEPT_MAX, askWithin = ASK_WITHIN, idle = IDLE, storyLasts = STORY_LASTS, pace = 1, asksADay = ASKS_A_DAY, plainAsks = PLAIN_ASKS_A_DAY, plainFollows = PLAIN_FOLLOWS_A_DAY, lookedAt = LOOKED_AT, listedMax = LISTED_MAX, knownFirst = KNOWN_FIRST } = limits;
  const patience = patienceOf({ askWithin });
  let updater = null;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, "data.json"), photoFile = join(folder, "photo"), coverFile = join(folder, "cover");
  const data = existsSync(file) ? JSON.parse(readFileSync(file)) : {
    ownerKey: randomBytes(24).toString("base64url"), me: await newKeys(), broadcast: false, topics: [],
    asked: {}, asking: {}, accepted: {}, met: {}, people: {}, photoType: null,
  };
  data.blocked ??= {};
  data.phones ??= [];
  data.phonesOn ??= false;
  data.passphrase ??= null;
  data.name ??= "";
  data.page ??= { title: "", text: "" };
  data.hidden ??= false;
  data.declined ??= {};
  data.posts ??= [];
  data.openFollow ??= false;
  data.pay ??= null;
  data.web ??= null;
  data.username = { on: false, shown: true, site: "", held: [], ...data.username };
  data.owed ??= [];
  data.stories ??= [];
  data.follows ??= {};
  data.parted ??= {};
  data.pressed ??= {};
  data.followersRead ??= Date.now();
  data.stamps ??= {};
  data.wishes ??= { day: 0, asks: 0 };
  data.groups ??= {};
  data.joined ??= {};
  data.left ??= {};
  data.me ??= await newKeys();
  for (const post of data.posts) post.rev ??= Math.max(1, Math.floor(post.at));
  const author = await authorOf(data.me), newest = (post) => { const rev = nextVersion(Math.max(data.rev ?? 0, post?.rev ?? 0)); if (!post?.subscribers) data.rev = rev; return rev; };
  data.topics ??= [];
  data.via ??= {};
  for (const map of MAPS) data[map] ??= {};
  if (data.looking) {
    const { words, text, keys, seed } = data.looking, list = words.split(",").slice(0, TOPICS_MAX);
    if (text) data.page.text = text;
    data.topics = list.map((word) => (list.length === 1 ? { word, on: false, keys, seed } : { word, on: false }));
    for (const map of MAPS) for (const pub of Object.keys(data[map])) if (list.length === 1) data.via[pub] = keys.pub; else delete data[map][pub];
  }
  delete data.looking;
  if (!data.pausedForNames) for (const topic of data.topics) topic.on = false;
  data.pausedForNames = true;
  for (const pub of Object.keys(data.followers ?? {})) delete data.accepted[pub];
  delete data.followers;
  for (const request of Object.values(data.asking)) request.away ??= 0;
  for (const pub of Object.keys(data.via)) if (!MAPS.some((map) => data[map][pub])) delete data.via[pub];
  for (const [at, g] of Object.entries(data.joined)) if (!g.id) { delete data.joined[at]; data.joined[`${g.host}:${at}`] = { ...g, id: at }; }
  for (const [at, gone] of Object.entries(data.left)) if (typeof gone === "string") { delete data.left[at]; data.left[`${gone}:${at}`] = { host: gone, id: at }; }
  for (const person of [...Object.values(data.people ?? {}), ...Object.values(data.blocked)]) if (person.name) person.name = flat(person.name, 40);
  if (data.photoType) data.photoId ??= randomBytes(6).toString("base64url");
  if (data.coverType) data.coverId ??= randomBytes(6).toString("base64url");
  const mediaDir = join(folder, "media"), keptDir = join(folder, "kept"), saidDir = join(folder, "said"), faceDir = join(folder, "faces"), groupDir = join(folder, "groups");
  for (const dir of [mediaDir, keptDir, saidDir, faceDir, groupDir]) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const keptOf = (key) => join(keptDir, hashOf(key)), saidOf = (key) => join(saidDir, hashOf(key)), faceOf = (key) => join(faceDir, hashOf(key)), groupFile = (id) => join(groupDir, hashOf(id));
  const partOf = (item, from, path = join(mediaDir, item.id)) => { const file = openSync(path, "r"), part = Buffer.alloc(Math.min(CHUNK, item.size - from)); try { readSync(file, part, 0, part.length, from); } finally { closeSync(file); } return part; };
  const uploaded = new Map(), links = new Map(), films = new Map(), shares = new Map();
  const hasRoom = (size) => { const { bavail, bsize } = statfsSync(folder); return bavail * bsize > size + spare; };
  async function takeFile(request) {
    const type = request.headers["content-type"], length = Number(request.headers["content-length"] ?? 0), id = randomUUID(), path = join(mediaDir, id);
    if (type !== FILE && !MEDIA_TYPES.includes(type)) throw new Refusal(400, "Choose a JPEG, PNG or WebP photo, or an MP4 video");
    if (!hasRoom(length)) throw new Refusal(507, "Not enough space");
    let size = 0;
    try {
      await pipeline(request, async function* (parts) { for await (const part of parts) { size += part.length; yield part; } }, createWriteStream(path, { mode: 0o600 }));
      if (!size) throw new Refusal(400, "That file is empty");
      if (!playable(path, type, size)) throw new Refusal(400, "Moonlight can't read that video. Save it again as an MP4, then try again.");
    } catch (e) { rmSync(path, { force: true }); throw e.code === "ENOSPC" ? new Refusal(507, "Not enough space") : e; }
    uploaded.set(id, { id, type, size });
    return { id };
  }
  function playable(path, type, size) {
    if (!type.startsWith("video/")) return true;
    const film = openSync(path, "r+");
    try { const bytes = onDisk(film, size); return type === "video/mp4" ? untag(bytes) : size >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3; }
    catch (e) { if (e instanceof RangeError) return false; throw e; }
    finally { closeSync(film); }
  }
  function adopt({ path, type, size }) {
    const id = randomUUID(), to = join(mediaDir, id);
    renameSync(path, to);
    if (!playable(to, type, size)) { rmSync(to, { force: true }); throw new Refusal(400, "Moonlight can't read that video. Save it again as an MP4, then try again."); }
    uploaded.set(id, { id, type, size });
    return id;
  }
  function fileAt({ key, id, said, shared: hash }) {
    const gone = () => { throw new Refusal(404, "No such file"); };
    if (hash) { const item = share.file(hash) ?? gone(); return { type: item.type, from: item.path }; }
    if (!isId(id)) gone();
    if (said === true) { const m = data.people[key]?.messages.find((x) => x.media?.id === id && !x.once && (x.mine || x.media.have)) ?? gone(); return { type: m.media.type, from: join(m.mine ? mediaDir : saidOf(key), m.media.id) }; }
    const whose = key ? data.people[key] : data, item = [...(whose?.posts ?? []), ...(whose?.stories ?? []), ...(key ? whose?.shop?.products ?? [] : [{ media: shop.media() }])].flatMap((post) => post.media).find((m) => m.id === id && (!key || m.have));
    return item ? { type: item.type, from: join(key ? keptOf(key) : mediaDir, item.id) } : (key && reader.file(key, id)) || gone();
  }
  function filmLink({ type, from }, phone, once = false) {
    if (!from) throw new Refusal(404, "No such file");
    const id = [...films].find(([, film]) => film.path === from && film.phone === phone)?.[0] ?? randomBytes(24).toString("base64url");
    endFilm(id);
    films.set(id, { path: from, type, phone, once });
    keepFilm(id);
    return `/play/${id}`;
  }
  function keepFilm(id) {
    const film = films.get(id);
    clearTimeout(film.timer);
    film.timer = setTimeout(endFilm, FILM_LASTS, id).unref();
  }
  function endFilm(id) {
    const film = films.get(id);
    if (!film) return;
    clearTimeout(film.timer);
    films.delete(id);
    if (film.once) rmSync(film.path, { force: true });
  }
  function filmFor(id) {
    const film = films.get(id);
    if (!film) return null;
    if (film.phone && !data.phones.some((phone) => phone.id === film.phone)) { endFilm(id); return null; }
    keepFilm(id);
    return film;
  }
  for (const name of readdirSync(saidDir, { recursive: true })) if (name.endsWith(SEEN)) rmSync(join(saidDir, name), { force: true });
  function saveLink(path, media) {
    const id = randomBytes(24).toString("base64url");
    links.set(id, { path, media });
    setTimeout(() => links.delete(id), LINK_LASTS).unref();
    return `/file/${id}`;
  }
  for (const g of Object.values(data.groups ?? {})) for (const m of g.messages) m.to ??= g.members.filter((k) => k !== m.by);
  let away = false;
  const save = () => { if (away) return; writeFileSync(file + ".new", JSON.stringify(data, (k, v) => (k === "found" ? undefined : v)), { mode: 0o600 }); renameSync(file + ".new", file); };
  save();

  const pages = new Set();
  const seen = {}, stamps = startStamps(limits.cost), stamping = new Set();
  let tor = null, link = null, door = null;
  let wrong = [];
  let pairing = null, opening = null;
  let online = null, state = "offline", trouble = null, turn = Promise.resolve(), closing, stopped = false;

  let vpn = null, shop = null, flock = null, mailbox = null, share = null, names = null, referrals = null, ai = null;
  const lookings = () => [...data.topics, ...names.lookings(), ...referrals.lookings()];
  const nameIn = (who) => (who === "me" ? data.name : data.people[who]?.name ?? flock?.book.get(who)?.name ?? "");
  const mayRead = (key) => data.people[key]?.mayPhoto ?? Boolean(flock.book.has(key) && !flock.book.get(key).withheld);
  const byVisits = (person) => Boolean(person?.following && person.visits);
  const fresh = (messages, readAt = 0) => messages.filter((m) => !m.mine && m.by !== "me" && m.at > readAt).length;
  const said = (m, mine) => ({ id: m.id, mine, text: m.text, at: m.at, ...(m.gone && { gone: true }), ...(m.edited && { edited: true }), ...(m.re && { re: m.re }), ...(m.fade && { fade: m.fade }), ...(m.once && { once: true, kind: m.kind, opened: m.opened === true }), ...(m.story && { story: true }), ...(m.tip && { tip: m.tip }) });
  const groupsOf = () => [
    ...Object.entries(data.groups).map(([id, g]) => ({ id, name: g.name, mine: true, faceId: g.photoId, members: g.members, names: g.members.map(nameIn), online: true, unread: fresh(g.messages.filter(isKept), g.readAt), messages: g.messages.map((m) => ({ ...said(m, m.by === "me"), name: nameIn(m.by) })) })),
    ...Object.entries(data.joined).map(([id, g]) => ({ id, name: g.name, mine: false, ...(!isLinked(data.people[g.host]) && { closed: true }), faceId: g.faceId, names: [nameIn(g.host), ...g.names], online: isHere(g.host), unread: fresh(g.messages.filter(isKept), g.readAt), messages: g.messages.map((m) => ({ ...said(m, m.mine === true), name: m.host ? nameIn(g.host) : m.name, waiting: m.waiting || Boolean(m.changed), old: m.refused })) })),
  ];
  const unreadNow = () => [
    ...Object.entries(data.people).map(([key, p]) => ({ key, name: p.name ?? "", from: p.messages, readAt: p.readAt })),
    ...[data.groups, data.joined].flatMap((all) => Object.entries(all).map(([key, g]) => ({ key, name: g.name, from: g.messages, readAt: g.readAt }))),
  ].map(({ key, name, from, readAt }) => ({ key, name, unread: fresh(from.filter(isKept), readAt), at: from.at(-1)?.at })).filter((one) => one.unread);
  const locked = (post, viewer) => viewer !== "me" && Boolean(post.subscribers ? !joined.reads(viewer) : post.price && !post.sold?.[viewer]);
  const whole = (post, viewer) => ({ id: post.id, rev: post.rev, at: post.at, text: post.text, media: post.media, ...(post.edited && { edited: true }), ...(post.public && { public: true }), ...(post.price && { price: post.price, title: post.title, ...(viewer === "me" && { sold: Object.keys(post.sold ?? {}).length }) }), ...(post.subscribers && { subscribers: true }), ...(viewer === "me" ? { sharing: share.isLive(post) } : share.ofPost(post)), ...tally(post.likes, viewer),
    comments: (post.comments ?? []).map((c) => ({ id: c.id, name: nameIn(c.by), text: c.text, at: c.at, mine: c.by === viewer, ...(flock?.book.counts(c.by) && { supporter: true }), ...tally(c.likes, viewer) })) });
  const shown = (post, viewer) => (locked(post, viewer) ? { id: post.id, rev: post.rev, at: post.at, locked: true, price: post.price, title: post.title, kind: kindOf(post), ...holdsOf(post), preview: post.preview, ...(post.public && { public: true }), ...share.ofPost(post) } : whole(post, viewer));
  function bondOf(pub, { key: told, joining }) {
    const key = data.met[pub] ?? told, person = data.people[key];
    if (data.blocked[key]) return {};
    if (person && !person.follower && !person.left) return { key, bond: person.following ? "following" : "connected" };
    if (person?.follower || flock.book.has(key)) return { key, bond: "follower" };
    return joining || data.accepted[pub] ? { bond: "joining" } : {};
  }
  const markOf = (key, pub) => createHash("sha256").update(`moonlight topic ${pub} ${key}`).digest("base64url").slice(0, 22);
  const knows = (key) => Boolean((data.people[key] && !data.people[key].left) || flock.book.has(key));
  function knownBy(pub, mark) {
    if (typeof mark !== "string" || mark.length !== 22) return;
    return [...Object.keys(data.people).filter(knows), ...flock.book.recent()].find((key) => markOf(key, pub) === mark);
  }
  const newFollowers = () => { const keys = flock.book.joined(data.followersRead); return { count: keys.length, name: keys.length ? flock.book.get(keys[0]).name ?? "" : "" }; };
  const asFollower = (key) => { const one = flock.book.get(key); return { key, name: one.name ?? "", follower: true, supporter: flock.book.counts(key), mayPhoto: !one.withheld, online: isHere(key) || flock.lately(key) }; };
  const everything = () => ({
    getting: Object.fromEntries(shares),
    call: calling && { key: calling.key, id: calling.id, state: calling.state, since: calling.since },
    state, trouble, platform: process.platform, update: updater?.view() ?? null, broadcast: data.broadcast, hasPhoto: Boolean(data.photoType), hasCover: Boolean(data.coverType), name: data.name, page: data.page, pay: data.pay && { least: CURRENCIES[data.pay.currency], most: PRICE_MAX, currency: data.pay.currency, test: data.pay.test, trouble: data.pay.trouble ?? null }, keyNeeds: data.pay?.needs ?? [], monthly: joined.view(), subscribers: joined.taken(), subscriptions: joined.running(), canPostToSubscribers: joined.canPost(), tips: data.pay?.tips === true, web: web.view(), shop: shop.view(), hidden: data.hidden, posts: data.posts.map((post) => shown(post, "me")), stories: data.stories, shared: share.view(), allowShare: share.last(), openFollow: data.openFollow, followers: flock.book.size(), newest: flock.book.newest().map(asFollower), joined: newFollowers(), supporters: flock.supporters().map((one) => ({ ...one, here: isHere(one.key) || flock.lately(one.key) })), holdsMessages: mailbox.holding(), vpn, sharing: data.sharing, keeping: keepingNow(), passed: flock.passedToday(), withheld: flock.book.withheld(),
    topics: data.topics.map(({ word, on }) => ({ word, on: on === true })),
    seen: Object.entries(seen).filter(([p, o]) => typeof o.word === "string" && !o.hidden && !data.met[p] && !data.asking[p] && !data.accepted[p] && !data.declined[p]).sort(([, a], [, b]) => Number(b.stamped) - Number(a.stamped)).map(([pub, o]) => ({ pub, word: o.word, name: o.name, text: o.text, open: o.open, asked: Boolean(data.asked[pub]), following: Boolean(data.follows[pub]) })),
    met: Object.entries(seen).map(([pub, o]) => ({ pub, word: o.word, name: o.name, text: o.text, ...bondOf(pub, o) })).filter((o) => typeof o.word === "string" && o.bond),
    asking: [...Object.entries(data.people).filter(([, p]) => p.asks).map(([key, p]) => ({ key, name: p.name ?? "", text: p.text })), ...Object.entries(data.asking).sort(([, a], [, b]) => Number(a.plain === true) - Number(b.plain === true)).map(([pub, o]) => ({ pub, name: o.name ?? "", text: o.text, ...(data.via[pub] === names.mine.keys.pub && { username: true }) }))],
    ...names.view(),
    referrals: referrals.view(), referralNews: referrals.news(),
    people: Object.entries(data.people).filter(([key, p]) => (p.left ? flock.book.has(key) || !isBare(p) : !p.follower || flock.matters(key, p))).map(([key, { visits, feeds, keys, marks, every, owed, talk, told, refused, agreed, signs, named, rev, whole: _, heard, relayed, refers, profile, ...p }]) => ({ key, ...p, ...(p.following && flock.book.has(key) && (p.left ? { following: undefined, left: undefined, follower: true } : { followsYou: true })), ...names.aboutOf({ signs, named }), faceId: p.faceId ?? reader.faceId(key), posts: reader.postsOf(key).map(share.onPage), ...given.view(key), ...holding.view(key), ...(joined.reads(key) && { subscriber: true }), ...(p.follower && { supporter: flock.book.counts(key) }), ...(p.following && visits && { canHelp: true }), shares: p.shares === true, fade: p.fading?.after ?? 0, stories: p.stories ?? [], messages: p.messages.map((m) => ({ ...said(m, m.mine), waiting: m.waiting || Boolean(m.changed), held: m.held === true, old: m.refused, media: m.media && { ...m.media, have: m.mine || m.media.have === true } })), online: isHere(key) || (visits ? flock.reached(key) : p.follower === true && flock.lately(key)), unread: fresh(p.messages.filter(isKept), p.readAt) })),
    sites: reader.view(),
    groups: groupsOf(),
    phonesOn: data.phonesOn, link, hasPassphrase: Boolean(data.passphrase),
    phones: data.phones.map(({ id, at, byPassphrase }) => ({ id, at, byPassphrase })), code: pairing && Date.now() < pairing.until ? pairing.code : null,
    blocked: [...Object.entries(data.blocked).map(([key, p]) => ({ key, text: p.text, name: p.name, at: p.at, messages: p.messages.length, ...(p.subscription && { subscription: p.subscription }) })), ...share.barred()],
  });
  const view = () => { const now = everything(); return { ...now, ai: ai?.view(now) ?? { on: false } }; };
  const lineFor = (page) => { const now = view(); return JSON.stringify({ ...now, phone: Boolean(page.phone), ...(page.phone ? { code: null, ai: { ...now.ai, lines: null } } : { folder, accounts: among?.list() ?? [] }) }) + "\n"; };
  const show = () => { draw(); among?.told(); };
  const draw = () => {
    for (const page of pages) {
      if (page.phone && !data.phones.some((p) => p.id === page.phone)) page.end();
      if (!page.writableEnded) page.write(lineFor(page));
    }
  };
  const isHere = (key) => Boolean(online?.lines.has(key));
  let followDoor = null;
  function drawn(address, first = false, whole = Boolean(data.web)) {
    const before = data.rev, page = drawPage({ data, photoFile, mediaDir, author, door: followDoor.key, kindOf, address, whole, card: names.card(), shop: first && whole ? shop.web(address) : null });
    if (data.rev !== before) save();
    return page;
  }
  const tellPage = () => { helloAll(); flock.write(); }, web = keepOnline({ data, base: cloudflare, draw: drawn, save, show, up: tellPage, signedByMe: (name) => names.signedByMe(name), lend: (from) => among?.lend(from), shopUp: (address) => shop.up(address), shopOpen: () => shop.isOpen() });
  const pageNow = () => web.pageAt(), aboutMe = () => ({ rev: data.rev ?? 0, whole: data.posts.filter((post) => !post.subscribers).length <= POSTS_SENT, signs: author.claim, page: pageNow() });
  const reading = { flat, tidyPrice, tidyPreview, mediaTypes: MEDIA_TYPES, mediaEach: MEDIA_EACH, titleMax: TITLE, kinds: KINDS, photoTypes: PHOTO_TYPES };
  const reader = startReader({
    folder, data, limits, from: pagesFrom, author, stamps, save, show, makeRoom: () => makeRoom(), isHere, hasRoom, flock: () => flock, signed: () => share?.met(), isUp: () => state === "online", keptFile: (key, id) => join(keptOf(key), id), refuse: (status, why) => { throw new Refusal(status, why); },
    tools: reading, followNow: (key, visits, told) => followNow(key, visits, told),
  });
  const askCloud = (work) => work.catch((e) => { throw e instanceof CloudTrouble ? new Refusal(e.kind === "account" ? 409 : 400, e.message, e.accounts && { accounts: e.accounts }) : e; });

  const shopTools = { flat, clip, isId, tidyMedia, mediaEach: MEDIA_EACH, webMost: PAGE_FILE_MAX };
  shop = startShop({
    folder, data, stripe, mediaDir, uploaded, save, show, limits, pagesFrom, downloads: pagesIn, tools: shopTools, isHere, askThem: (key, value) => callSite(key, value), mayRead, subscribes: (key) => joined.reads(key), nameOf: nameIn,
    tellNews: () => tellNews(), pageOn: () => Boolean(data.web), refuse: (status, message, more) => { throw new Refusal(status, message, more); },
  });
  shop.joinCloud({ notice: web.notice, soon: web.soon, openDatabase: (made) => askCloud(web.openDatabase(made)) });
  const ownMedia = new Set([...shop.media(), ...[...data.posts, ...data.owed, ...data.stories].flatMap((post) => post.media ?? []), ...[...Object.values(data.people ?? {}), ...Object.values(data.blocked)].flatMap((person) => (person.messages ?? []).filter((m) => m.mine && m.media).map((m) => m.media))].map((m) => m.id));
  for (const name of readdirSync(mediaDir)) if (!ownMedia.has(name)) rmSync(join(mediaDir, name), { force: true });

  const wanted = () => !stopped && !data.hidden && (pages.size > 0 || data.broadcast || among?.watched() === true);
  const settle = () => (turn = turn.then(async () => {
    if (wanted() && !online) await goOnline();
    else if (!wanted() && online) await goOffline();
  }).catch((e) => { trouble = e.message; show(); }));

  async function goOnline() {
    state = "connecting"; show();
    const session = { net: null, links: new Map(), lines: new Map(), left: new Map(), here: new Set(), plain: new Set(), stamped: new Set(), looked: Date.now(), kept: Date.now() };
    online = session;
    (async () => {
      while (online === session) {
        await tick(session);
        if (online === session && !session.hurry) await new Promise((r) => { session.wake = r; session.timer = setTimeout(r, EVERY); });
        session.hurry = false;
      }
    })();
  }
  const hurry = () => { if (online) { online.hurry = true; online.wake?.(); } };

  async function goOffline() {
    const session = online;
    online = null; state = "offline"; trouble = null;
    for (const k of Object.keys(seen)) delete seen[k];
    show();
    clearTimeout(session.timer); session.wake?.();
    await Promise.all([...session.links.values()].map((link) => link.then((l) => l.stop())));
    await followDoor.settle(null);
    await flock.disconnect().catch(() => {});
    await mailbox.disconnect().catch(() => {});
    await Promise.race([(async () => { await session.busy; await takeDown(session); })().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]);
    await session.net?.stop().catch(() => {});
  }

  async function takeDown(session, only) {
    const gone = [...session.left].filter(([pub]) => !only || pub === only);
    for (const [pub] of gone) session.left.delete(pub);
    await Promise.all(gone.flatMap(([, { topic, note }]) => [session.net.unannounce(topic, note), session.net.leave(note, Buffer.alloc(0))]));
  }

  function tick(session) {
    return (session.busy = (async () => {
      try {
        session.net ??= await joinHolepunch();
        if (online !== session) return;
        session.flock ??= flock.connect(session).catch((e) => { trouble = e.message; });
        await session.flock;
        if (online !== session) return;
        session.mailbox ??= mailbox.connect(session);
        for (const [key, person] of Object.entries(data.people)) if (person.agreed || (!person.follower && !person.left && !byVisits(person))) linkTo(session, key);
        state = session.net.ready() ? "online" : "connecting"; trouble = null; show();
        followDoor.settle(session);
        reader.look(session);
        names.tend().catch(() => {});
        referrals.tend();
        const active = lookings().filter((t) => t.on);
        for (const pub of [...session.left.keys()]) if (!active.some((t) => t.keys.pub === pub)) await takeDown(session, pub);
        session.here.clear();
        await Promise.all(active.map((t) => (t.meets ? referrals.ready(t).then(() => look(session, t)) : t.word === null ? names.look(session, t) : look(session, t))));
        const spent = Math.min(Date.now() - session.looked, 60_000);
        session.looked = Date.now();
        for (const [pub, o] of Object.entries(data.asking)) {
          if (session.here.has(pub)) o.away = 0;
          else if (active.some((t) => t.keys.pub === data.via[pub])) o.away += spent;
        }
        if (online === session && Date.now() - session.kept > AWAY_KEPT && Object.keys(data.asking).length) { session.kept = Date.now(); save(); }
      } catch (e) { state = "connecting"; trouble = e.message; }
      for (const [k, o] of Object.entries(seen)) if (Date.now() - o.at > GONE) delete seen[k];
      for (const pub of Object.keys(data.via)) if (!seen[pub] && !MAPS.some((map) => data[map][pub])) delete data.via[pub];
      for (const pub of Object.keys(data.stamps)) if (!data.via[pub]) delete data.stamps[pub];
      if (online === session) show();
    })());
  }

  function renewStamp(looking, topic) {
    const { pub } = looking.keys, day = dayOf();
    if (looking.stamp?.pub === pub && looking.stamp.day === day) return;
    if (stamping.has(pub)) return;
    stamping.add(pub);
    stamps.make(onTopic(topic, pub, day)).catch(() => "").then((work) => {
      stamping.delete(pub);
      if (stopped || looking.keys?.pub !== pub) return;
      looking.stamp = { pub, day, work };
      save(); hurry();
    });
  }
  const isStamped = async (topic, pub, stamp) => Number.isInteger(stamp?.day) && Math.abs(stamp.day - dayOf()) <= 1 && (await stamps.holds(onTopic(topic, pub, stamp.day), stamp.work));
  function outline({ keys, stamp }) {
    let text = clip(data.page.text, ABOUT);
    const made = () => ({ name: data.name, text, at: Date.now(), open: data.openFollow, mark: markOf(data.me.pub, keys.pub), ...(stamp?.pub === keys.pub && { stamp: { day: stamp.day, work: stamp.work } }) });
    while (text && Buffer.byteLength(JSON.stringify(made())) > OUTLINE_MAX) text = text.slice(0, -8);
    return made();
  }
  async function look(session, looking) {
    const { net } = session, { word, seed, keys } = looking;
    const found = looking.found ?? { topic: await wordsKey(word, "topic"), note: pairOfKeys(unb64(seed)), key: await wordsKey(word, "outline") };
    if (looking.seed !== seed || online !== session) return;
    session.left.set(keys.pub, looking.found = found);
    const { topic, note, key } = found;
    if (!looking.meets) renewStamp(looking, topic);
    const says = outline(looking), mine = seal(key, says).then((bytes) => net.leave(note, bytes)).then(() => { if (says.stamp && !session.stamped.has(keys.pub)) { session.stamped.add(keys.pub); leaveNotes(session, keys.pub); } });
    const [others] = await Promise.all([net.lookup(topic), net.announce(topic, note), mine]);
    const queue = inOrder(session, others.filter((k) => !k.equals(note.publicKey))).reverse();
    await Promise.all(Array.from({ length: 10 }, async () => {
      for (let k; (k = queue.pop()); ) await other(session, looking, k).catch(() => {});
    }));
  }

  function inOrder(session, keys) {
    const mine = [], known = [], strange = [], plain = [];
    for (const k of keys) {
      const pub = b64(sealingPub(k));
      (data.asked[pub] || data.accepted[pub] ? mine : data.asking[pub] || seen[pub]?.stamped ? known : session.plain.has(pub) ? plain : strange).push(k);
    }
    const first = [...mine, ...mixed(known)];
    return [...first.slice(0, knownFirst), ...mixed(strange), ...first.slice(knownFirst), ...mixed(plain)].slice(0, lookedAt);
  }
  function roomToList(pub, word, stamped) {
    if (seen[pub] || MAPS.some((map) => data[map][pub])) return true;
    const listed = Object.entries(seen).filter(([, o]) => o.word === word && !o.hidden);
    if (listed.length < listedMax) return true;
    const plain = stamped && listed.find(([other, o]) => !o.stamped && !MAPS.some((map) => data[map][other]));
    if (plain) delete seen[plain[0]];
    return Boolean(plain);
  }

  const roomOnCode = (pub, mine) => data.via[pub] === mine || Object.values(data.via).filter((via) => via === mine).length < ON_ONE_CODE;

  async function other(session, looking, noteKey) {
    const { net } = session, { seed, keys, found } = looking, current = () => online === session && looking.seed === seed;
    const pub = b64(sealingPub(noteKey));
    const { name, text, at, open, stamp, mark } = await unseal(looking.holder ? await names.keyFor(pub) : found.key, (await net.read(noteKey)) ?? Buffer.alloc(0));
    const stamped = await isStamped(found.topic, pub, stamp);
    if (!current() || lookings().some((t) => t.keys?.pub === pub) || !(Math.abs(Date.now() - at) < GONE)) return;
    const said = { name: flat(name, 40), text: clip(text, ABOUT) };
    if (stamped) session.plain.delete(pub); else session.plain.add(pub);
    if (!(looking.meets ? roomOnCode(pub, keys.pub) : roomToList(pub, looking.word, stamped))) return;
    seen[pub] = { ...said, at, open: open === true, stamped, word: looking.word, hidden: seen[pub]?.hidden === true, key: seen[pub]?.key, joining: seen[pub]?.joining === true };
    if (!looking.holder && !looking.meets && !seen[pub].key && (seen[pub].key = knownBy(pub, mark))) seen[pub].hidden = true;
    const known = seen[pub].key;
    if (!data.via[pub] || !MAPS.some((map) => data[map][pub])) data.via[pub] = keys.pub;
    session.here.add(pub);
    show();
    await hearNote(session, looking, pub, said, stamped, known);
  }
  async function hearNote(session, looking, pub, said, stamped, before) {
    const { net } = session, { seed } = looking, current = () => online === session && looking.seed === seed;
    const { inbox } = await notes(looking, pub), bytes = await net.read(inbox.keys.publicKey);
    if (looking.meets) {
      if (!current()) return;
      if (!data.met[pub] && !data.accepted[pub]) { data.accepted[pub] = true; hurry(); }
      if (bytes?.length) await referrals.heard(session, looking, pub, said, await unseal(inbox.key, bytes));
      if (current()) await leaveNote(session, pub);
      return;
    }
    let welcomed = false, known = knows(before), key = known ? before : undefined;
    if (bytes?.length) {
      const note = await unseal(inbox.key, bytes), proven = note.type === "ask" || note.type === "follow" || (await holds(looking, pub, note));
      const worked = stamped && proven && (await stamps.holds(toPerson(pub, looking.keys.pub), note.work));
      if (proven && current()) {
        welcomed = onNote(pub, said, { ...note, stamped: worked }) === "welcomed";
        const met = note.type === "met" && Boolean(data.blocked[note.key] || knows(note.key));
        if (met) { known = true; key = note.key; }
      }
    }
    if (seen[pub] && (seen[pub].hidden !== (welcomed || known) || seen[pub].key !== key || seen[pub].joining !== welcomed)) { Object.assign(seen[pub], { hidden: welcomed || known, key, joining: welcomed }); show(); }
    if (current()) await leaveNote(session, pub, welcomed);
  }

  async function notes(looking, pub) {
    const secret = await shared(looking.keys, pub);
    const place = async (from, to) => ({ keys: pairOfKeys(await derive(secret, `note ${from} ${to}`)), key: await derive(secret, `seal ${from} ${to}`) });
    return { inbox: await place(pub, looking.keys.pub), outbox: await place(looking.keys.pub, pub) };
  }
  const proof = async (mine, their, lasting, from, to) => b64(await derive(await shared(mine, their), `holds ${lasting} ${from} ${to}`));
  async function holds(looking, pub, { key, proof: given }) {
    return isKey(key) && key !== data.me.pub && given === (await proof(looking.keys, key, key, pub, looking.keys.pub));
  }
  async function leaveNote(session, pub, welcomed) {
    const type = data.met[pub] ? "met" : data.accepted[pub] || welcomed ? "accept" : data.asked[pub] ? (data.follows[pub] ? "follow" : "ask") : null;
    const looking = lookings().find((t) => t.on && t.keys.pub === data.via[pub]);
    if (!type || !looking || data.blocked[data.met[pub]]) return;
    if (type === "ask" || type === "follow") {
      if (data.stamps[pub] === undefined) return workToAsk(looking.keys.pub, pub);
      if (online !== session || !session.stamped.has(looking.keys.pub)) return;
    }
    const { outbox } = await notes(looking, pub);
    await session.net.leave(outbox.keys, await seal(outbox.key, { type, at: Date.now(), ...(type !== "accept" && data.stamps[pub] && { work: data.stamps[pub] }), ...(type !== "ask" && { key: data.me.pub, visits: flock.myVisits, proof: await proof(data.me, pub, data.me.pub, looking.keys.pub, pub) }) }));
  }

  function workToAsk(mine, pub) {
    const about = toPerson(mine, pub);
    if (stamping.has(about)) return;
    stamping.add(about);
    stamps.make(about).catch(() => "").then((work) => {
      stamping.delete(about);
      if (stopped || !data.asked[pub] || data.via[pub] !== mine) return;
      data.stamps[pub] = work;
      save();
      if (online?.net) return leaveNote(online, pub);
    }).catch(() => {});
  }
  const leaveNotes = (session, mine) => { for (const pub of Object.keys(data.asked)) if (data.via[pub] === mine) leaveNote(session, pub).catch(() => {}); };

  function todayOn(pub) {
    const topic = lookings().find((t) => t.keys?.pub === data.via[pub]) ?? {};
    if (topic.today?.day !== dayOf()) topic.today = { day: dayOf(), asks: 0, plain: 0, follows: 0 };
    return topic.today;
  }
  const mayFollow = (pub) => data.openFollow && !data.asked[pub] && !data.accepted[pub] && !data.asking[pub] && !data.declined[pub];
  function roomToAsk(pub) {
    const waiting = Object.entries(data.asking).filter(([other]) => data.via[other] === data.via[pub]);
    if (waiting.length < ASKING_MAX) return true;
    const [longest, { away }] = waiting.reduce((a, b) => (b[1].away > a[1].away ? b : a));
    if (away < ASKING_AWAY) return false;
    delete data.asking[longest];
    return true;
  }
  function onNote(pub, { name, text }, { type, key, visits, stamped, at }) {
    if (data.met[pub] || (type === "met" && !data.asked[pub] && data.parted[key] && !(at > data.parted[key]))) return;
    const today = todayOn(pub);
    if (stamped && data.asking[pub]) delete data.asking[pub].plain;
    if (type === "follow") {
      if (mayFollow(pub)) return "welcomed";
      type = "ask";
    }
    const follower = type === "met" && mayFollow(pub) && (!data.people[key] || data.people[key].following) && !data.blocked[key] && !flock.book.has(key);
    if (follower && !stamped && today.follows++ >= plainFollows) return;
    if (follower) { flock.follow(key, name, flock.isPub(visits)); return void show(); }
    if (type === "met" && !data.asked[pub] && !data.accepted[pub] && !data.blocked[key] && !knows(key)) type = "ask";
    if (type === "ask" && !data.accepted[pub] && !data.asking[pub] && !data.declined[pub]) {
      if (data.asked[pub]) { delete data.asked[pub]; data.accepted[pub] = true; }
      else if (today.asks < asksADay && (stamped || today.plain < plainAsks) && roomToAsk(pub)) {
        data.asking[pub] = { name, text, away: 0, ...(!stamped && { plain: true }) };
        today.asks++;
        if (!stamped) today.plain++;
      }
      else return;
    } else if (type !== "ask" && (data.asked[pub] || data.accepted[pub])) {
      return befriend(pub, key, { name, text }, visits);
    } else return;
    save(); show();
  }
  function befriend(pub, key, { name, text }, visits) {
    delete data.asked[pub]; delete data.accepted[pub]; delete data.asking[pub];
    data.met[pub] = key;
    if (data.blocked[key]) { names.met(pub, data.blocked[key]); return save(), show(); }
    const following = Boolean(data.follows[pub]);
    if (following && flock.book.has(key) && flock.isPub(visits)) followNow(key, visits);
    else if (!following) flock.hold(key);
    const person = (data.people[key] ??= { name, text, mayPhoto: !following, messages: [], ...(following && { following: true }) });
    if (person.left) followNow(key, visits, { name, text });
    names.met(pub, person);
    if (!following) connect(key, person);
    else if (person.following && flock.isPub(visits)) person.visits = visits;
    delete data.follows[pub];
    if (byVisits(person)) flock.visit(key); else linkTo(online, key);
    leaveNote(online, pub).catch(() => {});
    save(); show();
  }

  function followNow(key, visits, told = {}) {
    const one = flock.book.get(key), person = flock.hold(key) ?? (data.people[key] = { name: "", text: "", messages: [] });
    for (const mark of ["follower", "back", "shut", "left", "withheld"]) delete person[mark];
    Object.assign(person, told, { following: true, visits, mayPhoto: Boolean(one && !one.withheld) });
    if (one?.withheld) person.withheld = true;
  }
  function tellBack(key) {
    if (!data.people[key]?.back) return;
    if (isHere(key)) callSite(key, { ask: "follow-back", visits: flock.myVisits }).then(({ ok, visits, shut }) => {
      const person = data.people[key];
      if (!person?.back || !person.follower) return;
      if (ok && flock.isPub(visits)) { followNow(key, visits); flock.askFeed(key).catch(() => {}); hello(key); }
      else if (shut === true) { delete person.back; person.shut = true; }
      save(); show();
    }).catch(() => {});
  }
  const LEFT_OFF = ["visits", "feeds", "marks", "keys", "helps", "supporters", "every", "owed", "wants", "back", "shut", "told", "asks", "agreed", "refused", "monthly", "tips"];
  const isBare = (person) => Boolean(person.left && !person.messages.length && !person.note && !person.posts?.some((post) => post.bought));
  function forgetFound(key) {
    for (const [pub, one] of Object.entries(data.met)) if (one === key) { delete data.met[pub]; if (seen[pub]) Object.assign(seen[pub], { hidden: false, joining: false, key: undefined }); }
    for (const one of Object.values(seen)) if (one.key === key) Object.assign(one, { hidden: false, joining: false, key: undefined });
    hurry();
  }
  function endFollow(key, at) {
    const person = data.people[key];
    data.parted[key] = Number.isSafeInteger(at) ? at : Date.now();
    if (!person) return;
    for (const mark of LEFT_OFF) delete person[mark];
    if (flock.book.has(key)) {
      for (const mark of ["left", "following"]) delete person[mark];
      Object.assign(person, { follower: true, mayPhoto: !flock.book.get(key).withheld });
      hello(key);
    } else setTimeout(() => {
      if (!data.people[key]?.left || data.people[key].visits) return;
      dropLink(key);
      if (!isBare(data.people[key])) return;
      dropFace(key);
      delete data.people[key];
      tidyKept(key);
      save(); show();
    }, 300).unref();
  }
  function unfollow(key, person) {
    if (["active", "late"].includes(person.subscription?.state)) throw new Refusal(409, "Cancel your subscription first");
    person.left = true;
    person.shares = false;
    if (!flock.book.has(key)) person.mayPhoto = false;
    for (const mark of LEFT_OFF) if (mark !== "visits") delete person[mark];
    person.posts = (person.posts ?? []).filter((post) => post.bought);
    person.stories = [];
    delete person.shop;
    for (const mark of ["rev", "whole"]) delete person[mark];
    tidyKept(key);
    share.dropFrom(key);
    reader.forget(key);
    flock.unfollow(key).catch(() => {});
    forgetFound(key);
    if (person.visits || isHere(key)) tellLeft(key); else endFollow(key);
  }
  function tellLeft(key) {
    const person = data.people[key];
    if (!person?.left || !(person.visits || isHere(key))) return;
    if (!isHere(key)) return void flock.visit(key);
    callSite(key, { ask: "unfollow", at: Date.now() }).then(({ at }) => { if (data.people[key]?.left) { endFollow(key, at); save(); show(); } }).catch(() => {});
  }
  function followerLeft(key, person, at) {
    flock.drop(key);
    forgetFound(key);
    person.mayPhoto = false;
    if (person.follower) { delete person.follower; Object.assign(person, { following: true, left: true }); }
    if (person.left) endFollow(key, at); else data.parted[key] = Number.isSafeInteger(at) ? at : Date.now();
  }
  function connect(key, person) {
    if (person.following && !person.withheld) person.mayPhoto = true;
    if (flock.book.has(key)) { const read = readBy(key); flock.drop(key); flock.renew(read); }
    if (person.visits) flock.unfollow(key).catch(() => {});
    for (const mark of ["follower", "following", "left", "visits", "feeds", "marks", "helps", "supporters", "every", "owed", "wants", "back", "shut", "told", "asks", "agreed", "refused"]) delete person[mark];
    if (online?.net) linkTo(online, key);
    hello(key);
  }
  function agree(key, person) {
    for (const mark of ["asks", "refused"]) delete person[mark];
    person.agreed = true;
    if (online?.net) linkTo(online, key);
    tellWish(key);
  }
  function tellWish(key) {
    const person = data.people[key];
    if (!person || !(person.agreed || (person.wants && !person.told))) return;
    if (!isHere(key)) return void flock.visit(key);
    const ask = person.agreed ? "connected" : "connect";
    callSite(key, { ask }).then(({ ok }) => {
      const now = data.people[key];
      if (!ok || !now) return;
      if (ask === "connected" && now.agreed) connect(key, now);
      if (ask === "connect" && now.wants) now.told = true;
      save(); show();
    }).catch(() => {});
  }

  function linkTo(session, key) {
    if (session.links.has(key)) return;
    session.links.set(key, (async () => {
      const secret = await shared(data.me, key);
      const keys = async (label) => pairOfKeys(await derive(secret, label));
      return session.net.link({ listens: data.me.pub < key, listener: await keys("listener"), caller: await keys("caller") }, (socket) => onLine(session, key, socket));
    })().catch(() => ({ stop() {} })));
  }

  function dropLink(key) {
    online?.lines.get(key)?.socket.destroy();
    online?.lines.delete(key);
    online?.links.get(key)?.then((link) => link.stop());
    online?.links.delete(key);
  }
  function toVisits(key) {
    const person = data.people[key], line = online?.lines.get(key);
    if (!byVisits(person) || !line?.greeted || !online.links.has(key)) return;
    dropLink(key);
    flock.visit(key);
  }

  function block(key, forget) {
    const { text, name, messages, follower, following, checked, unlocks, fading, subscription, introduced, stops, posts = [] } = data.people[key], about = names.kept(data.people[key]), bought = forget ? [] : posts.filter((post) => post.bought);
    data.people[key].posts = bought;
    data.people[key].stories = [];
    delete data.people[key].shop;
    tidyKept(key);
    delete data.people[key];
    rmSync(faceOf(key), { force: true });
    for (const m of messages) if (m.mine && m.media && (forget || m.waiting)) rmSync(join(mediaDir, m.media.id), { force: true });
    if (forget) rmSync(saidOf(key), { recursive: true, force: true });
    for (const [id, g] of Object.entries(data.joined)) if (g.host === key) { rmSync(faceOf(id), { force: true }); delete data.joined[id]; }
    for (const [id, gone] of Object.entries(data.left)) if (gone.host === key) delete data.left[id];
    for (const g of Object.values(data.groups)) if (g.members.includes(key)) {
      g.members = g.members.filter((k) => k !== key);
      keepOwed(g);
      g.members.forEach(tellGroups);
    }
    for (const post of data.posts) {
      delete post.likes?.[key];
      post.comments = (post.comments ?? []).filter((c) => c.by !== key);
      for (const c of post.comments) delete c.likes?.[key];
    }
    data.blocked[key] = { text, name, ...about, at: Date.now(), messages: forget ? [] : messages.filter((m) => !m.waiting), ...(fading && { fading }), ...(follower && { follower: true }), ...(following && { following: true }), ...(following && flock.book.has(key) && { both: true }), ...(checked && { checked: true }), ...(!forget && unlocks && { unlocks, posts: bought }), ...(subscription && { subscription }), ...(!forget && introduced && { introduced }), ...(stops && { stops }) };
    share.hide(key);
    mailbox.forget(key);
    referrals.blocked(key);
    dropLink(key);
    reader.forget(key);
    if (following) flock.unfollow(key).catch(() => {});
    if (flock.book.has(key)) { const read = readBy(key); flock.drop(key); flock.renew(read); }
  }
  function unblock(key) {
    const { text, name, messages, follower, following, both, checked, unlocks, fading, subscription, introduced, stops, posts = [] } = data.blocked[key], about = names.kept(data.blocked[key]);
    delete data.blocked[key];
    data.people[key] = { text, name, ...about, mayPhoto: false, withheld: true, messages, posts, ...(fading && { fading }), ...(unlocks && { unlocks }), ...(subscription && { subscription }), ...(introduced && { introduced }), ...(stops && { stops }), ...(follower && { follower: true }), ...(following && { following: true }), ...(checked && { checked: true }) };
    share.unhide();
    if (follower || both) { flock.follow(key, name, true, data.followersRead); flock.withhold(key, true); flock.letGo(key); }
    if (!follower && online?.net) linkTo(online, key);
  }

  let calling = null;
  function endCall(tell = true) {
    if (!calling) return;
    const { key, id, timer, page } = calling;
    clearTimeout(timer);
    calling = null;
    page?.end();
    if (tell && isHere(key)) callSite(key, { ask: "call-end", call: id }).catch(() => {});
    show();
    restartWhenFree();
  }
  let leaving = false;
  function restartWhenFree() {
    if (leaving || calling || among?.held() || !restart || updater?.view().state !== "restart") return;
    leaving = true;
    setTimeout(restart, 900);
  }
  function talk() {
    clearTimeout(calling.timer);
    Object.assign(calling, { state: "on", since: Date.now(), timer: setTimeout(() => { if (!calling?.page) endCall(); }, 10_000) });
    show();
  }
  function hear(key, kind, bytes) {
    const page = calling?.state === "on" && calling.key === key && calling.page;
    if (!page || (kind !== 1 && kind !== 2) || !bytes.length || bytes.length > (kind === 1 ? 16_000 : 300_000) || page.writableLength > (kind === 2 ? 400_000 : 2_000_000)) return;
    if (kind === 2 && !jpegSize(bytes)?.every((side) => side > 0 && side <= 1920)) return;
    const head = Buffer.alloc(5);
    head[0] = kind;
    head.writeUInt32BE(bytes.length, 1);
    page.write(Buffer.concat([head, bytes]));
  }

  const pack = (value, bytes = Buffer.alloc(0)) => { const head = Buffer.from(JSON.stringify(value)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return Buffer.concat([size, head, bytes]); };

  function onLine(session, key, socket) {
    if (online !== session || !(data.people[key] || flock.hold(key))) return void socket.destroy();
    const line = { socket, waiting: new Map(), at: Date.now() }, before = session.lines.get(key);
    session.lines.set(key, line);
    before?.socket.destroy();
    socket.on("data", (frame) => {
      line.at = Date.now();
      try {
        const end = 4 + frame.readUInt32BE(0);
        if (end - 4 > HEAD_MAX) throw new Error("too large");
        const value = JSON.parse(frame.subarray(4, end)), bytes = frame.subarray(end);
        if (value.type === "answer") line.waiting.get(value.id)?.({ ...value, bytes });
        else if (value.type === "call") answer(key, socket, value);
        else if (value.type === "media") hear(key, value.kind, bytes);
      } catch { socket.destroy(); }
    });
    socket.on("close", () => {
      for (const done of line.waiting.values()) done(null);
      if (calling?.key === key) endCall(false);
      if ((session.lines.get(key) ?? line) === line) {
        session.lines.delete(key);
        const person = data.people[key];
        if (person) { person.lastSeen = Date.now(); if (!person.follower || flock.matters(key, person)) save(); }
        mailbox.gone(key);
        flock.letGo(key);
        show();
      }
    });
    show();
    hello(key);
    mailbox.arrived(key);
    referrals.arrived(key);
    joined.arrived(key);
    tellWish(key);
    tellBack(key);
    tellLeft(key);
    deliver(key);
    fetchSaid(key);
    fetchSaid(key, true);
    tellGroups(key);
    sendGroups(key);
    return line;
  }
  const hello = (key) => { if (isHere(key)) callSite(key, { ask: "hello", name: data.name, visits: flock.myVisits, signs: author.claim, ...names.tell(), page: pageNow(), shares: data.people[key].mayPhoto, ...(data.people[key].mayPhoto && data.photoType && { photo: data.photoId }), ...(taken.takesFrom(key) && { tips: data.pay.currency }), ...joined.hello(key), ...referrals.hello() }).then(() => { const line = online?.lines.get(key); if (line) { line.greeted = true; setTimeout(toVisits, 500, key).unref(); } }).catch(() => {}); };
  const helloAll = () => { for (const key of Object.keys(data.people)) hello(key); };
  const facing = new Map();
  function dropFace(key) {
    const person = data.people[key];
    rmSync(faceOf(key), { force: true });
    if (person) { delete person.faceId; delete person.faceType; }
  }
  async function fetchFace(key, id) {
    const busy = facing.has(key);
    facing.set(key, id);
    if (busy) return;
    try {
      for (let want = id; ; want = facing.get(key)) {
        const { type, bytes } = await theirPhoto(key), person = data.people[key];
        if (!person?.shares) break;
        writeFileSync(faceOf(key), bytes, { mode: 0o600 });
        Object.assign(person, { faceId: want, faceType: type });
        save(); show();
        if (facing.get(key) === want) break;
      }
    } catch {} finally { facing.delete(key); }
  }

  const drawing = new Map(), parked = new WeakMap();
  async function fetchGroupFace(key, id, first) {
    const at = `${key}:${id}`, busy = drawing.has(at);
    drawing.set(at, first);
    if (busy) return;
    try {
      for (let want = first, tries = 0; ; want = drawing.get(at)) {
        const { ok, busy, photoType, bytes } = await callSite(key, { ask: "group-photo", group: id }), g = data.joined[at];
        if (busy === true && tries++ < 20) { await new Promise((wait) => setTimeout(wait, 500)); continue; }
        if (!ok || !g || !drawing.get(at) || !PHOTO_TYPES.includes(photoType) || !bytes.length || bytes.length > PHOTO_MAX) break;
        writeFileSync(faceOf(at), bytes, { mode: 0o600 });
        Object.assign(g, { faceId: want, faceType: photoType });
        save(); show();
        if (drawing.get(at) === want) break;
      }
    } catch {} finally { drawing.delete(at); }
  }

  const changeOf = (m) => ({ ...(m.gone ? { gone: true } : { text: m.text }), ...(m.changedAt && { at: m.changedAt }) });
  async function sendChange(m, send) {
    const now = m.changed, { ok } = await send();
    if (!ok) m.refused = true;
    else { delete m.refused; if (m.changed === now) { delete m.changed; delete m.held; } }
    save(); show();
  }
  function change(m, text) {
    if (text === null) { m.gone = true; m.text = ""; delete m.edited; delete m.re; delete m.media; delete m.once; delete m.story; }
    else { m.text = text; m.edited = true; }
  }
  const neverSent = (m) => m.waiting && m.tried === false;
  const forgetOne = (from, m) => { from.messages = from.messages.filter((x) => x !== m); if (!m.mine) from.dropped = [...(from.dropped ?? []), m.id].slice(-100); };
  function revise(m, text) {
    const fresh = neverSent(m);
    change(m, text);
    if (fresh) return void delete m.edited;
    m.changed = randomUUID();
    m.changedAt = Math.max(Date.now(), (m.changedAt ?? 0) + 1);
    delete m.held;
    if (m.gone) delete m.waiting;
  }
  const partFile = (key, media) => join(saidOf(key), `${media.id}.part`);
  function dropFile(key, m) {
    if (!m.media) return;
    rmSync(join(m.mine ? mediaDir : saidOf(key), m.media.id), { force: true });
    if (!m.mine) { rmSync(partFile(key, m.media), { force: true }); shares.delete(m.media.id); }
  }
  const isSeen = (m, readAt = 0) => (m.once ? m.opened === true : m.at <= readAt && (!m.media || m.media.have === true || m.media.gone === true));
  const startFade = (m) => { m.fadeAt = Date.now() + m.fade * pace; };
  function noteSeen(key, only) {
    const person = data.people[key], seen = person?.messages.filter((m) => !m.mine && !m.told && (m.fade || m.once) && (!only || m === only) && isSeen(m, person.readAt)) ?? [];
    if (!seen.length) return;
    for (const m of seen) { m.told = true; if (m.fade) startFade(m); }
    person.receipts = [...(person.receipts ?? []), ...seen.map((m) => m.id)];
    save();
    deliver(key);
  }
  async function lookForVpn() {
    const now = await (limits.vpn ?? behindVpn)();
    if (now !== vpn) { vpn = now; show(); }
  }
  function sweep() {
    lookForVpn().catch(() => {});
    referrals.tend();
    const now = Date.now(), ended = (story) => story.at + storyLasts <= now;
    let any = false;
    for (const [key, person] of [...Object.entries(data.people), ...Object.entries(data.blocked)]) {
      for (const m of person.messages.filter((x) => x.fadeAt <= now)) { dropFile(key, m); forgetOne(person, m); any = true; }
      if (person.stories?.some(ended)) { person.stories.splice(0, Infinity, ...person.stories.filter((story) => !ended(story))); tidyKept(key); any = true; }
    }
    const over = data.stories.filter(ended);
    if (over.length) { data.stories = data.stories.filter((story) => !ended(story)); over.forEach(dropStory); flock.write(); any = true; }
    for (const [key, person] of Object.entries(data.people)) if (person.subscription && !holding.reads(person)) dropSubscribed(key);
    if (any) { save(); show(); }
  }
  function dropSubscribed(key) {
    const person = data.people[key];
    if (person.posts?.some((post) => post.subscribers) || person.shop?.products.some((product) => product.who === "subscribers")) {
      person.posts = (person.posts ?? []).filter((post) => !post.subscribers);
      if (person.shop) person.shop.products = person.shop.products.filter((product) => product.who !== "subscribers");
      tidyKept(key);
      save(); show();
    }
    flock.leaveFeed(key, "subscribers").catch(() => {});
  }
  const dropStory = (story) => { for (const m of story.media) rmSync(join(mediaDir, m.id), { force: true }); };
  function messageAsk(m) {
    const passing = m.fade || m.once, about = { media: m.media, story: m.story, ...(m.re && { re: { id: m.re.id, mine: m.re.mine } }) };
    if (passing || (m.media && !comesAlone(m.media))) return { ask: passing ? "passing" : "file", text: m.text, fade: m.fade, once: m.once, ...about };
    return { ask: "message", text: m.text || (m.media.type.startsWith("video/") ? "Video" : "Photo"), bare: !m.text, ...about };
  }
  const spentOn = (id) => { const single = mailbox.single(id); return single ? { spent: single } : {}; };
  function pendingFor(key) {
    const { messages, receipts = [] } = data.people[key], mine = messages.filter((m) => m.mine && !m.once && !m.tip);
    return [
      ...mine.filter((m) => m.waiting).map((m) => ({ id: m.id, value: messageAsk(m) })),
      ...mine.filter((m) => m.changed && !m.refused).map((m) => ({ id: m.changed, value: { ask: "revise", message: m.id, ...changeOf(m) } })),
      ...(receipts.length ? [{ id: hashOf(receipts.slice(0, RECEIPTS).join()), value: { ask: "seen", messages: receipts.slice(0, RECEIPTS) } }] : []),
      ...referrals.queued(key).map(({ id, value }) => ({ id, value })),
    ];
  }
  const heldAs = (key, id) => data.people[key]?.messages.find((m) => m.mine && ((m.waiting && m.id === id) || m.changed === id));
  function gotBy(key, id) {
    const person = data.people[key], m = heldAs(key, id);
    if (m?.changed === id) { delete m.changed; delete m.held; }
    else if (m) for (const mark of ["waiting", "tried", "refused", "held"]) delete m[mark];
    const seen = person?.receipts?.length && pendingFor(key).find((one) => one.id === id && one.value.ask === "seen");
    if (seen) person.receipts = person.receipts.filter((one) => !seen.value.messages.includes(one));
    if (referrals.got(key, id) || m || seen) { save(); show(); }
  }
  const delivering = new Set(), redeliver = new Set();
  async function deliver(key) {
    if (!isHere(key)) { mailbox.nudge(key); return void flock.visit(key); }
    if (delivering.has(key)) return void redeliver.add(key);
    delivering.add(key);
    const passed = new Set(), fading = data.people[key]?.fading, linked = () => isLinked(data.people[key]);
    try {
      if (linked() && fading?.owed && isHere(key) && (await callSite(key, { ask: "fade", after: fading.after, at: fading.at })).ok) { delete fading.owed; save(); }
      for (let m; isHere(key) && linked() && (m = data.people[key]?.messages.find((x) => x.waiting && !passed.has(x.id))); ) {
        const newer = messageAsk(m).ask !== "message";
        if (!m.tried) { m.tried = true; save(); }
        const sent = await callSite(key, { ...messageAsk(m), ...spentOn(m.id) }, m.id);
        if (!sent.ok && newer && sent.full !== true) { passed.add(m.id); m.refused = true; save(); show(); continue; }
        if (!sent.ok) break;
        for (const mark of ["waiting", "tried", "refused", "held"]) delete m[mark];
        mailbox.sent(key, m.id);
        save(); show();
      }
      for (const m of data.people[key]?.messages.filter((x) => x.mine && x.changed && !x.waiting) ?? []) if (isHere(key) && (m.gone || linked())) await sendChange(m, () => callSite(key, { ask: "revise", message: m.id, ...changeOf(m), ...spentOn(m.changed) }));
      for (let ids; isHere(key) && (ids = data.people[key]?.receipts?.slice(0, RECEIPTS))?.length; ) {
        await callSite(key, { ask: "seen", messages: ids });
        if (data.people[key]) data.people[key].receipts = data.people[key].receipts.filter((id) => !ids.includes(id));
        save();
      }
      for (let one; isHere(key) && linked() && (one = referrals.queued(key)[0]); ) {
        if (!(await callSite(key, { ...one.value, ...spentOn(one.id) }, one.id)).ok) break;
        referrals.got(key, one.id);
        mailbox.sent(key, one.id);
        save();
      }
    } catch {
      if (isHere(key)) setTimeout(() => deliver(key), 1000);
    } finally { delivering.delete(key); if (redeliver.delete(key)) deliver(key); }
  }

  async function callSite(key, value, id = randomUUID()) {
    if (!isHere(key) && byVisits(data.people[key])) await flock.visit(key);
    const line = online?.lines.get(key);
    if (!line) throw new Refusal(409, "They're offline. Try again when they're online.");
    const reply = await new Promise((resolve) => {
      let had = -1, since = Date.now();
      const timer = setInterval(() => {
        const has = line.socket.rawStream?.bytesReceived ?? 0;
        if (has - had > 2000) { had = has; since = Date.now(); }
        else if (Date.now() - since > QUIET) { clearInterval(timer); resolve(null); }
      }, 1000);
      line.waiting.set(id, (r) => { clearInterval(timer); resolve(r); });
      line.at = Date.now();
      line.socket.write(pack({ ...value, type: "call", id }));
    });
    line.waiting.delete(id);
    if (!reply) throw new Refusal(502, "Their site didn't answer. Try again.");
    return reply;
  }

  const later = (socket, call, work) => void work.catch(() => ({ ok: false })).then(({ bytes, ...reply }) => { if (!socket.destroying) socket.write(pack({ ...reply, type: "answer", id: call.id }, bytes)); }).catch(() => {});
  const heldFor = (socket) => socket._writableState?.buffered ?? 0;
  function park(key, socket, call) {
    const waits = parked.has(socket);
    parked.set(socket, call);
    if (waits) return;
    const timer = setInterval(() => {
      if (socket.destroying) return clearInterval(timer), void parked.delete(socket);
      if (heldFor(socket) > REPLIES_HELD) return;
      clearInterval(timer);
      const last = parked.get(socket);
      parked.delete(socket);
      try { answer(key, socket, last); } catch { socket.destroy(); }
    }, 250);
  }
  async function askSite(key, value) {
    for (let tries = 0; ; tries++) {
      const reply = await callSite(key, value);
      if (reply.busy !== true) return reply;
      if (tries >= 60) throw new Refusal(502, "Their site didn't answer. Try again.");
      await new Promise((wait) => setTimeout(wait, 500));
    }
  }
  const HEARD = ["message", "file", "passing", "fade", "seen", "revise", "referral"];
  function hearTalk(key, call) {
    if (call.ask === "referral") return { ok: referrals.hear(key, call) };
    const person = data.people[key];
    let reply = { ok: false };
    if ((call.ask === "message" && (clip(call.text, 2000) || tidyMedia(call.media))) || (call.ask === "file" && tidyFile(call.media)) || (call.ask === "passing" && (call.once === true ? tidyMedia(call.media) : clip(call.text, 2000) || tidyMedia(call.media) || tidyFile(call.media)))) {
      const media = call.ask === "message" ? tidyMedia(call.media) : tidyFile(call.media) ?? tidyMedia(call.media), once = call.ask === "passing" && call.once === true, fade = call.ask === "passing" && FADES.includes(call.fade) && call.fade, had = person.dropped?.includes(call.id) || person.messages.some((m) => !m.mine && m.id === call.id), newest = had ? undefined : mailbox.changeOf(key, call.id);
      if (newest?.gone) reply = { ok: true };
      else if (!had && fresh(person.messages, person.readAt) >= UNREAD_MAX) reply = { ok: false, full: true };
      else if (!had && !(media && person.messages.some((m) => !m.mine && m.media?.id === media.id))) {
        person.messages.push({ mine: false, id: call.id, text: newest?.text !== undefined ? newest.text : media && call.bare === true ? "" : clip(call.text, 2000), at: Date.now(), ...(newest?.text !== undefined && { edited: true }), ...(media && { media }), ...(fade && { fade }), ...(once && { once, kind: kindOf({ media: [media] }) }), ...(call.story === true && { story: true }), ...(isMessageId(call.re?.id) && { re: { id: call.re.id, mine: call.re.mine !== true } }) });
        mailbox.applied(key, call.id);
        save(); show();
        if (media) fetchSaid(key);
        reply = { ok: true };
      } else if (had) reply = { ok: true };
    } else if (call.ask === "fade" && (call.after === 0 || FADES.includes(call.after)) && Number.isFinite(call.at)) {
      const at = Math.min(call.at, Date.now());
      if (at > (person.fading?.at ?? 0)) { person.fading = { after: call.after, at }; save(); show(); }
      reply = { ok: true };
    } else if (call.ask === "seen" && Array.isArray(call.messages)) {
      for (const id of call.messages.slice(0, RECEIPTS)) {
        const m = person.messages.find((x) => x.mine && x.id === id && (x.fade || x.once) && !x.told);
        if (!m) continue;
        m.told = true;
        if (m.once && !m.gone) { dropFile(key, m); Object.assign(m, { opened: true, text: "" }); delete m.media; }
        if (m.fade) startFade(m);
      }
      save(); show();
      reply = { ok: true };
    } else if (call.ask === "revise" && isMessageId(call.message)) {
      const m = person.messages.find((x) => !x.mine && x.id === call.message), text = clip(call.text, 2000);
      if (Number.isSafeInteger(call.at) && !mailbox.changed(key, call.message, call.at, call.gone === true ? { gone: true } : { text }, Boolean(m))) return { ok: true };
      if (m && !m.gone && !m.tip && (call.gone === true || (isLinked(person) && !m.once && (text || m.media)))) {
        if (call.gone === true) dropFile(key, m);
        change(m, call.gone === true ? null : text);
        save(); show();
      }
      reply = { ok: true };
    }
    return reply;
  }
  function answer(key, socket, call) {
    if (!isMessageId(call.id)) return;
    const person = data.people[key];
    let reply = { ok: false }, bytes;
    const held = heldFor(socket);
    if (held > HELD_MAX) return socket.destroy();
    if (call.ask === "said" && held > REPLIES_HELD) return park(key, socket, call);
    if (LARGE_REPLIES.includes(call.ask) && held > (call.ask === "group-photo" ? PICTURES_HELD : REPLIES_HELD)) reply = { ok: false, busy: true };
    else if (TALK.includes(call.ask) && !isLinked(person)) reply = { ok: false };
    else if (HEARD.includes(call.ask)) {
      mailbox.spent(key, call.spent);
      reply = hearTalk(key, call);
    } else if (call.ask === "said" && isId(call.media) && Number.isInteger(call.from) && call.from >= 0) {
      const item = person.messages.find((m) => m.mine && m.media?.id === call.media)?.media;
      if (item && call.from < item.size) { reply = { ok: true }; bytes = partOf(item, call.from); }
    } else if (call.ask === "groups" && Array.isArray(call.groups)) {
      const theirs = call.groups.slice(0, GROUPS_EACH).filter((g) => g && isId(g.id) && flat(g.name, 40) && Array.isArray(g.names) && !data.left[`${key}:${g.id}`]);
      for (const [at, g] of Object.entries(data.joined)) if (g.host === key && !theirs.some((x) => x.id === g.id)) { rmSync(faceOf(at), { force: true }); delete data.joined[at]; if (drawing.has(at)) drawing.set(at, ""); }
      for (const g of theirs) {
        const at = `${key}:${g.id}`, mine = (data.joined[at] = { messages: [], ...data.joined[at], host: key, id: g.id, name: flat(g.name, 40), names: g.names.slice(0, GROUP_SIZE).map((name) => flat(name, 40)) });
        const photo = typeof g.photo === "string" ? flat(g.photo, 40) : "";
        if (!photo) { rmSync(faceOf(at), { force: true }); delete mine.faceId; delete mine.faceType; if (drawing.has(at)) drawing.set(at, ""); }
        else if (photo !== mine.faceId) fetchGroupFace(key, g.id, photo);
      }
      save(); show();
      reply = { ok: true };
    } else if (call.ask === "group-say" && isId(call.group) && Object.hasOwn(data.joined, `${key}:${call.group}`) && isMessageId(call.message?.id) && clip(call.message.text, 2000)) {
      const g = data.joined[`${key}:${call.group}`];
      if (!g.dropped?.includes(call.message.id) && !g.messages.some((m) => m.id === call.message.id)) {
        g.messages.push({ id: call.message.id, ...(isMessageId(call.message.stamp) && { stamp: call.message.stamp }), name: flat(call.message.name, 40), ...(call.message.host === true && { host: true }), text: clip(call.message.text, 2000), at: Date.now(), ...(isMessageId(call.message.re) && { re: { id: call.message.re } }) });
        g.messages = g.messages.slice(-GROUP_KEPT);
        save(); show();
      }
      reply = { ok: true };
    } else if (call.ask === "group-post" && isId(call.group) && data.groups[call.group]?.members.includes(key) && clip(call.text, 2000)) {
      if (!data.groups[call.group].messages.some((m) => m.id === call.id)) groupSay(call.group, key, call.id, clip(call.text, 2000), call.re);
      reply = { ok: true };
    } else if (call.ask === "group-revise" && isId(call.group) && data.groups[call.group]?.members.includes(key) && isMessageId(call.message)) {
      const m = data.groups[call.group].messages.find((x) => x.by === key && x.id === call.message), text = clip(call.text, 2000);
      if (m && !m.gone && (call.gone === true || text)) groupChange(call.group, m, call.gone === true ? null : text);
      reply = { ok: true };
    } else if (call.ask === "group-fix" && isId(call.group) && Object.hasOwn(data.joined, `${key}:${call.group}`) && isMessageId(call.message)) {
      const m = data.joined[`${key}:${call.group}`].messages.find((x) => x.id === call.message && (call.own === true ? x.mine : !x.mine && (!x.stamp || x.stamp === call.stamp))), text = clip(call.text, 2000);
      if (m && !m.gone && (call.gone === true || (text && !m.mine))) {
        change(m, call.gone === true ? null : text);
        if (m.gone) for (const mark of ["waiting", "tried", "changed", "refused"]) delete m[mark];
        save(); show();
      }
      reply = { ok: true };
    } else if (call.ask === "group-photo" && isId(call.group) && data.groups[call.group]?.members.includes(key) && data.groups[call.group].photoType) {
      reply = { ok: true, photoType: data.groups[call.group].photoType };
      bytes = readFileSync(groupFile(call.group));
    } else if (call.ask === "call-ring" && isId(call.call) && isLinked(person)) {
      if (calling || among?.calling()) reply = { ok: false, busy: true };
      else {
        calling = { key, id: call.call, state: "in", since: Date.now(), timer: setTimeout(() => endCall(false), RING + 15_000) };
        reply = { ok: true };
        show();
      }
    } else if (call.ask === "call-answer" && calling?.key === key && calling.id === call.call && calling.state !== "in") {
      if (calling.state === "out") talk();
      reply = { ok: true };
    } else if (call.ask === "call-end" && calling?.key === key && calling.id === call.call) {
      endCall(false);
      reply = { ok: true };
    } else if (call.ask === "group-leave" && isId(call.group)) {
      const g = data.groups[call.group];
      if (g?.members.includes(key)) {
        g.members = g.members.filter((k) => k !== key);
        keepOwed(g);
        save(); show();
        g.members.forEach(tellGroups);
      }
      reply = { ok: true };
    } else if (call.ask === "feed" && flock.book.has(key)) {
      setTimeout(shop.met, 0, key);
      return later(socket, call, flock.giveFeed(key, call));
    } else if (call.ask === "place" && person.following) {
      return later(socket, call, flock.placed(key, call));
    } else if (call.ask === "block" && person.following) {
      return later(socket, call, flock.blockFor(key, call).then((block) => ({ ok: Boolean(block), bytes: block ?? undefined })));
    } else if (call.ask === "unfollow" && flock.book.has(key)) {
      followerLeft(key, person, call.at);
      save(); show();
      reply = { ok: true, at: Date.now() };
    } else if (call.ask === "follow-back" && person.following && !person.left) {
      if (!data.openFollow) reply = { ok: false, shut: true };
      else {
        if (!flock.book.has(key)) { flock.follow(key, person.name, flock.isPub(call.visits)); hello(key); save(); show(); }
        reply = { ok: true, visits: flock.myVisits };
      }
    } else if (call.ask === "connect") {
      if (data.wishes.day !== dayOf()) data.wishes = { day: dayOf(), asks: 0 };
      reply = { ok: true };
      if (isLinked(person)) callSite(key, { ask: "connected" }).catch(() => {});
      else if (person.wants || person.agreed) agree(key, person);
      else if (!person.refused && !person.asks) { if (data.wishes.asks < asksADay) { data.wishes.asks++; person.asks = true; } else reply = { ok: false }; }
      save(); show();
    } else if (call.ask === "connected" && (isLinked(person) || person.wants || person.agreed)) {
      if (!isLinked(person)) { connect(key, person); save(); show(); }
      reply = { ok: true };
    } else if (call.ask === "hello") {
      delete person.shut;
      person.name = flat(call.name, 40); person.shares = call.shares === true;
      if (person.shares && typeof call.tips === "string" && Object.hasOwn(CURRENCIES, call.tips)) person.tips = call.tips; else delete person.tips;
      holding.heard(key, call);
      if (!holding.reads(person)) dropSubscribed(key);
      if (flock.book.has(key)) { flock.renamed(key, person.name); if (flock.isPub(call.visits)) flock.moved(key); }
      if (person.following && flock.isPub(call.visits) && person.visits !== call.visits) { person.visits = call.visits; setTimeout(toVisits, 500, key).unref(); }
      if (!person.visits && !person.shares && (person.posts?.length || person.stories?.length || person.shop)) { delete person.shop; person.posts = (person.posts ?? []).filter((post) => post.bought); person.stories = []; delete person.rev; delete person.whole; tidyKept(key); }
      if (!person.visits && !person.shares) share.dropFrom(key);
      reader.learn(key, call);
      const photo = person.shares && typeof call.photo === "string" ? flat(call.photo, 40) : "";
      if (!photo) dropFace(key); else if (photo !== person.faceId) fetchFace(key, photo);
      if (!person.follower || flock.matters(key, person)) save();
      show();
      names.heard(key, call);
      referrals.greeted(key, call);
      setTimeout(shop.met, 0, key);
      fetchPosts(key);
      given.look(key).catch(() => {});
      share.check(key);
      reply = { ok: true };
    } else if (mailbox.asks(call.ask)) {
      return later(socket, call, mailbox.answer(key, call));
    } else if (call.ask === "tip" && person.mayPhoto && isId(call.tip)) {
      return void taken.ask(key, { ...call, note: isLinked(person) ? flat(call.note, TIP_NOTE) : "" }).catch(() => ({ ok: false })).then((sale) => { if (!socket.destroying) socket.write(pack({ ...sale, type: "answer", id: call.id })); }).catch(() => {});
    } else if (call.ask === "tip-paid" && isId(call.tip)) {
      reply = { ok: true, paid: taken.isPaid(key, call.tip) };
    } else if (call.ask === "tipped" && isId(call.tip)) {
      given.heard(key, call.tip);
      reply = { ok: true };
    } else if (call.ask === "subscribe" && person.mayPhoto) {
      return later(socket, call, joined.ask(key));
    } else if (call.ask === "subscription") {
      joined.lookAgain(key);
      reply = { ok: true };
    } else if (call.ask === "news") {
      fetchPosts(key);
      share.check(key);
      reply = { ok: true };
    } else if (call.ask === "posts" && person.mayPhoto) {
      reply = { ok: true, ...postsNow(key, call.shares === true), ...(call.stories === true && { stories: live() }), ...(call.shares === true && { shares: share.sent() }) };
    } else if (call.ask === "shares") {
      reply = person.mayPhoto ? { ok: true, shares: share.states(call.have) } : { ok: true, none: true };
    } else if (call.ask === "shared" && person.mayPhoto && Number.isInteger(call.from) && call.from >= 0) {
      const item = share.sends(call.hash);
      if (item && call.from < item.size) { reply = { ok: true }; bytes = partOf(item, call.from, share.path(item.hash)); }
    } else if (call.ask === "buy" && person.mayPhoto && isId(call.post)) {
      return later(socket, call, buy(key, call.post));
    } else if (typeof call.ask === "string" && call.ask.startsWith("shop-")) {
      return later(socket, call, shop.answer(key, call));
    } else if (call.ask === "react" && person.mayPhoto && (call.emoji === "" || REACTIONS.includes(call.emoji))) {
      reply = { ok: react(key, call.post, call.comment, call.emoji) };
    } else if (call.ask === "comment" && person.mayPhoto && isId(call.id) && flat(call.text, COMMENT_TEXT)) {
      const done = comment(key, call.post, call.id, flat(call.text, COMMENT_TEXT));
      reply = { ok: done === true, full: done === "full" };
    } else if (call.ask === "uncomment" && person.mayPhoto) {
      reply = { ok: uncomment(key, call.post, call.comment) };
    } else if (call.ask === "media" && person.mayPhoto && isId(call.media) && Number.isInteger(call.from) && call.from >= 0) {
      const post = everyPost().find((x) => !locked(x, key) && x.media.some((m) => m.id === call.media)), item = post?.media.find((m) => m.id === call.media);
      const told = item ?? data.stories.flatMap((story) => story.media).find((m) => m.id === call.media) ?? shop.mediaFor(key, call.media);
      if (told && call.from < told.size) { reply = { ok: true }; bytes = partOf(told, call.from); if (item && call.from + bytes.length >= item.size) handed(post, key, item.id); }
    } else if (call.ask === "page" && person.mayPhoto) {
      reply = { ok: true, title: data.page.title, text: data.page.text, hasPhoto: Boolean(data.photoType), hasCover: Boolean(data.coverType), supporters: flock.supporters().length };
    } else if (call.ask === "photo" && person.mayPhoto && data.photoType) {
      reply = { ok: true, photoType: data.photoType };
      bytes = readFileSync(photoFile);
    } else if (call.ask === "cover" && person.mayPhoto && data.coverType) {
      reply = { ok: true, photoType: data.coverType };
      bytes = readFileSync(coverFile);
    }
    socket.write(pack({ ...reply, type: "answer", id: call.id }, bytes));
  }

  const heldOf = (person) => [[person?.posts, "post"], [person?.stories, "story"], [person?.shop?.products, "product"]].flatMap(([list, kind]) => (list ?? []).flatMap((post) => post.media.map((m) => ({ m, post, kind }))));
  const isDue = (m) => !m.have && !m.press && !m.asked && !isLarge(m);
  const pressedAt = (m) => (data.pressed[m.id]?.size === m.size ? data.pressed[m.id].at : undefined);
  function theirFiles() {
    return Object.entries(data.people).flatMap(([key, person]) => {
      let room = KEPT_MAX;
      return heldOf(person).map(({ m, post, kind }) => {
        const pressed = pressedAt(m), free = post.bought === true, counted = !free && !pressed && kind !== "story" && !isLarge(m);
        const waits = !pressed && (isLarge(m) || (counted && (m.size > room || (room -= m.size) < 0)));
        return {
          id: m.id, size: m.size, at: pressed ?? post.at, free, waits, have: m.have, press: m.press === true, group: key, again: () => fetchPosts(key),
          rest(press) {
            if (!press) return void delete m.press;
            m.press = true;
            delete m.asked;
            if (isLarge(m)) delete data.pressed[m.id];
            if (m.have) { m.have = false; rmSync(join(keptOf(key), m.id), { force: true }); }
          },
        };
      });
    });
  }
  const keepingNow = () => Object.values(data.people).flatMap(heldOf).reduce((sum, { m, post }) => sum + (m.have && !post.bought ? m.size : 0), 0) + reader.keeping() + share.keeping();
  function makeRoom(except) {
    if (!share) return false;
    const files = [...theirFiles(), ...reader.files(), ...share.files()], fits = fitting(files, data.sharing.kept * GB), due = new Map(), ids = new Set(files.map((file) => file.id));
    let any = false;
    for (const id of Object.keys(data.pressed)) if (!ids.has(id)) { delete data.pressed[id]; any = true; }
    for (const file of files) {
      const press = !fits.has(file);
      if (press === file.press && !(press && file.have)) continue;
      file.rest(press);
      any = true;
      if (!press && file.group !== except) due.set(file.group, file.again);
    }
    for (const again of due.values()) setImmediate(again);
    return any;
  }
  function pressFor({ key, id, shared: hash, size }, on) {
    const own = hash ? null : heldOf(data.people[key]).find(({ m }) => m.id === id && !m.have), at = hash ?? id;
    const file = own ? { size: own.m.size, free: own.post.bought === true } : hash ? share.waiting(hash, size) : reader.waiting(key, id);
    if (!file) throw new Refusal(404, "No such file");
    if (on && !file.free && file.size > data.sharing.kept * GB) throw new Refusal(409, `Larger than your ${data.sharing.kept} GB limit`);
    if (on && hash && !hasRoom(file.size)) throw new Refusal(507, "Not enough space");
    if (on) data.pressed[at] = { at: Date.now(), size: file.size }; else delete data.pressed[at];
    if (own) {
      delete own.m.trouble;
      if (on) own.m.asked ??= randomUUID();
      else { delete own.m.asked; dropPart(key, id); }
    }
    makeRoom();
    if (own && on) fetchPressed(key);
  }
  function tidyKept(key) {
    if (!existsSync(keptOf(key))) return;
    const keep = new Set(heldOf(data.people[key]).flatMap(({ m }) => (m.have ? [m.id] : m.asked ? [`${m.id}.part`] : [])));
    for (const name of readdirSync(keptOf(key))) if (!keep.has(name)) rmSync(join(keptOf(key), name), { force: true });
  }
  const fetching = new Set(), again = new Set();
  const stops = new Map(), retries = new Map();
  async function postsFrom(key) {
    const { visits, owed } = data.people[key], direct = !visits || (owed && isHere(key)) ? await askSite(key, { ask: "posts", stories: !visits, shares: true }) : null;
    if (!visits) return direct;
    const { posts, stories, shares, shops, ...told } = await flock.postsOf(key), listed = new Set(posts.map((post) => post.id));
    return { ...told, ok: true, stories, shares, shops, posts: [...posts, ...(Array.isArray(direct?.posts) ? direct.posts : []).filter((post) => post?.price && !post.locked && !listed.has(post.id))] };
  }
  async function fromFeed(key, id, size, part, opens, stop, told = () => {}) {
    const stalled = new AbortController();
    let had = -1, since = Date.now();
    const timer = setInterval(() => {
      const has = existsSync(part) ? statSync(part).size : 0;
      told(has);
      if (has !== had) { had = has; since = Date.now(); } else if (Date.now() - since > STALLED) stalled.abort();
    }, 1000);
    try { await flock.followed.bring(key, id, size, part, opens, AbortSignal.any([stop, stalled.signal])); }
    catch { if (stop.aborted) throw new Error("stopped"); return false; }
    finally { clearInterval(timer); }
    if (statSync(part).size !== size) return false;
    flock.followed.letGo(key, id);
    return true;
  }
  async function bringShared(key, m, part, wanted) {
    const id = sharedFile(m.hash), stop = new AbortController(), told = (got) => { if (!wanted()) stop.abort(); else if (isLarge(m)) showShare({ id: m.hash, size: m.size }, got); };
    if (byVisits(data.people[key])) return flock.followed.file(key, id) && fromFeed(key, id, m.size, part, null, stop.signal, told);
    if (!isHere(key)) return false;
    let got = existsSync(part) ? statSync(part).size : 0;
    if (got > m.size) { truncateSync(part); got = 0; }
    if (!got) writeFileSync(part, "", { mode: 0o600 });
    while (got < m.size) {
      told(got);
      const sent = await askSite(key, { ask: "shared", hash: m.hash, from: got });
      if (!wanted() || !sent.ok || sent.bytes.length !== Math.min(CHUNK, m.size - got)) return false;
      appendFileSync(part, sent.bytes); got += sent.bytes.length;
    }
    return true;
  }
  async function bring(key, m, part, now, stop) {
    const person = data.people[key], post = person.posts.find((x) => x.media.includes(m));
    if (reader.lend(key, m, part)) return true;
    if (byVisits(person) && flock.followed.file(key, m.id)) return fromFeed(key, m.id, m.size, part, post?.price && person.keys?.[post.id], stop);
    if (!isHere(key)) return false;
    writeFileSync(part, "", { mode: 0o600 });
    for (let got = 0; got < m.size; ) {
      const sent = await askSite(key, { ask: "media", media: m.id, from: got });
      if (data.people[key]?.posts !== now) throw new Error("stopped");
      if (!sent.ok || sent.bytes.length !== Math.min(CHUNK, m.size - got)) return false;
      appendFileSync(part, sent.bytes); got += sent.bytes.length;
    }
    return true;
  }
  const without = (media, others) => media.filter((m) => !others.some((x) => x.id === m.id));
  async function fetchPosts(key) {
    if (byVisits(data.people[key]) ? !flock.readable(key) : !isHere(key) || !data.people[key]?.shares) return;
    if (fetching.has(key)) { again.add(key); return void stops.get(key)?.abort(); }
    fetching.add(key);
    clearTimeout(retries.get(key));
    const stop = new AbortController();
    if (byVisits(data.people[key])) stops.set(key, stop);
    try {
      const { ok, posts, stories, shares, shop: sells, shops = [sells], ...news } = await postsFrom(key);
      const person = data.people[key], reads = holding.reads(person);
      if (!ok || !Array.isArray(posts) || !person || stop.signal.aborted) return;
      reader.learn(key, news);
      const passes = share.fromPosts(key, posts.slice(0, POSTS_SENT));
      const had = new Map(heldOf(person).map(({ m }) => [m.id, m]));
      const listed = new Set(), sent = [posts.filter((post) => post?.subscribers !== true), reads ? posts.filter((post) => post?.subscribers === true) : []].flatMap((some) => some.slice(0, POSTS_SENT)).map(tidyPost).filter((post) => post && !listed.has(post.id) && listed.add(post.id)), mine = new Map((person.posts ?? []).filter((post) => post.bought).map((post) => [post.id, post]));
      const now = [...[...mine.values()].filter((post) => !listed.has(post.id)), ...sent.map((post) => {
        const held = mine.get(post.id);
        if (held && post.locked) return held;
        if (held?.media.every((m) => m.have)) return { ...held, media: [...held.media, ...without(post.media, held.media)].slice(0, MEDIA_EACH), likes: post.likes, liked: post.liked, comments: post.comments };
        if (held) return { ...post, bought: true, media: [...without(held.media.filter((m) => m.have), post.media), ...post.media].slice(0, MEDIA_EACH) };
        return !post.locked && person.unlocks?.[post.id] ? { ...post, bought: true } : post;
      })].map((post) => share.marked(post, passes)).sort((a, b) => b.at - a.at);
      const once = new Set();
      for (const post of [...now].sort((a, b) => Boolean(b.bought) - Boolean(a.bought))) post.media = post.media.filter((m) => !once.has(m.id) && once.add(m.id));
      const before = new Map((person.stories ?? []).map((story) => [story.id, story.at])), told = new Set();
      let space = STORIES_BYTES;
      const live = (Array.isArray(stories) ? stories : []).slice(0, STORIES_MAX).map(tidyStory).filter((story) => story && !told.has(story.id) && told.add(story.id)).map((story) => ({ ...story, at: Math.min(story.at, before.get(story.id) ?? Infinity) }))
        .filter((story) => story.at + storyLasts > Date.now() && story.media.every((m) => !once.has(m.id) && once.add(m.id) && (isLarge(m) || (space -= m.size) >= 0))).sort((a, b) => a.at - b.at);
      const [first] = shops.filter(Boolean), goods = first ? tidyShop({ ...first, products: shops.flatMap((one) => (Array.isArray(one?.products) ? one.products : [])).filter((one) => one?.who !== "subscribers" || reads) }, shopTools) : null;
      for (const product of goods?.products ?? []) product.media = product.media.filter((m) => !once.has(m.id) && once.add(m.id));
      const files = () => [...live, ...now, ...(goods?.products ?? [])].flatMap((post) => post.media);
      for (const m of files()) {
        const old = had.get(m.id);
        m.have = old?.size === m.size && old.have === true;
        if (old?.size === m.size && old !== m) for (const mark of ["press", "asked", "trouble"]) if (old[mark]) m[mark] = old[mark];
      }
      const about = () => JSON.stringify([person.posts, person.stories, person.rev, person.whole, person.shop ?? null]), earlier = about();
      Object.assign(person, { rev: undefined, ...tidyRev(news), whole: news.whole !== false });
      person.posts = now;
      person.stories = live;
      if (goods) person.shop = goods; else delete person.shop;
      if (makeRoom(key) || earlier !== about()) { save(); show(); }
      share.take(key, shares);
      share.bringAll();
      mkdirSync(keptOf(key), { recursive: true, mode: 0o700 });
      tidyKept(key);
      for (const m of files()) {
        if (!isDue(m)) continue;
        const part = join(keptOf(key), `${m.id}.part`);
        try {
          if (!hasRoom(m.size)) continue;
          if (!(await bring(key, m, part, now, stop.signal)) || person.posts !== now || m.press) continue;
          renameSync(part, join(keptOf(key), m.id));
        } finally { rmSync(part, { force: true }); }
        m.have = true;
        save(); show();
      }
      tidyKept(key);
      if (person.visits && person.posts === now && files().some(isDue)) retries.set(key, setTimeout(fetchPosts, TRY_AGAIN, key).unref());
    } catch {} finally { fetching.delete(key); stops.delete(key); if (again.delete(key)) fetchPosts(key); fetchPressed(key); }
  }
  const pressing = new Map();
  function dropPart(key, id) {
    if (pressing.get(key)?.id === id) pressing.get(key).stop.abort();
    rmSync(join(keptOf(key), `${id}.part`), { force: true });
    shares.delete(id);
    flock.followed.letGo(key, id);
  }
  async function bringPressed(key, { m, post }, part, stop, told) {
    const person = data.people[key], feed = byVisits(person) && flock.followed.file(key, m.id);
    let got = existsSync(part) ? statSync(part).size : 0;
    if (got > m.size) { truncateSync(part); got = 0; }
    if (!hasRoom((m.size - got) * (feed ? 2 : 1))) throw Object.assign(new Error("full"), { code: "ENOSPC" });
    if (reader.lend(key, m, part)) return true;
    if (feed) return fromFeed(key, m.id, m.size, part, post.price && person.keys?.[post.id], stop, told);
    if (!isHere(key)) return false;
    if (!got) writeFileSync(part, "", { mode: 0o600 });
    while (got < m.size) {
      told(got);
      const sent = await askSite(key, { ask: "media", media: m.id, from: got });
      if (stop.aborted || !sent.ok || sent.bytes.length !== Math.min(CHUNK, m.size - got)) return false;
      appendFileSync(part, sent.bytes); got += sent.bytes.length;
    }
    return true;
  }
  async function fetchPressed(key) {
    const next = () => heldOf(data.people[key]).find(({ m }) => m.asked && !m.have);
    if (stopped || pressing.has(key) || !next()) return;
    if (!isHere(key) && data.people[key].visits) flock.visit(key);
    if (!(byVisits(data.people[key]) ? flock.readable(key) : isHere(key))) return;
    let later = false;
    try {
      mkdirSync(keptOf(key), { recursive: true, mode: 0o700 });
      for (let one; !later && !stopped && (one = next()); ) {
        const { id, size, asked } = one.m, part = join(keptOf(key), `${id}.part`), stop = new AbortController();
        const still = () => heldOf(data.people[key]).find(({ m }) => m.id === id && m.asked === asked)?.m;
        const told = (got) => { if (still()) showShare({ id, size }, got); else stop.abort(); };
        pressing.set(key, { id, stop });
        let whole = false, full = false;
        try { whole = await bringPressed(key, one, part, stop.signal, told); } catch (e) { full = e.code === "ENOSPC"; }
        const m = still();
        if (m && whole) { renameSync(part, join(keptOf(key), id)); m.have = true; delete m.asked; }
        else if (m && !full) later = true;
        else {
          if (m) { delete m.asked; delete data.pressed[id]; Object.assign(m, { press: true, trouble: "Not enough space" }); }
          dropPart(key, id);
        }
        shares.delete(id);
        save(); show();
      }
    } catch {} finally { pressing.delete(key); }
    if (later) setTimeout(fetchPressed, TRY_AGAIN, key).unref();
  }
  const saying = new Set();
  let shareShown = 0;
  function showShare(media, got) {
    const share = Math.floor((got / media.size) * 100);
    if (shares.get(media.id) === share || (shares.has(media.id) && Date.now() - shareShown < 500)) return;
    shares.set(media.id, share);
    shareShown = Date.now();
    show();
  }
  async function fetchSaid(key, pressed = false) {
    if (pressed && !isHere(key)) return void flock.visit(key);
    const lane = `${key} ${pressed}`;
    if (saying.has(lane) || !isHere(key)) return;
    saying.add(lane);
    const next = () => data.people[key]?.messages.find((x) => !x.mine && x.media && !x.media.have && !x.media.gone && (pressed ? x.media.asked : comesAlone(x.media) && !x.media.asked && !x.media.press))?.media;
    try {
      mkdirSync(saidOf(key), { recursive: true, mode: 0o700 });
      for (let m; isHere(key) && (m = next()); ) {
        const { asked } = m, part = partFile(key, m), whole = join(saidOf(key), m.id);
        const held = data.people[key].messages.reduce((sum, x) => sum + (!x.mine && x.media?.have && !x.media.press && comesAlone(x.media) ? x.media.size : 0), 0);
        let got = existsSync(part) ? statSync(part).size : 0;
        if (got > m.size) { truncateSync(part); got = 0; }
        try {
          if (existsSync(whole)) throw new Error("full");
          if (!hasRoom(m.size - got)) throw Object.assign(new Error("full"), { code: "ENOSPC" });
          if (!pressed && held + m.size > keptMax) { m.press = true; save(); show(); continue; }
          if (!got) writeFileSync(part, "", { mode: 0o600 });
          while (got < m.size) {
            if (pressed) showShare(m, got);
            const sent = await askSite(key, { ask: "said", media: m.id, from: got });
            if (!data.people[key]?.messages.some((x) => x.media === m)) throw new Error("deleted");
            if (m.asked !== asked) break;
            if (!sent.ok || sent.bytes.length !== Math.min(CHUNK, m.size - got)) throw new Error("gone");
            appendFileSync(part, sent.bytes); got += sent.bytes.length;
          }
          if (m.asked !== asked) continue;
          renameSync(part, whole);
          m.have = true;
          delete m.asked;
        } catch (e) {
          if (e instanceof Refusal) throw e;
          if (e.code === "ENOSPC") { delete m.asked; Object.assign(m, { press: true, trouble: "Not enough space" }); }
          else { m.gone = true; rmSync(part, { force: true }); }
        }
        shares.delete(m.id);
        save(); show();
        noteSeen(key);
      }
    } catch { if (isHere(key)) setTimeout(() => fetchSaid(key, pressed), 5000).unref(); } finally { saying.delete(lane); }
  }
  const tellGroups = (key) => {
    if (!isHere(key)) return;
    const groups = Object.entries(data.groups).filter(([, g]) => g.members.includes(key)).map(([id, g]) => ({ id, name: g.name, names: g.members.filter((k) => k !== key).map(nameIn), ...(g.photoId && { photo: g.photoId }) }));
    callSite(key, { ask: "groups", groups }).then(() => pushGroups(key)).catch(() => {});
  };
  function keepOwed(g) {
    for (const m of g.messages) {
      m.left = m.left.filter((key) => g.members.includes(key));
      m.to = m.to.filter((key) => g.members.includes(key));
      if (m.owe) m.owe = m.owe.filter((key) => g.members.includes(key));
    }
  }
  const waitingIn = (groups, key, test) => Object.entries(groups).flatMap(([id, g]) => (test(g) ? g.messages.filter((m) => (m.left ? m.left.includes(key) : m.waiting)).slice(0, 1).map((m) => [id, m]) : []))[0];
  const pushing = new Set(), posting = new Set(), repush = new Set(), repost = new Set();
  async function pushGroups(key) {
    if (pushing.has(key)) return void repush.add(key);
    pushing.add(key);
    try {
      for (let next; isHere(key) && (next = waitingIn(data.groups, key, (g) => g.members.includes(key))); ) {
        const [id, m] = next;
        if (!(await callSite(key, { ask: "group-say", group: id, message: { id: m.id, stamp: m.stamp, name: nameIn(m.by), host: m.by === "me", text: m.text, ...(m.re && { re: m.re.id }) } })).ok) break;
        m.left = m.left.filter((k) => k !== key);
        save();
      }
      for (const [id, g] of Object.entries(data.groups)) for (const m of g.messages.filter((x) => x.owe?.includes(key) && !x.left.includes(key))) {
        const now = m.changed;
        if (!isHere(key)) return;
        if (!(await callSite(key, { ask: "group-fix", group: id, message: m.id, stamp: m.stamp, own: m.by === key, ...changeOf(m) })).ok) continue;
        if (m.changed === now) m.owe = m.owe.filter((k) => k !== key);
        save();
      }
    } catch {} finally { pushing.delete(key); if (repush.delete(key)) pushGroups(key); }
  }
  async function sendGroups(key) {
    for (const [at, gone] of Object.entries(data.left)) if (gone.host === key && isHere(key)) callSite(key, { ask: "group-leave", group: gone.id }).then((r) => { if (r.ok) { delete data.left[at]; save(); } }).catch(() => {});
    if (!isHere(key)) return void flock.visit(key);
    if (posting.has(key)) return void repost.add(key);
    posting.add(key);
    try {
      for (let next; isHere(key) && (next = waitingIn(data.joined, key, (g) => g.host === key)); ) {
        const [at, m] = next;
        if (!m.tried) { m.tried = true; save(); }
        if (!(await callSite(key, { ask: "group-post", group: data.joined[at].id, text: m.text, ...(m.re && { re: m.re.id }) }, m.id)).ok) break;
        delete m.waiting; delete m.tried;
        save(); show();
      }
      for (const g of Object.values(data.joined).filter((x) => x.host === key)) for (const m of g.messages.filter((x) => x.changed && !x.waiting)) if (isHere(key)) await sendChange(m, () => callSite(key, { ask: "group-revise", group: g.id, message: m.id, ...changeOf(m) }));
    } catch {} finally { posting.delete(key); if (repost.delete(key)) sendGroups(key); }
  }
  function groupChange(id, m, text) {
    const g = data.groups[id];
    change(m, text);
    m.changed = randomUUID();
    if (m.gone) m.left = [];
    m.owe = g.members.filter((k) => m.to.includes(k) || (m.gone && k === m.by));
    save(); show();
    g.members.forEach(pushGroups);
  }
  function groupSay(id, by, messageId, text, re) {
    const g = data.groups[id];
    g.messages.push({ id: messageId, stamp: randomUUID(), by, text, at: Date.now(), left: g.members.filter((k) => k !== by), to: g.members.filter((k) => k !== by), ...(isMessageId(re) && { re: { id: re } }) });
    g.messages = g.messages.slice(-GROUP_KEPT);
    save(); show();
    g.members.forEach(pushGroups);
  }
  function postsFor(key, shares) {
    const list = [];
    let room = POSTS_BYTES;
    const bought = everyPost().filter((post) => post.sold?.[key]).sort((a, b) => Boolean(a.got?.[key]) - Boolean(b.got?.[key]) || b.sold[key] - a.sold[key]).slice(0, BOUGHT_FIRST);
    for (const post of [...new Set([...bought, ...data.posts.filter((post) => !post.subscribers)])].slice(0, POSTS_SENT).concat(joined.reads(key) ? data.posts.filter((post) => post.subscribers).slice(0, POSTS_SENT) : [])) {
      const one = shown(post, key), all = one.comments ?? [];
      if (!shares) delete one.share;
      if (!one.locked) one.comments = [];
      if ((room -= Buffer.byteLength(JSON.stringify(one))) < 0) break;
      list.push([one, all]);
    }
    for (const [one, all] of list) for (let i = all.length - 1; i >= 0 && (room -= Buffer.byteLength(JSON.stringify(all[i])) + 1) >= 0; i--) one.comments.unshift(all[i]);
    for (const [one] of list) if (one.price && !one.locked && !one.media.length) delivered(everyPost().find((post) => post.id === one.id), key);
    return list.map(([one]) => one);
  }
  const postsNow = (key, shares) => { const posts = postsFor(key, shares), sent = new Set(posts.map((post) => post.id)); return { ...aboutMe(), whole: data.posts.every((post) => sent.has(post.id) || (post.subscribers && !joined.reads(key))), posts, ...(shop.forPerson(key) && { shop: shop.forPerson(key) }) }; };
  const changed = () => { save(); show(); tellNews(); return true; };
  function react(who, postId, commentId, emoji) {
    const post = data.posts.find((x) => x.id === postId), on = commentId ? post?.comments?.find((c) => c.id === commentId) : post;
    if (!on || locked(post, who)) return false;
    on.likes ??= {};
    if (emoji) on.likes[who] = emoji; else delete on.likes[who];
    return changed();
  }
  function comment(who, postId, id, text) {
    const post = data.posts.find((x) => x.id === postId);
    if (!post || locked(post, who)) return false;
    post.comments ??= [];
    if (post.comments.some((c) => c.id === id)) return true;
    if (post.comments.length >= COMMENTS_MAX || (who !== "me" && post.comments.filter((c) => c.by === who).length >= COMMENTS_EACH)) return "full";
    post.comments.push({ id, by: who, text, at: Date.now() });
    return changed();
  }
  function uncomment(who, postId, id) {
    const post = data.posts.find((x) => x.id === postId), at = post?.comments?.findIndex((c) => c.id === id && (who === "me" || c.by === who)) ?? -1;
    if (at < 0) return false;
    post.comments.splice(at, 1);
    return changed();
  }
  const tellNews = () => {
    flock.write();
    for (const [key, person] of Object.entries(data.people)) if (person.mayPhoto && isHere(key)) callSite(key, { ask: "news" }).catch(() => {});
  };

  const selling = new Map(), queues = new Map();
  let removing = false;
  const everyPost = () => [...data.posts, ...data.owed];
  function settleOwed() {
    const done = data.owed.filter((post) => !Object.values(post.sales ?? {}).some((sale) => sale.link) && Object.keys(post.sold ?? {}).every((key) => post.got?.[key] || !(data.people[key] || flock.book.has(key))));
    if (!done.length) return;
    data.owed = data.owed.filter((post) => !done.includes(post));
    for (const m of done.flatMap((post) => post.media)) rmSync(join(mediaDir, m.id), { force: true });
    save();
  }
  function handed(post, key, id) {
    if (!post.sold?.[key] || post.got?.[key]) return;
    const taken = new Set([...(post.taken?.[key] ?? []), id]);
    if (post.media.every((m) => taken.has(m.id))) return delivered(post, key);
    (post.taken ??= {})[key] = [...taken];
    save();
  }
  function delivered(post, key) {
    if (!post.sold?.[key] || post.got?.[key]) return;
    (post.got ??= {})[key] = Date.now();
    delete post.taken?.[key];
    save();
    settleOwed();
  }
  function sold(post, key) {
    (post.sold ??= {})[key] = Date.now();
    delete post.sales[key];
    save(); show();
    if (isHere(key)) callSite(key, { ask: "news" }).catch(() => {});
  }
  const postSale = (post, key, sale) => ({ at: `${post.id}:${key}`, key, sale, held: () => post.sales?.[key] === sale, drop: () => { delete post.sales?.[key]; }, paid: () => sold(post, key) });
  async function looked(pay, { sale, held, paid: settle }) {
    const paid = await stripe.paid(pay.key, sale.link);
    sale.looked = Date.now();
    if (pay.trouble) { delete pay.trouble; show(); }
    if (!paid) return false;
    if (held()) settle(paid);
    return true;
  }
  function inTurn(at, key, run) {
    if (!selling.has(at)) {
      const mine = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(run);
      queues.set(key, mine);
      selling.set(at, mine.finally(() => { selling.delete(at); if (queues.get(key) === mine) queues.delete(key); }));
    }
    return selling.get(at);
  }
  const buy = (key, id) => inTurn(`${id}:${key}`, key, () => sell(key, id));
  async function sell(key, id) {
    const post = data.posts.find((x) => x.id === id), pay = data.pay;
    if (!post?.price || !mayRead(key)) return { ok: false };
    if (!locked(post, key)) return { ok: true, paid: true };
    if (!pay || removing) return { ok: false, closed: true };
    const sale = ((post.sales ??= {})[key] ??= { once: randomUUID(), at: Date.now() });
    if (sale.link && !sale.off && Date.now() - (sale.looked ?? 0) < SALE_LOOK) return { ok: true, url: sale.url };
    try {
      if (sale.link) {
        if (await looked(pay, postSale(post, key, sale))) return { ok: true, paid: true };
        if (sale.off) { await stripe.turn(pay.key, sale.link, true); sale.off = 0; }
      } else {
        const made = await stripe.link(pay.key, { ...post.price, title: post.title }, sale.once);
        Object.assign(sale, { link: made.id, url: made.url, looked: Date.now() });
      }
      sale.at = Date.now();
      delete pay.trouble;
    } catch (e) {
      if (e.status && post.sales?.[key] === sale && (!sale.link || GONE_FROM_STRIPE.includes(e.status))) delete post.sales[key];
      if (KEY_REFUSED.includes(e.status)) pay.trouble = e.message;
      save(); show();
      return { ok: false, closed: true };
    }
    const still = data.posts.includes(post) && mayRead(key) && data.pay === pay;
    if (!still) sale.at = Date.now() - SALE_OPEN;
    save(); show();
    return still ? { ok: true, url: sale.url } : { ok: false, closed: true };
  }
  const stopSale = (sale) => { sale.at = Math.min(sale.at, Date.now() - SALE_OPEN); };
  const stopSales = (key) => { for (const post of data.posts) if (post.sales?.[key]) stopSale(post.sales[key]); taken.stop(key); joined.stop(key); };
  async function closeSale(pay, item) {
    const { sale } = item;
    if (!sale.off) { await stripe.turn(pay.key, sale.link, false); sale.off = Date.now(); }
    return looked(pay, item);
  }
  const taken = takeTips({ data, stripe, inTurn, isClosed: () => removing, stop: stopSale, mayRead, personOf: (key) => data.people[key] ?? data.blocked[key] ?? flock.hold(key), save, show, refused: (pay, e) => { if (KEY_REFUSED.includes(e.status)) pay.trouble = e.message; }, tell: (key, tip) => { if (isHere(key)) callSite(key, { ask: "tipped", tip }).catch(() => {}); } });
  const given = giveTips({ data, askThem: callSite, show });
  const tellSubscribers = (keys) => { flock.write(); for (const key of keys) if (isHere(key)) callSite(key, { ask: "news" }).catch(() => {}); };
  const joined = takeSubscriptions({ data, stripe, inTurn, isClosed: () => removing || stopped, stop: stopSale, close: { look: (...sale) => looked(...sale), off: (...sale) => closeSale(...sale) }, mayRead, save, show, told: hello, opened: tellSubscribers,
    refused: (pay, e) => { if (KEY_REFUSED.includes(e.status)) pay.trouble = e.message; }, ended(keys) { if (keys.some((key) => flock.book.has(key))) flock.renew(["subscribers"]); tellSubscribers(keys); } });
  const holding = holdSubscriptions({ data, askThem: callSite, show });
  const openSales = () => [...everyPost().flatMap((post) => Object.entries(post.sales ?? {}).map(([key, sale]) => postSale(post, key, sale))), ...taken.open(), ...joined.open()].sort((a, b) => b.sale.at - a.sale.at);
  let watching = false;
  async function watchSales() {
    if (watching || removing || !data.pay) return;
    watching = true;
    const pay = data.pay, newest = new Map();
    try {
      for (const item of openSales()) {
        const { at, key, sale, held, drop } = item, now = Date.now(), age = now - sale.at, rank = newest.get(key) ?? 0, closes = age >= SALE_OPEN && !sale.off;
        newest.set(key, rank + 1);
        if (data.pay !== pay || removing) return;
        if (!held() || selling.has(at) || (!closes && now - (sale.looked ?? 0) < (now - Math.max(sale.at, sale.off || 0) < SALE_FRESH && rank < SALES_QUICK ? SALE_LOOK - 500 : SALE_SLOW))) continue;
        if (!sale.link) { if (age >= SALE_OPEN) drop(); continue; }
        try {
          const paid = closes ? await closeSale(pay, item) : await looked(pay, item);
          if (!paid && sale.off && Date.now() - sale.off >= SALE_ENDS && held() && !selling.has(at)) drop();
        } catch (e) {
          if (GONE_FROM_STRIPE.includes(e.status)) drop();
          else if (e.status > 429) sale.looked = Date.now();
          else throw e;
        }
        save();
      }
    } catch (e) { if (KEY_REFUSED.includes(e.status) && data.pay === pay && pay.trouble !== e.message) { pay.trouble = e.message; save(); show(); } }
    finally { watching = false; settleOwed(); }
  }
  async function removeKey() {
    const pay = data.pay;
    if (!pay || removing) return;
    removing = true;
    try {
      await closeSales(pay);
      data.pay = null;
    } finally { removing = false; save(); settleOwed(); }
  }
  async function closeSales(pay) {
    let refused = 0;
    await Promise.allSettled([...selling.values()]);
    const ends = await Promise.allSettled(openSales().filter(({ sale }) => sale.link).map((item) => closeSale(pay, item).catch((e) => { if (GONE_FROM_STRIPE.includes(e.status)) item.drop(); else if (!KEY_REFUSED.includes(e.status)) throw e; else refused++; })));
    const failed = ends.find((end) => end.status === "rejected");
    if (failed) throw new Refusal(502, "Stripe didn't answer. Try again.");
    return refused;
  }
  async function leave({ name, keep, keepNames, done }) {
    if (name !== (data.name || "Moonlight")) throw new Refusal(400, "Type your name to delete Moonlight");
    if (removing || away) throw new Refusal(409, "Still deleting. Wait a moment.");
    const stays = keep === true && keepNames === true, told = new Set(Array.isArray(done) ? done : []);
    const settled = (left) => { if (left.some((one) => !told.has(one.text))) throw new Refusal(409, "Do these first", { left }); };
    const mine = [...Object.values(data.people), ...Object.values(data.blocked)].filter((person) => person.subscription && person.subscription.state !== "ending").map(leftOf.mine);
    const sites = async () => (await askCloud(web.refusedSites(stays))).map(leftOf.site);
    removing = true;
    try {
      settled([...mine, ...shop.unsent(), ...(await sites())]);
      await shop.end();
      settled(shop.unsent());
      try {
        const links = data.pay ? await closeSales(data.pay) : 0, running = await joined.endAll();
        settled([...mine, ...(running ? [leftOf.subscribers(running)] : []), ...(links ? [leftOf.links()] : [])]);
      } catch (e) { throw e instanceof StripeTrouble ? new Refusal(502, "Stripe didn't answer. Try again.") : e; }
      if (shop.database()) await askCloud(web.dropDatabase(shop.database())).catch((e) => { if (!told.has(leftOf.database().text)) throw e.status === 400 ? new Refusal(409, "Do these first", { left: [leftOf.database()] }) : e; });
      shop.closed();
      await askCloud(web.endAll({ keepNames: stays, known: (site) => told.has(leftOf.site(site).text) })).catch(async (e) => { settled([...mine, ...(await sites())]); throw e; });
      Object.assign(data, { phones: [], phonesOn: false, passphrase: null });
      save();
    } catch (e) { removing = false; save(); show(); throw e; }
    away = true;
    await quieten();
    const next = among?.next();
    try { return { type: "application/json", bytes: JSON.stringify({ ...(next ? { next } : { root }), ...putAway(folder, keep === true, pagesIn, Boolean(next)) }) }; }
    catch (e) { throw new Refusal(507, e.code === "ENOSPC" ? "Not enough space for the copy. Your messages are still here. Start Moonlight again." : `Some files couldn't be deleted. Delete ${folder} yourself.`); }
    finally { setTimeout(() => { closePage(); gone(); }, 500); }
  }
  const salesTimer = setInterval(watchSales, SALE_LOOK);
  salesTimer.unref();
  const renewalsTimer = setInterval(() => joined.watch().catch(() => {}), SALE_LOOK);
  renewalsTimer.unref();

  async function theirPhoto(key, ask = "photo") {
    const { ok, photoType, bytes } = await askSite(key, { ask });
    if (!ok || !PHOTO_TYPES.includes(photoType) || !bytes.length || bytes.length > PHOTO_MAX) throw new Refusal(403, "They aren't sharing a photo with you");
    return { type: photoType, bytes };
  }

  async function owner(action, body, type, phone) {
    if (action === "photo" || action === "cover") {
      if (!PHOTO_TYPES.includes(type) || !body.length || body.length > PHOTO_MAX) throw new Refusal(400, "Choose a JPEG, PNG or WebP of up to 1 MB");
      writeFileSync(action === "photo" ? photoFile : coverFile, body, { mode: 0o600 });
      data[action === "photo" ? "photoType" : "coverType"] = type;
      data[action === "photo" ? "photoId" : "coverId"] = randomBytes(6).toString("base64url");
      if (action === "photo") helloAll();
    } else if (action.startsWith("username-")) {
      const given = await names.act(action, JSON.parse(body.toString() || "{}"), { follow: reader.follow, askCloud }), held = data.username.held[0];
      if (given) { save(); show(); return given.bytes ? given : { type: "application/json", bytes: JSON.stringify(given) }; }
      if (["username-reserve", "username-give-up"].includes(action) && held?.live) tellPage();
    } else if (action.startsWith("group-photo/")) {
      const id = action.slice(12), g = Object.hasOwn(data.groups, id) && data.groups[id];
      if (!g) throw new Refusal(404, "That group has gone");
      if (!PHOTO_TYPES.includes(type) || !body.length || body.length > PHOTO_MAX) throw new Refusal(400, "Choose a JPEG, PNG or WebP of up to 1 MB");
      writeFileSync(groupFile(id), body, { mode: 0o600 });
      Object.assign(g, { photoId: randomBytes(6).toString("base64url"), photoType: type });
      save(); show();
      g.members.forEach(tellGroups);
      return { type: "application/json", bytes: '{"ok":true}' };
    } else if (action === "call-audio" || action === "call-video") {
      const line = calling?.state === "on" && online?.lines.get(calling.key);
      if (line && body.length && !(action === "call-video" && line.full) && !line.socket.write(pack({ type: "media", kind: action === "call-audio" ? 1 : 2 }, body)) && !line.full) {
        line.full = true;
        line.socket.once("drain", () => { line.full = false; });
      }
      return { type: "application/json", bytes: '{"ok":true}' };
    } else {
      const ask = JSON.parse(body.toString() || "{}");
      if (shop.owns(action)) return await shop.act(action, ask);
      if (action === "my-photo" || action === "my-cover") {
        const kind = data[action === "my-photo" ? "photoType" : "coverType"];
        if (!kind) throw new Refusal(404, "No photo yet");
        return { type: kind, bytes: readFileSync(action === "my-photo" ? photoFile : coverFile) };
      }
      if (action === "group-face") {
        const mine = Object.hasOwn(data.groups, ask.group), g = mine ? data.groups[ask.group] : Object.hasOwn(data.joined, ask.group) && data.joined[ask.group], kind = mine ? g.photoType : g?.faceId && g.faceType;
        if (!kind) throw new Refusal(404, "No picture");
        return { type: kind, bytes: readFileSync(mine ? groupFile(ask.group) : faceOf(ask.group)) };
      }
      if (action === "their-face" && !data.people[ask.key]?.faceId) {
        const face = reader.face(ask.key);
        if (face) return face;
      }
      if (action === "site-follow") return { type: "application/json", bytes: JSON.stringify(await reader.follow(ask.address)) };
      if (action === "file-open") {
        const m = data.people[ask.key]?.messages.find((x) => x.media?.id === ask.id && !x.once && (x.mine || x.media.have));
        if (!m) throw new Refusal(404, "No such file");
        return { type: "application/json", bytes: JSON.stringify({ url: saveLink(join(m.mine ? mediaDir : saidOf(ask.key), m.media.id), m.media) }) };
      }
      if (action === "once-open") {
        const m = data.people[ask.key]?.messages.find((x) => !x.mine && x.id === ask.id && x.once && !x.opened && x.media?.have);
        if (!m) throw new Refusal(404, "Already opened");
        const { type } = m.media, from = join(saidOf(ask.key), m.media.id), large = isLarge(m.media), bytes = large ? null : readFileSync(from);
        if (large) renameSync(from, from + SEEN);
        dropFile(ask.key, m);
        Object.assign(m, { opened: true, text: "" });
        delete m.media;
        save();
        noteSeen(ask.key, m);
        show();
        if (large) return { type: "application/json", bytes: JSON.stringify({ url: filmLink({ type, from: from + SEEN }, phone, true) }) };
        return { type, bytes };
      }
      if (action === "media-link") return { type: "application/json", bytes: JSON.stringify({ url: filmLink(fileAt(ask), phone) }) };
      if (action === "once-close") { const id = clip(ask.url, 100).slice(6); if (films.get(id)?.once) endFilm(id); return { type: "application/json", bytes: '{"ok":true}' }; }
      if (action === "media-get") { const { type, from, bytes } = fileAt(ask); return { type, bytes: bytes ?? readFileSync(from) }; }
      if (action === "post-create") {
        const ids = Array.isArray(ask.media) ? ask.media : [];
        if (ids.length > MEDIA_EACH) throw new Refusal(400, `A post holds up to ${MEDIA_EACH} photos or videos`);
        if (new Set(ids).size < ids.length || !ids.every((id) => uploaded.has(id))) throw new Refusal(400, "Add your photos and videos again");
        const media = ids.map((id) => uploaded.get(id)), text = clip(ask.text, POST_TEXT);
        if (!media.every((m) => MEDIA_TYPES.includes(m.type))) throw new Refusal(400, "Use a JPEG, PNG or WebP photo, or an MP4 video");
        if (media.some(isLarge) && !hasRoom(media.reduce((sum, m) => sum + m.size, 0))) throw new Refusal(507, "Not enough space");
        if (!text && !media.length) throw new Refusal(400, "Write something or add a photo or video");
        const asked = ask.price !== undefined && ask.price !== null, title = flat(ask.title, TITLE), price = asked && data.pay ? tidyPrice({ amount: ask.price, currency: data.pay.currency }) : null;
        if (asked && !data.pay) throw new Refusal(400, "Add your Stripe key in Settings first");
        if (asked && !price) throw new Refusal(400, `Set a price from ${(CURRENCIES[data.pay.currency] / 100).toFixed(2)} to ${PRICE_MAX / 100}`);
        if (asked && !title) throw new Refusal(400, "Give it a title");
        if (ask.subscribers === true && ask.public === true) throw new Refusal(400, "Choose subscribers or public");
        if (ask.subscribers === true && asked) throw new Refusal(400, "Choose subscribers or a price");
        if (ask.subscribers === true && !joined.canPost()) throw new Refusal(400, "Turn on subscriptions in Settings first");
        if (ask.public === true && tooLarge({ price, media })) throw new Refusal(400, "Public takes a photo or video of up to 25 MB");
        for (const m of media) uploaded.delete(m.id);
        const post = { id: randomUUID(), rev: newest({ subscribers: ask.subscribers === true }), at: Date.now(), text, media, ...(ask.subscribers === true && { subscribers: true }), ...(price && { price, title, preview: media.length ? tidyPreview(ask.preview) : null }), ...(ask.public === true && { public: true }) };
        if (ask.share === true) await share.allow(post, true);
        if (ask.share !== undefined && !post.subscribers) share.choose(ask.share === true);
        data.posts.unshift(post);
        tellNews();
      } else if (action === "story-create") {
        const media = uploaded.get(ask.media), text = clip(ask.text, STORY_TEXT);
        if (media && !MEDIA_TYPES.includes(media.type)) throw new Refusal(400, "Use a JPEG, PNG or WebP photo, or an MP4 video");
        if (media && isLarge(media) && !hasRoom(media.size)) throw new Refusal(507, "Not enough space");
        if (!text && !media) throw new Refusal(400, "Write something or add a photo or video");
        if (data.stories.length >= STORIES_MAX) throw new Refusal(400, `Up to ${STORIES_MAX} stories at a time`);
        if (media) uploaded.delete(media.id);
        data.stories.push({ id: randomUUID(), at: Date.now(), text, media: media ? [media] : [] });
        tellNews();
      } else if (action === "story-delete") {
        const story = data.stories.find((x) => x.id === ask.id);
        if (!story) throw new Refusal(404, "That story has gone");
        data.stories = data.stories.filter((x) => x !== story);
        dropStory(story);
        tellNews();
      } else if (action === "post-edit") {
        const post = data.posts.find((x) => x.id === ask.id), text = clip(ask.text, POST_TEXT), title = flat(ask.title, TITLE);
        if (!post) throw new Refusal(404, "That post has gone");
        if (!text && !post.media.length) throw new Refusal(400, "Write something");
        if (post.price && !title) throw new Refusal(400, "Give it a title");
        if (ask.public === true && post.subscribers) throw new Refusal(400, "Choose subscribers or public");
        if (ask.public === true && tooLarge(post)) throw new Refusal(400, "Public takes a photo or video of up to 25 MB");
        const moved = typeof ask.public === "boolean" && ask.public !== (post.public === true), worded = text !== post.text || Boolean(post.price && title !== post.title);
        if (ask.share === true && post.subscribers) throw new Refusal(400, "Posts for subscribers can't be shared");
        if (moved || worded) post.rev = newest(post);
        if (moved) { if (ask.public) post.public = true; else delete post.public; }
        if (worded) Object.assign(post, { text, edited: true, ...(post.price && { title }) });
        if ((await share.allow(post, ask.share === undefined ? share.isLive(post) : ask.share === true)) || moved || worded) tellNews();
      } else if (action === "post-delete") {
        const post = data.posts.find((x) => x.id === ask.id);
        if (!post) throw new Refusal(404, "That post has gone");
        data.posts = data.posts.filter((x) => x !== post);
        newest(post);
        noteGone(data, post);
        Object.values(post.sales ?? {}).forEach(stopSale);
        share.deleted(post);
        data.owed.push(post);
        settleOwed();
        watchSales();
        tellNews();
      } else if (action === "pay-key") {
        const key = clip(ask.key, 300), currency = Object.hasOwn(CURRENCIES, ask.currency) ? ask.currency : null;
        if (!/^rk_(test|live)_[A-Za-z0-9]{10,280}$/.test(key)) throw new Refusal(400, "Use a restricted key. It starts with rk_");
        if (!currency) throw new Refusal(400, "Choose a currency");
        if (data.pay) throw new Refusal(409, "Remove the key you have first");
        try { await stripe.check(key, currency); } catch (e) { throw e instanceof StripeTrouble ? new Refusal(400, e.message) : e; }
        data.pay = { key, currency, test: key.startsWith("rk_test_"), needs: await stripe.needs(key).catch(() => []) };
        joined.watch().catch(() => {});
      } else if (action === "pay-remove") {
        if (shop.isOpen()) throw new Refusal(409, "Close your shop first");
        await removeKey();
        helloAll();
      } else if (action === "moonlight-delete") return await leave(ask);
      else if (action === "pay-monthly") {
        try { await joined.set({ on: ask.on, amount: ask.amount, page: clip(ask.page, 500) }); } catch (e) { throw e instanceof StripeTrouble ? new Refusal(400, e.message) : e; }
        helloAll();
      } else if (action === "tips") {
        if (!data.pay) throw new Refusal(400, "Add your Stripe key in Settings first");
        if (ask.on === true) data.pay.tips = true; else { delete data.pay.tips; taken.stop(); }
        helloAll();
      } else if (action === "web-on") { await askCloud(web.turnOn(ask)); if (web.pageAt()) tellPage(); }
      else if (action === "web-token") await askCloud(web.changeToken(ask));
      else if (action === "web-off") {
        if (shop.isOpen()) throw new Refusal(409, "Close your shop first"); await askCloud(web.turnOff(ask)).finally(() => { save(); show(); web.notice(); }); tellPage(); }
      else if (action === "site-leave") reader.leave(ask.key);
      else if (action === "web-save") {
        try { return { type: "application/json", bytes: JSON.stringify({ folder: saveFolder(drawn("", false, true), pagesIn) }) }; }
        catch (e) { throw new Refusal(507, e.code === "ENOSPC" ? "Not enough space" : "The folder couldn't be saved"); }
      } else if (action === "group-create" || action === "group-members") {
        const members = [...new Set(Array.isArray(ask.members) ? ask.members : [])].filter((key) => Object.hasOwn(data.people, key) && isLinked(data.people[key])), name = flat(ask.name, 40);
        if (!members.length || members.length > GROUP_SIZE || (action === "group-create" && !name)) throw new Refusal(400, "Give a name and choose up to 20 people");
        const id = action === "group-create" ? randomUUID() : ask.group, g = action === "group-create" ? (data.groups[id] = { name, members: [], messages: [] }) : Object.hasOwn(data.groups, id) && data.groups[id];
        if (!g) throw new Refusal(404, "That group has gone");
        const before = g.members;
        g.members = members;
        if (name) g.name = name;
        keepOwed(g);
        save(); show();
        [...new Set([...before, ...members])].forEach(tellGroups);
        return { type: "application/json", bytes: JSON.stringify({ id }) };
      } else if (action === "group-delete" || action === "group-leave" || action === "group-read" || action === "group-message" || action === "group-message-edit" || action === "group-message-delete" || action === "group-photo-remove") {
        const mine = Object.hasOwn(data.groups, ask.group), g = mine ? data.groups[ask.group] : Object.hasOwn(data.joined, ask.group) && data.joined[ask.group], text = clip(ask.text, 2000);
        if (!g || ((action === "group-delete" || action === "group-photo-remove") && !mine) || (action === "group-leave" && mine)) throw new Refusal(404, "That group has gone");
        if (!mine && !isLinked(data.people[g.host]) && (action === "group-message" || action === "group-message-edit")) throw new Refusal(403, "Connect with them first");
        if (action === "group-read") g.readAt = Date.now();
        else if (action === "group-photo-remove") { rmSync(groupFile(ask.group), { force: true }); delete g.photoId; delete g.photoType; save(); g.members.forEach(tellGroups); }
        else if (action === "group-delete") { rmSync(groupFile(ask.group), { force: true }); delete data.groups[ask.group]; save(); g.members.forEach(tellGroups); }
        else if (action === "group-leave") { rmSync(faceOf(ask.group), { force: true }); delete data.joined[ask.group]; data.left[ask.group] = { host: g.host, id: g.id }; save(); sendGroups(g.host); }
        else if (action !== "group-message") {
          const m = g.messages.find((x) => x.id === ask.id && !x.gone), own = m && (mine ? m.by === "me" : m.mine), remove = action === "group-message-delete";
          if (!m || (!remove && !own)) throw new Refusal(404, "That message has gone");
          if (!remove && !text) throw new Refusal(400, "Write a message");
          if (remove || text !== m.text) {
            if (mine) groupChange(ask.group, m, remove ? null : text);
            else if (!own || (remove && neverSent(m))) forgetOne(g, m);
            else revise(m, remove ? null : text);
            if (!mine) sendGroups(g.host);
          }
        }
        else if (!text) throw new Refusal(400, "Write a message");
        else if (mine) groupSay(ask.group, "me", randomUUID(), text, ask.re);
        else { g.messages.push({ id: randomUUID(), mine: true, name: data.name, text, at: Date.now(), waiting: true, tried: false, ...(isMessageId(ask.re) && { re: { id: ask.re } }) }); g.messages = g.messages.slice(-GROUP_KEPT); save(); sendGroups(g.host); }
      } else if (action === "call-start") {
        const person = Object.hasOwn(data.people, ask.key) && data.people[ask.key], id = randomUUID();
        if (calling || among?.calling()) throw new Refusal(409, "You're on a call");
        if (!isLinked(person)) throw new Refusal(403, "Connect with them first");
        calling = { key: ask.key, id, state: "out", since: Date.now(), timer: setTimeout(endCall, RING) };
        const reply = await callSite(ask.key, { ask: "call-ring", call: id }).catch((e) => e);
        if (!reply.ok) {
          if (calling?.id === id) endCall(false);
          throw reply instanceof Refusal ? reply : new Refusal(409, reply.busy ? "They're on another call" : "They can't take calls yet");
        }
        if (calling?.id !== id) throw new Refusal(409, "No answer");
        show();
      } else if (action === "call-answer") {
        const mine = calling;
        if (!mine || mine.id !== ask.call || mine.state === "out") throw new Refusal(404, "That call has ended");
        if (mine.state === "in" && !mine.answering) {
          mine.answering = true;
          const reply = await callSite(mine.key, { ask: "call-answer", call: mine.id }).catch(() => ({}));
          if (calling !== mine) throw new Refusal(404, "That call has ended");
          if (!reply.ok) { endCall(); throw new Refusal(404, "That call has ended"); }
          talk();
        }
      } else if (action === "call-end") {
        if (calling?.id === ask.call) endCall();
      } else if (action === "react" || action === "comment" || action === "comment-delete") {
        const emoji = ask.emoji === "" || REACTIONS.includes(ask.emoji) ? ask.emoji : null, text = flat(ask.text, COMMENT_TEXT);
        if (action === "react" ? emoji === null : action === "comment" && !text) throw new Refusal(400, "Write a comment");
        if (ask.key && !data.people[ask.key]) throw new Refusal(404, "No such person");
        const sent = action === "react" ? { ask: "react", post: ask.post, comment: ask.comment, emoji } : action === "comment" ? { ask: "comment", post: ask.post, text } : { ask: "uncomment", post: ask.post, comment: ask.comment };
        const told = ask.key ? await callSite(ask.key, sent) : null, done = told ? told.ok || (told.full === true && "full") : action === "react" ? react("me", ask.post, ask.comment, emoji) : action === "comment" ? comment("me", ask.post, randomUUID(), text) : uncomment("me", ask.post, ask.comment);
        if (done === "full") throw new Refusal(400, "Comment limit reached");
        if (!done) throw new Refusal(404, "That post has gone");
        if (ask.key && byVisits(data.people[ask.key])) flock.askFeed(ask.key).catch(() => {});
      } else if (action === "look") {
        const words = ask.words === undefined ? null : wordsOf(ask.words), text = ask.text === undefined ? data.page.text : clip(ask.text, ABOUT);
        if (!(words ?? data.topics).length) throw new Refusal(400, "Add topics to your profile first");
        if (!text) throw new Refusal(400, "Add a description to your profile first");
        data.page.text = text;
        if (words) { setTopics(words, false); data.topics.forEach(forget); }
        for (const t of data.topics) if (!t.on) begin(t);
        hurry();
      } else if (action === "stop") { data.topics.forEach(forget); names.asking(false); hurry(); }
      else if (action === "topic-add" && names.find(ask.word)) { save(); show(); return { type: "application/json", bytes: '{"username":true}' }; }
      else if (action === "topic-add") {
        const words = wordsOf(ask.word).filter((word) => !data.topics.some((t) => t.word === word && t.on));
        if (!words.length) throw new Refusal(400, "Type a topic");
        if (!data.page.text) throw new Refusal(400, "Add a description to your profile first");
        if (data.topics.length + words.filter((word) => !data.topics.some((t) => t.word === word)).length > TOPICS_MAX) throw new Refusal(400, "Up to 10 topics");
        for (const word of words) begin(data.topics.find((t) => t.word === word) ?? (data.topics.push({ word }), data.topics.at(-1)));
        hurry();
      } else if (action === "topic" || action === "topic-remove") {
        const topic = data.topics.find((t) => t.word === ask.word);
        if (!topic) throw new Refusal(404, "That topic has gone");
        if (action === "topic" && ask.on === true) {
          if (!data.page.text) throw new Refusal(400, "Add a description to your profile first");
          if (!topic.on) begin(topic);
        } else forget(topic);
        if (action === "topic-remove") data.topics = data.topics.filter((t) => t !== topic);
        hurry();
      }
      else if (action === "broadcast") { if (ask.on === true && data.hidden) throw new Refusal(400, "You can't stay visible while you're hidden"); data.broadcast = ask.on === true; settle(); }
      else if (action === "hide") { data.hidden = ask.on === true; if (data.hidden) { data.broadcast = false; } updater?.serve(!data.hidden); settle(); }
      else if (action === "name") {
        if (!flat(ask.name, 40)) throw new Refusal(400, "Give a name");
        data.name = flat(ask.name, 40);
        share.renamed();
        helloAll();
      } else if (action === "photo-remove") { rmSync(photoFile, { force: true }); delete data.photoType; delete data.photoId; helloAll(); }
      else if (action === "cover-remove") { rmSync(coverFile, { force: true }); delete data.coverType; delete data.coverId; }
      else if (action === "page-save") {
        const text = clip(ask.text, ABOUT), words = ask.topics === undefined ? null : wordsOf(ask.topics), on = ask.search === true || data.topics.some((t) => t.on);
        if (ask.name !== undefined && !flat(ask.name, 40)) throw new Refusal(400, "Give a name");
        if (words?.length > TOPICS_MAX) throw new Refusal(400, "Up to 10 topics");
        if (!text && on && (words ?? data.topics).length) throw new Refusal(400, "Searching needs a description");
        data.page = { title: flat(ask.title, 80), text };
        if (words) setTopics(words, on);
        if (ask.search === true) for (const t of data.topics) if (!t.on) begin(t);
        if (ask.name !== undefined && data.name !== flat(ask.name, 40)) { data.name = flat(ask.name, 40); share.renamed(); helloAll(); }
        hurry();
      }
      else if (action === "decline") {
        if (!data.asking[ask.pub]) throw new Refusal(404, "That request has gone");
        delete data.asking[ask.pub];
        data.declined[ask.pub] = true;
      }
      else if (action === "ask") {
        if (!seen[ask.pub] || !online?.net) throw new Refusal(404, "They've gone offline");
        data.asked[ask.pub] = true;
        leaveNote(online, ask.pub).catch(() => {});
        hurry();
      } else if (action === "follow") {
        if (!seen[ask.pub]?.open || !online?.net) throw new Refusal(404, "They've gone offline, or no longer let anyone follow them");
        data.asked[ask.pub] = data.follows[ask.pub] = true;
        leaveNote(online, ask.pub).catch(() => {});
        hurry();
      } else if (action === "open-follow") {
        data.openFollow = ask.on === true;
        flock.openEntrance();
        followDoor.settle(online);
        hurry();
      } else if (referrals.acts(action)) {
        referrals.act(action, ask);
      } else if (action === "hold-messages") {
        mailbox.set(ask.on === true);
      } else if (action === "followers-read") {
        data.followersRead = Math.max(Date.now(), data.followersRead);
      } else if (action === "followers") {
        const { found, more } = flock.book.find(clip(ask.query, 40), Number.isSafeInteger(ask.from) && ask.from > 0 ? ask.from : 0);
        return { type: "application/json", bytes: JSON.stringify({ followers: found.map(asFollower), more }) };
      } else if (action === "sharing") {
        const next = {};
        for (const [name, limit] of Object.entries({ places: PLACES, upload: UPLOAD, disk: DISK, kept: KEPT })) {
          if (ask[name] === undefined) continue;
          if (!Number.isFinite(ask[name]) || ask[name] < limit.least || ask[name] > limit.most || (name === "places" && !Number.isInteger(ask[name]))) throw new Refusal(400, `Choose from ${limit.least} to ${limit.most}`);
          next[name] = ask[name];
        }
        flock.share(next);
        makeRoom();
      }
      else if (action === "post-get" || action === "post-stop") pressFor(ask, action === "post-get");
      else if (action === "update-install") {
        if (!updater) throw new Refusal(404, "This copy has no updates");
        await updater.install().catch((e) => { throw new Refusal(409, e.message); });
        restartWhenFree();
      } else if (action === "update-cancel") updater?.cancel();
      else if (action === "update-restart") {
        if (updater?.view().state !== "restart" || !restart) throw new Refusal(409, "No update is waiting for a restart");
        if (among?.held()) throw new Refusal(409, "Restarts after your call");
        if (!leaving) { leaving = true; setTimeout(restart, 300); }
      }
      else if (action === "accept") {
        if (!data.asking[ask.pub]) throw new Refusal(404, "That request has gone");
        delete data.asking[ask.pub];
        data.accepted[ask.pub] = true;
        if (online?.net) leaveNote(online, ask.pub).catch(() => {});
      } else if (action === "pass-on") await share.passOn(ask);
      else if (action === "pass-undo") share.undo(ask);
      else if (action === "pass-block") share.bar(ask);
      else if (action === "unblock" && String(ask.key).startsWith("author ")) share.unbar(ask.key);
      else if (action === "unblock") {
        if (!Object.hasOwn(data.blocked, ask.key)) throw new Refusal(404, "No such person");
        unblock(ask.key);
      } else {
        const person = data.people[ask.key] ?? flock.hold(ask.key);
        if (!person) throw new Refusal(404, "No such person");
        if (["message", "message-edit", "fade"].includes(action) && !isLinked(person)) throw new Refusal(403, "Connect with them first");
        if (action === "share") {
          const read = readBy(ask.key);
          person.mayPhoto = ask.on === true;
          if (person.mayPhoto) delete person.withheld; else { person.withheld = true; stopSales(ask.key); }
          if (flock.book.has(ask.key) && flock.withhold(ask.key, !person.mayPhoto) && !person.mayPhoto) flock.renew(read);
          hello(ask.key);
        }
        else if (action === "talk") person.talk = true;
        else if (action === "connect") {
          if (isLinked(person)) throw new Refusal(409, "You're already connected");
          if (person.asks) agree(ask.key, person);
          else if (!person.agreed) { delete person.refused; person.wants = true; tellWish(ask.key); }
        }
        else if (action === "unfollow") {
          if (!person.following || person.left) throw new Refusal(409, "You don't follow them");
          unfollow(ask.key, person);
        }
        else if (action === "follow-back") {
          if (!person.follower) throw new Refusal(409, "You already follow them");
          delete person.shut;
          person.back = true;
          tellBack(ask.key);
        }
        else if (action === "connect-decline") {
          if (!person.asks) throw new Refusal(404, "That request has gone");
          delete person.asks;
          person.refused = true;
        }
        else if (action === "help") {
          if (!byVisits(person)) throw new Refusal(409, "They can't take help yet");
          await flock.help(ask.key, ask.on === true);
        }
        else if (action === "unlock") {
          const post = reader.postsOf(ask.key).find((x) => x.id === ask.post);
          if (!post) throw new Refusal(404, "That post has gone");
          if (!post.locked) return { type: "application/json", bytes: '{"paid":true}' };
          const sale = await callSite(ask.key, { ask: "buy", post: post.id });
          if (!sale.ok || (sale.paid !== true && !isPayPage(sale.url))) throw new Refusal(409, "Not on sale right now");
          (person.unlocks ??= {})[post.id] = Date.now();
          save();
          if (byVisits(person)) flock.askFeed(ask.key).catch(() => {});
          else if (sale.paid === true) fetchPosts(ask.key);
          return { type: "application/json", bytes: JSON.stringify(sale.paid === true ? { paid: true } : { url: sale.url }) };
        }
        else if (action === "tip") {
          const url = await given.give(ask.key, ask.amount, flat(ask.note, TIP_NOTE));
          if (!url) throw new Refusal(409, "Not taking tips right now");
          show();
          return { type: "application/json", bytes: JSON.stringify({ url }) };
        }
        else if (action === "tip-clear") given.forget(ask.key);
        else if (action === "subscribe") {
          const told = await holding.ask(ask.key);
          if (!told) throw new Refusal(409, "Not taking subscribers right now");
          if (byVisits(person)) flock.askFeed(ask.key).catch(() => {});
          return { type: "application/json", bytes: JSON.stringify(told) };
        }
        else if (action === "subscribe-clear") holding.forget(ask.key);
        else if (action === "subscription-look") callSite(ask.key, { ask: "subscription" }).catch(() => {});
        else if (action === "fetch-posts") fetchPosts(ask.key);
        else if (action === "read") { person.readAt = Date.now(); noteSeen(ask.key); }
        else if (action === "fade") {
          if (ask.after !== 0 && !FADES.includes(ask.after)) throw new Refusal(400, "Choose a time from the list");
          person.fading = { after: ask.after, at: Date.now(), owed: true };
          deliver(ask.key);
        }
        else if (action === "story-read") person.storyAt = Math.max(person.storyAt ?? 0, ...(person.stories ?? []).filter((story) => story.id === ask.id).map((story) => story.at));
        else if (action === "note") { if (clip(ask.text, NOTE)) person.note = clip(ask.text, NOTE); else delete person.note; }
        else if (action === "security-code") return { type: "application/json", bytes: JSON.stringify({ code: await securityCode(data.me.pub, ask.key) }) };
        else if (action === "checked") { if (ask.on === true) person.checked = true; else delete person.checked; }
        else if (action === "their-page") {
          const { ok, title, text, hasPhoto, hasCover, supporters } = await callSite(ask.key, { ask: "page" });
          if (!ok) throw new Refusal(403, "They haven't given you access to their posts");
          return { type: "application/json", bytes: JSON.stringify({ title: flat(title, 80), text: clip(text, 5000), hasPhoto: hasPhoto === true, hasCover: hasCover === true, ...(Number.isInteger(supporters) && supporters > 0 && { supporters }) }) };
        }
        else if (action === "block") { stopSales(ask.key); block(ask.key, ask.forget === true); tellNews(); }
        else if (action === "message") {
          const text = clip(ask.text, 2000), media = uploaded.get(ask.media);
          if (!text && !media) throw new Refusal(400, "Write a message");
          if (ask.once === true && !(media && MEDIA_TYPES.includes(media.type))) throw new Refusal(400, "View once is for a photo or video");
          if (media) { uploaded.delete(media.id); if (!comesAlone(media)) media.name = tidyName(ask.name); }
          person.messages.push({ mine: true, id: randomUUID(), text, at: Date.now(), waiting: true, tried: false, ...(media && { media }), ...(person.fading?.after && { fade: person.fading.after }), ...(ask.once === true && { once: true, kind: kindOf({ media: [media] }) }), ...(person.stories?.some((story) => story.id === ask.story) && { story: true }), ...(isMessageId(ask.re?.id) && { re: { id: ask.re.id, mine: ask.re.mine === true } }) });
          deliver(ask.key);
        } else if (action === "file-get" || action === "file-stop") {
          const media = person.messages.find((x) => !x.mine && x.id === ask.id)?.media;
          if (!media || media.have || media.gone || (comesAlone(media) && !media.press)) throw new Refusal(404, "No such file");
          delete media.trouble;
          if (action === "file-get") { media.asked ??= randomUUID(); fetchSaid(ask.key, true); }
          else { delete media.asked; rmSync(partFile(ask.key, media), { force: true }); shares.delete(media.id); }
        } else if (action === "message-edit" || action === "message-delete") {
          const m = person.messages.find((x) => x.id === ask.id && x.mine === (ask.mine === true) && !x.gone), remove = action === "message-delete", text = clip(ask.text, 2000);
          if (!m || (!remove && (!m.mine || m.once))) throw new Refusal(404, "That message has gone");
          if (!remove && !text && !m.media) throw new Refusal(400, "Write a message");
          if (remove) dropFile(ask.key, m);
          if (remove && (!m.mine || neverSent(m))) forgetOne(person, m);
          else if (remove || text !== m.text) { revise(m, remove ? null : text); deliver(ask.key); }
        } else if (action === "their-face") {
          if (!person.faceId) throw new Refusal(404, "No photo");
          return { type: person.faceType, bytes: readFileSync(faceOf(ask.key)) };
        } else if (action === "their-photo" || action === "their-cover") {
          return theirPhoto(ask.key, action === "their-photo" ? "photo" : "cover");
        } else throw new Refusal(404, "No such action");
        flock.letGo(ask.key);
      }
    }
    save(); show();
    web.notice();
    return { type: "application/json", bytes: '{"ok":true}' };
  }
  const wordsOf = (text) => {
    const words = [...new Set(sameWords(clip(text, 600)).split(",").map((word) => flat(word, TOPIC_TEXT)).filter(Boolean))];
    if (words.some(isMeantAsHandle)) throw new Refusal(400, "A username isn't a topic");
    return words;
  };
  function begin(topic) {
    if (topic.seed && topic.keys) return Object.assign(topic, { on: true });
    const seed = randomBytes(32), pair = pairOfKeys(seed);
    return Object.assign(topic, { on: true, seed: b64(seed), keys: keysFrom(sealingPub(pair.publicKey), sealingSecret(pair.secretKey)) });
  }
  function dropVia(mine, keepDeclined = false) {
    for (const [pub, via] of Object.entries(data.via)) if (via === mine && !(keepDeclined && data.declined[pub])) {
      delete data.via[pub]; delete seen[pub];
      for (const map of MAPS) delete data[map][pub];
    }
  }
  function forget(topic) {
    dropVia(topic.keys?.pub);
    delete topic.seed; delete topic.keys; delete topic.found; delete topic.stamp;
    topic.on = false;
  }
  function setTopics(words, on) {
    for (const t of data.topics) if (!words.includes(t.word)) forget(t);
    data.topics = [...data.topics.filter((t) => words.includes(t.word)), ...words.filter((word) => !data.topics.some((t) => t.word === word)).map((word) => (on ? begin({ word }) : { word, on: false }))];
  }

  async function openDoor() {
    door = createServer(patience, (request, response) => answerPage(request, response, false));
    await new Promise((r, no) => door.once("error", no).listen(0, "127.0.0.1", r));
    tor = startTor({ folder, port: door.address().port, onChange: (now) => { link = { ...now, qr: now.address && qrOf(`http://${now.address}`) }; show(); } });
  }
  async function closeDoor() {
    const [t, d] = [tor, door];
    tor = door = link = pairing = null;
    for (const page of pages) if (page.phone) page.end();
    d?.closeAllConnections(); d?.close();
    await t?.stop();
  }
  let doorTurn = Promise.resolve();
  const settleDoor = () => (doorTurn = doorTurn.then(async () => {
    if (data.phonesOn && !door) await openDoor();
    else if (!data.phonesOn && door) await closeDoor();
  }).catch((e) => { link = { state: "starting", address: null, trouble: e.message }; }).then(show));

  async function phones(action, body) {
    const ask = JSON.parse(body.toString() || "{}");
    if (action === "phone-switch") {
      data.phonesOn = ask.on === true;
      save();
      await settleDoor();
    } else if (action === "phone-code") {
      if (!link?.address) throw new Refusal(400, "Turn on other devices first");
      const mine = (pairing = { code: String(randomInt(1e8)).padStart(8, "0"), until: Date.now() + CODE_LASTS, tries: CODE_TRIES });
      setTimeout(() => { if (pairing === mine) { pairing = null; show(); } }, CODE_LASTS).unref();
    } else if (action === "phone-passphrase") {
      const passphrase = clip(ask.passphrase, 200);
      if (passphrase && (passphrase.length < PASSPHRASE_MIN || /^[\d\s]+$/.test(passphrase))) throw new Refusal(400, `Use at least ${PASSPHRASE_MIN} characters, and not only numbers. Four or five unrelated words work well.`);
      const salt = randomBytes(16);
      data.passphrase = passphrase ? { salt: salt.toString("base64url"), hash: (await slowHash(passphrase, salt, 32)).toString("base64url") } : null;
      data.phones = data.phones.filter((p) => !p.byPassphrase);
      wrong = [];
    } else {
      data.phones = data.phones.filter((p) => p.id !== ask.id);
    }
    save(); show();
    return { ok: true };
  }
  function letIn(byPassphrase = false) {
    const key = randomBytes(24).toString("base64url");
    const old = byPassphrase ? data.phones.filter((p) => p.byPassphrase).slice(0, 1 - SIGNED_IN) : [];
    data.phones = data.phones.filter((p) => !old.includes(p));
    data.phones.push({ id: randomUUID(), hash: hashOf(key), at: Date.now(), byPassphrase });
    save(); show();
    return { key };
  }
  async function pair(body) {
    const said = clip(JSON.parse(body.toString() || "{}").code, 200), code = said.replace(/\s/g, "");
    if (/^\d+$/.test(code)) {
      if (!pairing || Date.now() > pairing.until) throw new Refusal(403, "Ask for a new code on your computer");
      if (code !== pairing.code) {
        if (!--pairing.tries) { pairing = null; show(); }
        throw new Refusal(403, "That isn't the code on your computer");
      }
      pairing = null;
      return letIn();
    }
    const kept = data.passphrase;
    if (!kept) throw new Refusal(403, "Enter the 8-digit code showing on your computer");
    wrong = wrong.filter((at) => Date.now() - at < WRONG_FOR);
    if (wrong.length >= WRONG_MAX) throw new Refusal(429, "Too many wrong passphrases. Wait an hour, or use a code from your computer.");
    const at = Date.now();
    wrong.push(at);
    const same = timingSafeEqual(await slowHash(said, Buffer.from(kept.salt, "base64url"), 32), Buffer.from(kept.hash, "base64url"));
    if (!same || data.passphrase !== kept) throw new Refusal(403, "That isn't your passphrase");
    wrong = wrong.filter((w) => w !== at);
    return letIn(true);
  }

  async function read(request, max) {
    const parts = []; let size = 0;
    for await (const part of request) { size += part.length; if (size > max) throw new Refusal(413, "Too large"); parts.push(part); }
    return Buffer.concat(parts);
  }
  const files = { "/": ["index.html", "text/html; charset=utf-8"], "/page.js": ["page.js", "text/javascript"], "/icons.js": ["icons.js", "text/javascript"], "/handle.js": ["handle.js", "text/javascript"], "/username.js": ["username.js", "text/javascript"], "/night.webp": ["night.webp", "image/webp"], "/day.webp": ["day.webp", "image/webp"], "/dusk.webp": ["dusk.webp", "image/webp"], "/icon.svg": ["icon.svg", "image/svg+xml"], "/icon.png": ["icon.png", "image/png"], "/favicon.png": ["favicon.png", "image/png"], "/favicon.ico": ["favicon.png", "image/png"], "/look.js": ["look.js", "text/javascript"], "/sites.js": ["sites.js", "text/javascript"], "/referrals.js": ["referrals.js", "text/javascript"], "/share.js": ["share.js", "text/javascript"], "/tip.js": ["tip.js", "text/javascript"], "/shop.js": ["shop.js", "text/javascript"], "/countries.js": ["countries.js", "text/javascript"], "/leave.js": ["leave.js", "text/javascript"], "/subscribe.js": ["subscribe.js", "text/javascript"], "/steps.js": ["steps.js", "text/javascript"], "/voice.js": ["voice.js", "text/javascript"], "/ai.js": ["ai.js", "text/javascript"], "/accounts.js": ["accounts.js", "text/javascript"], "/wash.svg": ["wash.svg", "image/svg+xml"], "/wash-light.svg": ["wash-light.svg", "image/svg+xml"], "/stroke.svg": ["stroke.svg", "image/svg+xml"], "/manifest.webmanifest": ["manifest.webmanifest", "application/manifest+json"] };
  async function answerPage(request, response, here) {
    const late = setTimeout(() => { if (!request.complete) request.destroy(); }, askWithin);
    late.unref();
    request.on("close", () => clearTimeout(late));
    const json = (status, value) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
    response.setHeader("cross-origin-resource-policy", "same-origin");
    response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("referrer-policy", "no-referrer");
    try {
      const names = here ? [`localhost:${port}`, `127.0.0.1:${port}`] : [link?.address];
      if (!request.headers.host || !names.includes(request.headers.host)) return json(403, { error: "Open Moonlight with your own link" });
      if (here && request.method === "GET" && request.url.startsWith("/open/")) {
        const id = Buffer.from(request.url.slice(6)), fits = opening && Date.now() < opening.until && id.length === opening.id.length && timingSafeEqual(id, opening.id) && sameUser(request.socket);
        if (!fits) return json(403, { error: "Open Moonlight with your own link" });
        opening = null;
        return response.writeHead(303, { location: `/#key=${data.ownerKey}`, "cache-control": "no-store" }).end();
      }
      if (request.method === "GET" && files[request.url]) {
        const [name, type] = files[request.url];
        return response.writeHead(200, { "content-type": type, "cache-control": "no-store", "content-security-policy": "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; manifest-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" }).end(readFileSync(new URL(name, PAGE)));
      }
      if (request.method === "GET" && request.url.startsWith("/file/")) {
        const link = links.get(request.url.slice(6));
        if (!link || !existsSync(link.path)) return json(404, { error: "Nothing here" });
        response.writeHead(200, { "content-type": FILE, "content-length": link.media.size, "cache-control": "no-store", "content-security-policy": "default-src 'none'; sandbox", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(link.media.name ?? link.media.type.replace("/", ".")).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}` });
        return void (await pipeline(createReadStream(link.path), response).catch(() => {}));
      }
      if (request.method === "GET" && request.url.startsWith("/play/")) {
        const film = filmFor(request.url.slice(6));
        if (!film || !existsSync(film.path)) return json(404, { error: "Nothing here" });
        const { size } = statSync(film.path), part = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? ""), start = part ? Number(part[1]) : 0, end = part?.[2] ? Math.min(Number(part[2]), size - 1) : size - 1;
        const head = { "content-type": film.type, "accept-ranges": "bytes", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" };
        if (start > end) return response.writeHead(416, { ...head, "content-range": `bytes */${size}` }).end();
        response.writeHead(part ? 206 : 200, { ...head, "content-length": end - start + 1, ...(part && { "content-range": `bytes ${start}-${end}/${size}` }) });
        return void (await pipeline(createReadStream(film.path, { start, end }), response).catch(() => {}));
      }
      if (!here && request.method === "POST" && request.url === "/api/pair") return json(200, await pair(await read(request, 1000)));
      const key = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
      if (here && ai.holds(key)) {
        if (request.headers.origin !== undefined || request.method !== "POST" || request.url !== "/api/ai") return json(403, { error: "AI access can't do that" });
        return json(200, await ai.answer(JSON.parse(await read(request, AI_ASK))));
      }
      const owned = key === data.ownerKey, phone = owned ? null : data.phones.find((p) => p.hash === hashOf(key))?.id;
      if (!(owned && here) && !phone) return json(401, { error: here ? "Open Moonlight with your own link" : "Add this device first" });
      if (phone && request.method === "POST" && onlyHere(request.url.slice(5))) return json(403, { error: "Do this on your computer" });
      if (away) return json(503, { error: "Moonlight is being deleted" });
      if (request.method === "POST" && request.url === "/api/call-media") {
        const mine = calling;
        if (!mine || mine.page) return json(409, { error: "That call has ended" });
        mine.page = response;
        response.on("close", () => { if (calling === mine) endCall(); });
        response.writeHead(200, { "content-type": "application/octet-stream", "cache-control": "no-store" });
        return response.flushHeaders();
      }
      if (request.method === "POST" && /^\/api\/phone-(switch|code|passphrase|remove)$/.test(request.url)) {
        if (phone) return json(403, { error: "Do this on your computer" });
        return json(200, await phones(request.url.slice(5), await read(request, 1000)));
      }
      if (request.method === "GET" && request.url === "/api/live") {
        response.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        clearTimeout(closing);
        response.phone = phone;
        pages.add(response);
        const settleAll = among?.settle ?? settle;
        response.on("close", () => { pages.delete(response); clearTimeout(closing); closing = setTimeout(settleAll, CLOSED); });
        response.write(lineFor(response));
        if (!phone) among?.opened();
        return settleAll();
      }
      if (request.method !== "POST" || !request.url.startsWith("/api/")) return json(404, { error: "Nothing here" });
      if (request.url.startsWith("/api/account-")) {
        const action = request.url.slice(5), given = JSON.parse((await read(request, 1000)).toString() || "{}");
        if (!among) throw new Refusal(404, "No such action");
        if (action !== "account-face") return json(200, await among.act(action, given));
        const { type, bytes } = among.face(given.id);
        return response.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(bytes);
      }
      if (request.url.startsWith("/api/ai-")) {
        const action = request.url.slice(5), given = JSON.parse((await read(request, 2 * PHOTO_MAX)).toString() || "{}");
        if (action !== "ai-file") return json(200, await ai.settle(action, given, Boolean(phone)));
        const { type, bytes } = ai.fileFor(given.id);
        return response.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(bytes);
      }
      if (request.url === "/api/media") {
        clearTimeout(late);
        request.setTimeout(idle, () => request.destroy());
        try { return json(200, await takeFile(request)); } finally { request.setTimeout(0); }
      }
      const action = request.url.slice(5), { type, bytes } = await owner(action, await read(request, PHOTO_MAX), request.headers["content-type"], phone);
      response.writeHead(200, { "content-type": type, "cache-control": "no-store" }).end(bytes);
    } catch (e) { if (!response.headersSent) json(e.status ?? 400, { error: e.status ? e.message : "That didn't work", ...e.more }); }
  }
  const live = () => data.stories.filter((story) => story.at + storyLasts > Date.now());
  const follows = (key) => flock.book.has(key) && !flock.book.get(key).withheld, postsWhere = (subscribers) => data.posts.filter((post) => Boolean(post.subscribers) === subscribers).slice(0, POSTS_SENT);
  const feeds = {
    followers: { reads: follows, posts: () => postsWhere(false), stories: live, shares: () => share.feed(), shop: shop.forFollowers },
    subscribers: { reads: (key) => follows(key) && joined.reads(key), held: (key) => follows(key) && joined.held(key), posts: () => postsWhere(true), stories: () => [], given: () => postsWhere(true).length > 0 || shop.hasForSubscribers(), shop: shop.forSubscribers },
  };
  const readBy = (key) => Object.keys(feeds).filter((name) => (feeds[name].held ?? feeds[name].reads)(key));
  share = await startShares({
    folder, data, author, newest, save, show, makeRoom, isHere, askThem: callSite, bringFile: bringShared, hasRoom, tell: () => tellNews(), refetch: (key) => fetchPosts(key),
    keptFile: (key, id) => join(keptOf(key), id), ownFile: (id) => join(mediaDir, id), refuse: (status, message) => { throw new Refusal(status, message); },
    tools: { flat, isId, tidyPrice, tidyPreview, kindOf, mediaTypes: MEDIA_TYPES, aloneMost: ALONE_MOST, mediaEach: MEDIA_EACH, titleMax: TITLE, textMax: POST_TEXT, kinds: KINDS },
  });
  names = await startNames({ data, seen, author, web, websites, from: pagesFrom, limits, tools: {
    save, show, hurry, begin, dropVia, renewStamp, outline, inOrder, other, hearNote, leaveNotes, isHere, reached: (key) => flock.reached(key), onlineNow: () => online, isLinked, reading,
    refuse: (status, text) => { throw new Refusal(status, text); },
  } });
  referrals = startReferrals({ data, limits: limits.referrals, site: {
    save, show, hurry, begin, dropVia, deliver, isHere, isLinked, isId, isKey, unb64, flat, clip, holds, leaveNote, befriend, helloAll, ask: callSite, askPage: (key) => callSite(key, { ask: "page" }),
    refuse: (status, message) => { throw new Refusal(status, message); },
  } });
  mailbox = startHeld({ folder, data, limits: limits.held, show, site: {
    isHere, callSite, isLinked: (key) => isLinked(data.people[key]), pending: pendingFor, got: gotBy, trouble: (e) => console.error(e),
    take: (key, call) => (HEARD.includes(call.ask) ? hearTalk(key, call) : { ok: false }),
    sealed(key, id) { const m = heldAs(key, id); if (m?.waiting && m.id === id) { m.tried = true; save(); } },
    left(key, id) { const m = heldAs(key, id); if (m && !(m.changed && m.changed !== id)) { m.held = true; save(); show(); } },
  } });
  flock = await startFlock({ folder, data, limits, save, show, site: {
    feeds, whole, shown, aboutMe, isHere, onLine, callSite, linkTo, dropLink, fetchPosts: (key) => fetchPosts(key), mediaFile: (id) => join(mediaDir, id), trouble: (e) => { trouble = e.message; show(); },
    paying: (key) => given.waits(key) || holding.waits(key) || shop.waits(key),
    busy: (key) => delivering.has(key) || saying.has(`${key} true`) || saying.has(`${key} false`) || pressing.has(key) || pushing.has(key) || posting.has(key),
    arrived: (key, id) => { const post = everyPost().find((x) => x.id === id); if (post) delivered(post, key); },
  } });
  for (const g of Object.values(data.groups)) if (!g.members.every((key) => isLinked(data.people[key]))) { g.members = g.members.filter((key) => isLinked(data.people[key])); keepOwed(g); }
  followDoor = await pageDoor({ data, author, flock, flat, stamps, plainFollows, show: () => { save(); show(); } });
  ai = startAi({
    folder, home, port, data, limits, save, show, adopt, bytesOf: fileAt, hasRoom, tidyName, downloads: pagesIn, look: everything, shop: shop.read,
    run: async (action, body, type) => (action.startsWith("phone-") ? { type: "application/json", bytes: JSON.stringify(await phones(action, body)) } : owner(action, body, type)),
    followers: (query, from) => { const { found, more } = flock.book.find(clip(query, 40), from); return { followers: found.map(asFollower), more }; },
    refuse: (status, message) => { throw new Refusal(status, message); },
  });
  makeRoom();
  save();
  const atHome = (request, response) => answerPage(request, response, true), page = among ? null : createServer(patience, atHome);
  if (page) await new Promise((r, no) => page.once("error", no).listen(port, "127.0.0.1", r));
  ai.start();
  shop.start();
  sweep();
  const sweeping = setInterval(sweep, SWEEP);
  sweeping.unref();
  if (data.broadcast) settle();
  web.notice();
  if (data.phonesOn) settleDoor();
  if (updates) updates(() => show(), !data.hidden).then((made) => { updater = made; made.serve(!data.hidden); show(); }, () => {});

  const closePage = () => { page?.closeAllConnections(); page?.close(); };
  let quiet = null;
  const quieten = () => (quiet ??= hush());
  async function hush() {
    stopped = true;
    ai.close();
    clearTimeout(closing);
    clearInterval(salesTimer);
    clearInterval(renewalsTimer);
    clearInterval(sweeping);
    endCall(false);
    await shop.stop();
    await web.stop();
    await reader.stop();
    names.stop();
    await updater?.stop().catch(() => {});
    for (const p of pages) p.end();
    pages.clear();
    await doorTurn;
    await closeDoor();
    await turn;
    if (online) await goOffline();
    for (const timer of retries.values()) clearTimeout(timer);
    for (const { stop } of pressing.values()) stop.abort();
    share.stop();
    mailbox.stop();
    await flock.stop();
    await stamps.stop();
  }

  return {
    url: `http://localhost:${port}`, key: data.ownerKey, view, flock, phonePort: () => door?.address().port,
    ticket() { opening = { id: Buffer.from(randomBytes(24).toString("base64url")), until: Date.now() + 60_000 }; return opening.id.toString(); },
    async stop() { await quieten(); closePage(); },
    answer: atHome, draw, settle,
    claims({ url, headers }) {
      const key = headers.authorization?.replace(/^Bearer /, "") ?? "";
      if (url.startsWith("/open/")) return Boolean(opening) && url.slice(6) === opening.id.toString();
      if (url.startsWith("/file/")) return links.has(url.slice(6));
      if (url.startsWith("/play/")) return films.has(url.slice(6));
      return key !== "" && (key === data.ownerKey || ai.holds(key) || data.phones.some((phone) => phone.hash === hashOf(key)));
    },
    about: () => ({
      name: data.name, faceId: data.photoType ? data.photoId : null, username: data.username.held[0]?.name ?? "", cloud: web.hasToken(), asks: ai.waiting(), chats: unreadNow(), joined: newFollowers(),
      call: calling && { key: calling.key, id: calling.id, state: calling.state, since: calling.since, name: nameIn(calling.key), faceId: data.people[calling.key]?.faceId },
    }),
    face() { if (!data.photoType) throw new Refusal(404, "No photo yet"); return { type: data.photoType, bytes: readFileSync(photoFile) }; },
    token: web.token, busy: () => Boolean(calling), held: () => Boolean(calling) || removing || away, again: () => restartWhenFree(), watched: () => [...pages].some((one) => !one.phone),
  };
}
