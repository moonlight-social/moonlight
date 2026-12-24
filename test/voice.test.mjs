import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../public/voice.js", import.meta.url), "utf8");
function load(rate) {
  const made = {};
  class AudioWorkletProcessor { constructor() { const sent = []; this.port = { sent, postMessage: (m) => sent.push(m) }; } }
  new Function("registerProcessor", "AudioWorkletProcessor", "sampleRate", source)((name, cls) => { made[name] = cls; }, AudioWorkletProcessor, rate);
  return made;
}
function through(rate, hz, level, seconds) {
  const { mic, ear } = load(rate), m = new mic(), e = new ear(), heard = [];
  let passed = 0;
  for (let at = 0; at < rate * (seconds + 0.5); at += 128) {
    m.process([[Float32Array.from({ length: 128 }, (_, i) => (at < rate * seconds ? level * Math.sin((2 * Math.PI * hz * (at + i)) / rate) : 0))]]);
    for (; passed < m.port.sent.length; passed++) e.port.onmessage({ data: m.port.sent[passed] });
    const out = new Float32Array(128);
    e.process([], [[out]]);
    heard.push(...out);
  }
  return { chunks: m.port.sent, heard, levels: e.port.sent };
}
const loudness = (xs) => Math.sqrt(xs.reduce((sum, x) => sum + x * x, 0) / xs.length);
const pitch = (xs, rate) => (xs.slice(1).filter((x, i) => x >= 0 && xs[i] < 0).length * rate) / xs.length;

for (const rate of [48000, 44100]) {
  test(`a tone spoken at ${rate} samples a second is heard at the same pitch and loudness`, () => {
    const { chunks, heard, levels } = through(rate, 440, 0.5, 1), start = heard.findIndex((x) => x !== 0), voiced = heard.slice(rate * 0.3, rate * 0.9);
    assert.ok(chunks.length >= 24 && chunks.every((c) => c instanceof Uint8Array && c.length === 960), "sound is sent in parts of 60 ms, one byte a sample");
    assert.ok(start / rate > 0.1 && start / rate < 0.2, `the sound starts ${start / rate} s late`);
    assert.ok(Math.abs(pitch(voiced, rate) - 440) < 3, `pitch ${pitch(voiced, rate)}`);
    assert.ok(Math.abs(loudness(voiced) / (0.5 / Math.SQRT2) - 1) < 0.05, `loudness ${loudness(voiced)}`);
    assert.ok(heard.every((x) => Number.isFinite(x) && Math.abs(x) <= 1), "every sample is a number in range");
    assert.ok(Math.abs(Math.max(...levels) / (0.5 / Math.SQRT2) - 1) < 0.05 && levels.at(-1) === 0, `the level follows the voice, then falls to nothing: ${levels.map((x) => x.toFixed(2))}`);
    assert.ok(loudness(heard.slice(-rate / 10)) < 0.01, `and near silence follows once the sound stops: ${loudness(heard.slice(-rate / 10))}`);
    console.log(rate, "starts", (start / rate).toFixed(3), "pitch", pitch(voiced, rate).toFixed(1), "loudness", loudness(voiced).toFixed(4), "of", (0.5 / Math.SQRT2).toFixed(4), "tail", loudness(heard.slice(-rate / 10)).toFixed(5));
  });
}

test("sound that arrives late is dropped so the delay can't grow", () => {
  const { ear } = load(48000), e = new ear();
  for (let i = 0; i < 50; i++) e.port.onmessage({ data: new Uint8Array(960).fill(0xff) });
  assert.ok(e.held <= 16000 * 0.6, `${e.held} samples held`);
});

test("nothing plays until a tenth of a second has arrived", () => {
  const { ear } = load(48000), e = new ear(), out = new Float32Array(128);
  e.port.onmessage({ data: new Uint8Array(960).fill(0x10) });
  e.process([], [[out]]);
  assert.equal(loudness([...out]), 0);
  e.port.onmessage({ data: new Uint8Array(960).fill(0x10) });
  e.process([], [[out]]);
  assert.ok(loudness([...out]) > 0);
});
