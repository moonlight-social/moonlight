import { Aes256Gcm, CipherSuite, DhkemX25519HkdfSha256, HkdfSha256 } from "@hpke/core";
import { b64, derive, newKeys, shared, unb64 } from "./seal.js";

const suite = new CipherSuite({ kem: new DhkemX25519HkdfSha256(), kdf: new HkdfSha256(), aead: new Aes256Gcm() });
const PAD = 8192, PADS = 3, NAME = 32, ENC = 32, TAG = 16, LENGTH = 4;
const enc = new TextEncoder(), about = enc.encode("moonlight held message 1"), pairId = enc.encode("moonlight pair");
export const SEALED_MOST = NAME + ENC + PADS * PAD + TAG;

const pubOf = (pub) => crypto.subtle.importKey("raw", unb64(pub), { name: "X25519" }, true, []);
const secretOf = (secret) => crypto.subtle.importKey("pkcs8", unb64(secret), { name: "X25519" }, false, ["deriveBits"]);
const between = async (mine, theirPub) => ({ id: pairId, key: await derive(await shared(mine, theirPub), "held messages") });

export async function newSingles(count) {
  const made = await Promise.all(Array.from({ length: count }, newKeys));
  return Object.fromEntries(made.map(({ pub, secret }) => [pub, secret]));
}

export async function sealTo({ mine, theirPub, single, value }) {
  const said = enc.encode(JSON.stringify(value)), size = Math.ceil((said.length + LENGTH) / PAD) * PAD;
  if (size > PADS * PAD) throw new Error("too long to hold");
  const plain = new Uint8Array(size);
  new DataView(plain.buffer).setUint32(0, said.length);
  plain.set(said, LENGTH);
  const senderKey = { publicKey: await pubOf(mine.pub), privateKey: await secretOf(mine.secret) };
  const sender = await suite.createSenderContext({ recipientPublicKey: await pubOf(single), senderKey, info: about, psk: await between(mine, theirPub) });
  return Buffer.concat([unb64(single), Buffer.from(sender.enc), Buffer.from(await sender.seal(plain))]);
}

export const singleOf = (bytes) => b64(bytes.subarray(0, NAME));
export const isSealed = (bytes) => bytes.length <= SEALED_MOST && bytes.length > NAME + ENC + TAG && (bytes.length - NAME - ENC - TAG) % PAD === 0;

export async function openFrom({ mine, theirPub, secret, bytes }) {
  const recipientKey = { publicKey: await pubOf(singleOf(bytes)), privateKey: await secretOf(secret) };
  const recipient = await suite.createRecipientContext({ recipientKey, senderPublicKey: await pubOf(theirPub), enc: bytes.subarray(NAME, NAME + ENC), info: about, psk: await between(mine, theirPub) });
  const plain = Buffer.from(await recipient.open(bytes.subarray(NAME + ENC)));
  return JSON.parse(plain.toString("utf8", LENGTH, LENGTH + plain.readUInt32BE(0)));
}
