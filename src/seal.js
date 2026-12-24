// Keys and encryption, all from Node's own WebCrypto.
const enc = new TextEncoder(), dec = new TextDecoder(), subtle = crypto.subtle;
export const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
export const unb64 = (text) => new Uint8Array(Buffer.from(text, "base64url"));

export async function newKeys() {
  const pair = await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"]);
  return { pub: b64(await subtle.exportKey("raw", pair.publicKey)), secret: b64(await subtle.exportKey("pkcs8", pair.privateKey)) };
}
// What two people's keys make together. Nobody else can work it out.
export async function shared(mine, theirPub) {
  const secret = await subtle.importKey("pkcs8", unb64(mine.secret), { name: "X25519" }, false, ["deriveBits"]);
  const pub = await subtle.importKey("raw", unb64(theirPub), { name: "X25519" }, false, []);
  return subtle.deriveBits({ name: "X25519", public: pub }, secret, 256);
}
export async function derive(secret, label) {
  const base = await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(label) }, base, 256));
}

// Everyone who types the same words, in any order or case, gets the same topic and the same key.
export function sameWords(words) {
  return words.toLowerCase().split(",").map((w) => w.trim().replace(/\s+/g, " ")).filter(Boolean).sort().join(",");
}
export const wordsKey = (words, label) => derive(enc.encode(words), label);

const aes = (key) => subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]);
export async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return Buffer.concat([iv, Buffer.from(await subtle.encrypt({ name: "AES-GCM", iv }, await aes(key), enc.encode(JSON.stringify(value))))]);
}
export const unseal = async (key, bytes) => JSON.parse(dec.decode(await subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, await aes(key), bytes.subarray(12))));
