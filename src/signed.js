import { createHash } from "node:crypto";
import sodium from "sodium-universal";
import { pairOfKeys } from "./holepunch.js";
import { derive, unb64 } from "./seal.js";

const hex = (bytes) => Buffer.from(bytes).toString("hex");
export const isHex = (value, size) => typeof value === "string" && value.length === size && /^[0-9a-f]+$/.test(value);
const isVersion = (value) => Number.isSafeInteger(value) && value > 0;
const isId = (value) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const wordsOf = (purpose, said, text) => Buffer.from(`moonlight ${purpose} ${said.length}\n${said}\n${text}`);
const claimOf = (key) => Buffer.from(`moonlight author ${key}`);
const isSigned = (sign, words, by) => sodium.crypto_sign_verify_detached(Buffer.from(sign, "hex"), words, Buffer.from(by, "hex"));
export const tagOf = (key) => createHash("sha256").update(claimOf(key)).digest("base64url");
export const nextVersion = (before = 0) => Math.max(Date.now(), before + 1);

export async function authorOf(me) {
  const mine = pairOfKeys(await derive(unb64(me.secret), "share")), by = hex(mine.publicKey), who = tagOf(me.pub);
  const put = (words) => { const signed = Buffer.alloc(sodium.crypto_sign_BYTES); sodium.crypto_sign_detached(signed, words, mine.secretKey); return hex(signed); };
  return {
    by, who, claim: { by, proof: put(claimOf(me.pub)) },
    sign(purpose, body, text = "") { const said = JSON.stringify({ by, who, ...body }); return { said, text, sign: put(wordsOf(purpose, said, text)) }; },
  };
}
export const isAuthor = (key, given) => isHex(given?.by, 64) && isHex(given.proof, 128) && isSigned(given.proof, claimOf(key), given.by);

export function openSigned(purpose, raw, { saidMax, textMax }) {
  try {
    if (typeof raw?.said !== "string" || raw.said.length > saidMax || typeof raw.text !== "string" || raw.text.length > textMax || !isHex(raw.sign, 128)) return null;
    const told = JSON.parse(raw.said);
    if (!isHex(told?.by, 64) || typeof told.who !== "string" || told.who.length !== 43 || !isVersion(told.rev)) return null;
    return isSigned(raw.sign, wordsOf(purpose, raw.said, raw.text), told.by) ? told : null;
  } catch { return null; }
}

export const holdsOf = ({ media }) => (media.length > 1 ? { holds: { photos: media.filter((m) => m.type.startsWith("image/")).length, videos: media.filter((m) => m.type.startsWith("video/")).length } } : {});
export function tidyHolds({ holds }, most) {
  const { photos, videos } = holds ?? {}, all = photos + videos;
  return [photos, videos].every((n) => Number.isInteger(n) && n >= 0) && all > 1 && all <= most ? { holds: { photos, videos } } : {};
}

export function tidySigned({ by, who, id, rev, at, name, gone, price, title, kind, holds, preview, media, edited }, text, { flat, tidyPrice, tidyPreview, mediaTypes, mediaMax, mediaEach, titleMax, kinds }) {
  if (!isId(id)) return null;
  if (gone === true) return text ? null : { by, who, id, rev, gone: true };
  if (!Number.isFinite(at)) return null;
  const head = { by, who, id, rev, at, name: flat(name, 40) };
  if (price !== undefined) {
    const cost = tidyPrice(price), called = flat(title, titleMax);
    return cost && called && kinds.includes(kind) && !text && media === undefined ? { ...head, locked: true, price: cost, title: called, kind, ...tidyHolds({ holds }, mediaEach), preview: tidyPreview(preview), text: "", media: [] } : null;
  }
  if (!Array.isArray(media) || media.length > mediaEach || !(text.trim() || media.length)) return null;
  if (!media.every((m) => m && isHex(m.hash, 64) && mediaTypes.includes(m.type) && Number.isInteger(m.size) && m.size > 0 && m.size <= mediaMax)) return null;
  return { ...head, text, media: media.map(({ hash, type, size }) => ({ hash, type, size })), ...(edited === true && { edited: true }) };
}
