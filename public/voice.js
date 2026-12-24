const RATE = 16000, CHUNK = 960;
const toMu = (x) => {
  const v = Math.min(32635, Math.abs(Math.round(x * 32767))) + 132;
  let exp = 7;
  for (let mask = 0x4000; (v & mask) === 0 && exp > 0; exp--, mask >>= 1);
  return ~((x < 0 ? 0x80 : 0) | (exp << 4) | ((v >> (exp + 3)) & 0x0f)) & 0xff;
};
const fromMu = (byte) => {
  const b = ~byte & 0xff, v = (((b & 0x0f) << 3) + 132) << ((b >> 4) & 7);
  return (b & 0x80 ? 132 - v : v - 132) / 32768;
};

registerProcessor("mic", class extends AudioWorkletProcessor {
  constructor() {
    super();
    Object.assign(this, { step: sampleRate / RATE, at: 0, sum: 0, n: 0, out: new Uint8Array(CHUNK), fill: 0 });
  }
  process(inputs) {
    for (const x of inputs[0][0] ?? []) {
      this.sum += x;
      this.n++;
      if (++this.at < this.step) continue;
      this.at -= this.step;
      this.out[this.fill++] = toMu(this.sum / this.n);
      this.sum = this.n = 0;
      if (this.fill < CHUNK) continue;
      this.port.postMessage(this.out, [this.out.buffer]);
      this.out = new Uint8Array(CHUNK);
      this.fill = 0;
    }
    return true;
  }
});

registerProcessor("ear", class extends AudioWorkletProcessor {
  constructor() {
    super();
    Object.assign(this, { step: RATE / sampleRate, queue: [], held: 0, head: null, i: 0, at: 0, before: 0, now: 0, primed: false, power: 0, counted: 0 });
    this.port.onmessage = ({ data }) => {
      this.queue.push(data);
      this.held += data.length;
      if (this.held > RATE * 0.6) while (this.held > RATE * 0.2 && this.queue.length > 1) this.held -= this.queue.shift().length;
    };
  }
  next() {
    if (!this.head || this.i >= this.head.length) {
      this.head = this.queue.shift();
      this.i = 0;
      if (!this.head) return null;
    }
    this.held--;
    return fromMu(this.head[this.i++]);
  }
  process(inputs, outputs) {
    const out = outputs[0][0];
    if (!this.primed && this.held < RATE * 0.12) return true;
    this.primed = true;
    for (let k = 0; k < out.length; k++) {
      for (this.at += this.step; this.at >= 1; this.at--) {
        const x = this.next();
        if (x === null) {
          Object.assign(this, { primed: false, at: 0, power: 0, counted: 0 });
          this.port.postMessage(0);
          return true;
        }
        this.before = this.now;
        this.now = x;
      }
      out[k] = this.before + (this.now - this.before) * this.at;
      this.power += out[k] * out[k];
    }
    this.counted += out.length;
    if (this.counted >= sampleRate / 4) {
      this.port.postMessage(Math.sqrt(this.power / this.counted));
      this.power = this.counted = 0;
    }
    return true;
  }
});
