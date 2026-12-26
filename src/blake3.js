const IV = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
const MIXED = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8], ORDER = [Array.from({ length: 16 }, (_, i) => i)];
while (ORDER.length < 7) ORDER.push(MIXED.map((i) => ORDER.at(-1)[i]));
const COLUMNS = [[0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [1, 6, 11, 12], [2, 7, 8, 13], [3, 4, 9, 14]].flat();
const ROUNDS = Uint8Array.from(ORDER.flat());
const START = 1, END = 2, PARENT = 4, ROOT = 8, CHUNK = 1024, BLOCK = 64;
const v = new Uint32Array(16);

function squeeze(chain, words, count, length, flags) {
  v.set(chain);
  v.set(IV.subarray(0, 4), 8);
  v[12] = count; v[13] = count / 2 ** 32; v[14] = length; v[15] = flags;
  for (let round = 0; round < 112; round += 16) for (let g = 0; g < 8; g++) {
    const a = COLUMNS[g * 4], b = COLUMNS[g * 4 + 1], c = COLUMNS[g * 4 + 2], d = COLUMNS[g * 4 + 3];
    v[a] = v[a] + v[b] + words[ROUNDS[round + g * 2]]; v[d] ^= v[a]; v[d] = (v[d] >>> 16) | (v[d] << 16);
    v[c] += v[d]; v[b] ^= v[c]; v[b] = (v[b] >>> 12) | (v[b] << 20);
    v[a] = v[a] + v[b] + words[ROUNDS[round + g * 2 + 1]]; v[d] ^= v[a]; v[d] = (v[d] >>> 8) | (v[d] << 24);
    v[c] += v[d]; v[b] ^= v[c]; v[b] = (v[b] >>> 7) | (v[b] << 25);
  }
  return Uint32Array.from({ length: 8 }, (_, i) => v[i] ^ v[i + 8]);
}
function chunkOf(bytes, at, count, only) {
  const end = Math.min(at + CHUNK, bytes.length), words = new Uint32Array(16);
  let chain = IV;
  for (let from = at; ; from += BLOCK) {
    const length = Math.min(BLOCK, end - from), last = from + BLOCK >= end;
    words.fill(0);
    for (let i = 0; i < length; i++) words[i >> 2] |= bytes[from + i] << ((i & 3) * 8);
    chain = squeeze(chain, words, count, length, (from === at ? START : 0) | (last ? END | (only ? ROOT : 0) : 0));
    if (last) return chain;
  }
}
function join(left, right, root) {
  const words = new Uint32Array(16);
  words.set(left);
  words.set(right, 8);
  return squeeze(IV, words, 0, BLOCK, PARENT | (root ? ROOT : 0));
}
export function blake3(bytes) {
  const chunks = Math.max(1, Math.ceil(bytes.length / CHUNK)), stack = [];
  for (let n = 0; n < chunks - 1; n++) {
    let chain = chunkOf(bytes, n * CHUNK, n, false);
    for (let total = n + 1; !(total & 1); total >>= 1) chain = join(stack.pop(), chain, false);
    stack.push(chain);
  }
  let chain = chunkOf(bytes, (chunks - 1) * CHUNK, chunks - 1, chunks === 1);
  while (stack.length) chain = join(stack.pop(), chain, stack.length === 0);
  return Buffer.from(chain.buffer).toString("hex");
}
