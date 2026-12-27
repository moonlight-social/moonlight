import { chmodSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const SHOP_FILE = "shop.db", PAGE = 50;
const TABLES = `
create table if not exists product (id text primary key, at integer not null, body text not null);
create table if not exists orders (id text primary key, side text not null, who text not null, at integer not null, state text not null, session text, payment text, sent integer, looked integer not null default 0, unread integer not null default 0, body text not null, address text);
create index if not exists orders_at on orders (side, at desc);
create index if not exists orders_state on orders (state, looked);
create table if not exists said (id text primary key, about text not null, mine integer not null, kind text not null, text text not null, at integer not null, told integer not null);
create index if not exists said_about on said (about, at);
create index if not exists said_told on said (told) where told = 0;
create table if not exists kept (name text primary key, value text not null);`;
const rowOf = (row) => row && { ...JSON.parse(row.body), id: row.id, side: row.side, who: row.who, at: row.at, state: row.state, session: row.session, payment: row.payment, sent: row.sent, unread: row.unread === 1, address: row.address && JSON.parse(row.address) };
const lineOf = (row) => ({ ...row, mine: row.mine === 1, told: row.told === 1 });

export function openStore(folder) {
  const path = join(folder, SHOP_FILE), asked = new Map();
  let db = null;
  function open() {
    if (db) return db;
    db = new DatabaseSync(path);
    chmodSync(path, 0o600);
    db.exec("pragma secure_delete = on; pragma foreign_keys = on;");
    db.exec(TABLES);
    return db;
  }
  const ask = (sql) => { if (!asked.has(sql)) asked.set(sql, open().prepare(sql)); return asked.get(sql); };
  const has = () => Boolean(db) || existsSync(path);
  const all = (sql, ...given) => (has() ? ask(sql).all(...given) : []), one = (sql, ...given) => (has() ? ask(sql).get(...given) : undefined), run = (sql, ...given) => ask(sql).run(...given);
  function whole(work) {
    open().exec("begin immediate");
    try { const done = work(); db.exec("commit"); return done; } catch (e) { db.exec("rollback"); throw e; }
  }
  const kept = (name) => { const row = one("select value from kept where name = ?", name); return row ? JSON.parse(row.value) : undefined; };
  function saveOrder({ id, side, who = "", at, state, session = null, payment = null, sent = null, unread = false, address = null, looked: _, ...body }) {
    run("insert into orders (id, side, who, at, state, session, payment, sent, unread, body, address) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do update set who = excluded.who, at = excluded.at, state = excluded.state, session = excluded.session, payment = excluded.payment, sent = excluded.sent, unread = excluded.unread, body = excluded.body, address = excluded.address",
      id, side, who, at, state, session, payment, sent, unread ? 1 : 0, JSON.stringify(body), address && JSON.stringify(address));
  }
  return {
    has, whole, kept, saveOrder,
    keep: (name, value) => { if (value === undefined || value === null) run("delete from kept where name = ?", name); else run("insert into kept (name, value) values (?, ?) on conflict (name) do update set value = excluded.value", name, JSON.stringify(value)); },
    keptUnder: (start) => all("select name, value from kept where substr(name, 1, length(?1)) = ?1", start).map(({ name, value }) => [name.slice(start.length), JSON.parse(value)]),
    products: () => all("select id, at, body from product order by at desc").map(({ id, at, body }) => ({ ...JSON.parse(body), id, at })),
    saveProduct: ({ id, at, ...body }) => run("insert into product (id, at, body) values (?, ?, ?) on conflict (id) do update set at = excluded.at, body = excluded.body", id, at, JSON.stringify(body)),
    dropProduct: (id) => run("delete from product where id = ?", id),
    order: (id) => rowOf(one("select * from orders where id = ?", id)) ?? null,
    dropOrder: (id) => { run("delete from said where about = ?", id); run("delete from orders where id = ?", id); },
    orders({ side, state = "", query = "", before = null }) {
      const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`, { at = Number.MAX_SAFE_INTEGER, id = "" } = before ?? {};
      return all("select * from orders where side = ?1 and (at, id) < (?2, ?6) and state <> 'unpaid' and ?3 in ('', state) and (?4 = '%%' or body like ?4 escape '\\' or address like ?4 escape '\\' or id like ?4 escape '\\') order by at desc, id desc limit ?5", side, at, state, like, PAGE + 1, id).map(rowOf);
    },
    waiting: (side, most) => all("select * from orders where state = 'unpaid' and side = ? order by at desc limit ?", side, most).map(rowOf),
    unpaidBy: (who) => all("select * from orders where state = 'unpaid' and side = 'sold' and who = ?", who).map(rowOf),
    owes: (who, since) => Boolean(one("select 1 from orders where state = 'unpaid' and side = 'bought' and who = ? and at > ? limit 1", who, since)),
    leastLooked: (since, most) => all("select * from orders where side = 'sold' and state in ('paid', 'sent', 'cancelled') and at > ? order by looked limit ?", since, most).map(rowOf),
    looked: (id) => run("update orders set looked = ? where id = ?", Date.now(), id),
    unsent: () => all("select * from orders where side = 'sold' and state = 'paid' order by at limit 100").map(rowOf),
    newest: () => one("select max(at) as at from orders where side = 'sold' and state <> 'unpaid'")?.at ?? 0,
    unread: () => one("select count(*) as count from orders where unread = 1")?.count ?? 0,
    unreadIn: (side) => one("select count(*) as count from orders where unread = 1 and side = ?", side)?.count ?? 0,
    held: (side) => one("select count(*) as count from orders where side = ? and state <> 'unpaid'", side)?.count ?? 0,
    forget: (before) => run("update orders set address = null where side = 'sold' and address is not null and state in ('sent', 'cancelled', 'refunded') and coalesce(sent, at) < ?", before).changes,
    said: (about) => all("select * from said where about = ? order by at, rowid limit 500", about).map(lineOf),
    saidOne: (id) => { const row = one("select * from said where id = ?", id); return row && lineOf(row); },
    say: ({ id, about, mine, kind, text, at, told }) => run("insert into said (id, about, mine, kind, text, at, told) values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing", id, about, mine ? 1 : 0, kind, text, at, told ? 1 : 0).changes === 1,
    heard: (id) => run("update said set told = 1 where id = ?", id),
    owed: () => all("select said.*, orders.who as who from said join orders on orders.id = said.about where said.told = 0 order by said.at limit 200").map(lineOf),
    everything: () => ({ product: all("select * from product"), orders: all("select * from orders where state <> 'unpaid'"), said: all("select * from said"), kept: all("select * from kept") }),
    restore: (rows) => whole(() => {
      for (const { id, at, body } of rows.product) run("insert into product (id, at, body) values (?, ?, ?) on conflict (id) do nothing", id, at, body);
      for (const o of rows.orders) run("insert into orders (id, side, who, at, state, session, payment, sent, looked, unread, body, address) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing", o.id, o.side, o.who, o.at, o.state, o.session, o.payment, o.sent, o.looked, o.unread, o.body, o.address);
      for (const m of rows.said) run("insert into said (id, about, mine, kind, text, at, told) values (?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing", m.id, m.about, m.mine, m.kind, m.text, m.at, m.told);
      for (const { name, value } of rows.kept) if (name === "since") { const now = kept("since"); run("insert into kept (name, value) values (?, ?) on conflict (name) do update set value = excluded.value", name, JSON.stringify(Math.min(now ?? Infinity, JSON.parse(value)))); } else if (name !== "walk") run("insert into kept (name, value) values (?, ?) on conflict (name) do nothing", name, value);
    }),
    dropStale: (before) => { if (has()) run("delete from orders where side = 'bought' and state = 'unpaid' and at < ?", before); },
    clear() { asked.clear(); db?.close(); db = null; rmSync(path, { force: true }); },
    close() { asked.clear(); db?.close(); db = null; },
  };
}
