import { parentPort, workerData } from "node:worker_threads";
import sodium from "sodium-universal";

const MEMORY = 8 * 1024 * 1024, TRIES_AT_ONCE = 4, TRY_MAX = 1e7;
const { parts, bits } = workerData;

function saltOf(about) {
  const salt = Buffer.alloc(sodium.crypto_pwhash_SALTBYTES);
  sodium.crypto_generichash(salt, Buffer.from(about));
  return salt;
}
function fits(salt, part, tried) {
  const out = Buffer.alloc(16);
  sodium.crypto_pwhash(out, Buffer.from(`${part} ${tried}`), salt, 1, MEMORY, sodium.crypto_pwhash_ALG_ARGON2ID13);
  return out.readUInt32BE(0) >>> (32 - bits) === 0;
}
const others = () => new Promise((done) => setImmediate(done));
async function make(about) {
  const salt = saltOf(about), found = [];
  for (let part = 0; part < parts; part++) {
    let tried = 0;
    while (!fits(salt, part, tried)) if (++tried % TRIES_AT_ONCE === 0) await others();
    found.push(tried);
  }
  return found.join(".");
}
function holds(about, work) {
  const found = work.split(".").map(Number), salt = saltOf(about);
  return found.length === parts && found.join(".") === work && found.every((tried, part) => Number.isInteger(tried) && tried >= 0 && tried < TRY_MAX && fits(salt, part, tried));
}

parentPort.on("message", async ({ id, about, work }) => parentPort.postMessage({ id, answer: work === undefined ? await make(about) : holds(about, work) }));
