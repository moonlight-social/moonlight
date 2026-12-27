import { DatabaseSync } from "node:sqlite";

export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  function ran(sql, given) {
    const asked = db.prepare(sql), names = new Set(sql.match(/\?\d+/g));
    if (names.size !== given.length) throw new Error(`D1_ERROR: Wrong number of parameter bindings for SQL query: ${sql}`);
    if (given.some((one) => one === undefined || typeof one === "boolean")) throw new Error("D1_TYPE_ERROR");
    try { return { success: true, results: asked.all(...given).map((row) => ({ ...row })), meta: {} }; } catch (e) { throw new Error(`D1_ERROR: ${e.message}: SQLITE_CONSTRAINT`); }
  }
  const prepared = (sql, given = []) => ({ sql, given, bind: (...values) => prepared(sql, values), all: async () => ran(sql, given), run: async () => ran(sql, given), first: async () => ran(sql, given).results[0] ?? null });
  return {
    db, prepare: (sql) => prepared(sql),
    async batch(list) {
      db.exec("begin immediate");
      try { const done = list.map((one) => ran(one.sql, one.given)); db.exec("commit"); return done; } catch (e) { db.exec("rollback"); throw e; }
    },
  };
}
