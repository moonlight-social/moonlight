import { Worker } from "node:worker_threads";

const DAY = 86_400_000, WORK_TEXT = 60, REMEMBERED = 5000;
export const COST = { parts: 4, bits: 7 };
export const dayOf = (at = Date.now()) => Math.floor(at / DAY);
export const onTopic = (topic, pub, day) => `topic ${topic.toString("hex")} ${pub} ${day}`;
export const toPerson = (from, to) => `ask ${from} ${to}`;

export function startStamps(cost = COST) {
  const asked = new Map(), making = new Map(), known = new Map();
  let worker = null, last = 0, stopped = false;
  function begin() {
    worker = new Worker(new URL("./stamp-work.js", import.meta.url), { workerData: cost });
    worker.unref();
    worker.on("message", ({ id, answer }) => { asked.get(id)?.resolve(answer); asked.delete(id); });
    const ended = (now) => (e) => {
      if (worker === now) worker = null;
      for (const one of asked.values()) one.reject(e instanceof Error ? e : new Error("The calculation stopped"));
      asked.clear();
    };
    worker.on("error", ended(worker));
    worker.on("exit", ended(worker));
  }
  function ask(about, work) {
    if (stopped) return Promise.reject(new Error("Moonlight is stopping"));
    if (!worker) begin();
    const one = Promise.withResolvers(), id = ++last;
    asked.set(id, one);
    worker.postMessage({ id, about, work });
    return one.promise;
  }
  return {
    make(about) {
      if (!making.has(about)) making.set(about, ask(about).finally(() => making.delete(about)));
      return making.get(about);
    },
    async holds(about, work) {
      if (typeof work !== "string" || !work || work.length > WORK_TEXT) return false;
      const name = `${about} ${work}`;
      if (!known.has(name)) {
        const answer = await ask(about, work).catch(() => null);
        if (answer === null) return false;
        known.set(name, answer);
        if (known.size > REMEMBERED) known.delete(known.keys().next().value);
      }
      return known.get(name);
    },
    async stop() { stopped = true; await worker?.terminate(); },
  };
}
