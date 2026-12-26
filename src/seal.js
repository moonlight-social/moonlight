import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const enc = new TextEncoder(), dec = new TextDecoder(), subtle = crypto.subtle;
export const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
export const unb64 = (text) => new Uint8Array(Buffer.from(text, "base64url"));

export async function newKeys() {
  const pair = await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"]);
  return { pub: b64(await subtle.exportKey("raw", pair.publicKey)), secret: b64(await subtle.exportKey("pkcs8", pair.privateKey)) };
}
export const keysFrom = (pub, secret) => ({ pub: b64(pub), secret: b64(Buffer.concat([Buffer.from("302e020100300506032b656e04220420", "hex"), secret])) });
export async function shared(mine, theirPub) {
  const secret = await subtle.importKey("pkcs8", unb64(mine.secret), { name: "X25519" }, false, ["deriveBits"]);
  const pub = await subtle.importKey("raw", unb64(theirPub), { name: "X25519" }, false, []);
  return subtle.deriveBits({ name: "X25519", public: pub }, secret, 256);
}
export async function derive(secret, label) {
  const base = await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(label) }, base, 256));
}

export function sameWords(words) {
  return words.toLowerCase().split(",").map((w) => w.trim().replace(/\s+/g, " ")).filter(Boolean).sort().join(",");
}
export const wordsKey = (words, label) => derive(enc.encode(words), label);

const aes = (key) => subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]);
export async function sealBytes(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return Buffer.concat([iv, Buffer.from(await subtle.encrypt({ name: "AES-GCM", iv }, await aes(key), bytes))]);
}
export const unsealBytes = async (key, bytes) => Buffer.from(await subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, await aes(key), bytes.subarray(12)));
export const seal = (key, value) => sealBytes(key, enc.encode(JSON.stringify(value)));
export const unseal = async (key, bytes) => JSON.parse(dec.decode(await unsealBytes(key, bytes)));

const HEAD = 12, TAIL = 16;
export const SEALED_MORE = HEAD + TAIL;
export const newFileKey = () => b64(randomBytes(32));
export const sealing = (key) => async function* (parts) {
  const iv = randomBytes(HEAD), cipher = createCipheriv("aes-256-gcm", unb64(key), iv);
  yield iv;
  for await (const part of parts) yield cipher.update(part);
  cipher.final();
  yield cipher.getAuthTag();
};
export const opening = (key, size) => async function* (parts) {
  const head = Buffer.alloc(HEAD), tail = Buffer.alloc(TAIL), end = size - TAIL;
  let at = 0, decipher = null;
  for await (const part of parts) {
    const from = at;
    at += part.length;
    if (from < HEAD) part.copy(head, from, 0, HEAD - from);
    if (at > end) part.copy(tail, Math.max(0, from - end), Math.max(0, end - from));
    if (at >= HEAD) decipher ??= createDecipheriv("aes-256-gcm", unb64(key), head);
    const body = part.subarray(Math.max(0, HEAD - from), Math.max(0, end - from));
    if (body.length) yield decipher.update(body);
  }
  decipher.setAuthTag(tail);
  decipher.final();
};
