export const followed = ({ count, name }) => (count === 1 ? `${name || "Someone"} followed you` : `${count.toLocaleString()} new followers`);

export function accountsOn({ h, btn, round, avatar, ico, call, ring, nameOf, ui, state, render, tell }) {
  const inside = h("div"), sheet = h("dialog", { class: "tip", "aria-label": "Accounts", tabIndex: -1 }, inside);
  const heard = new Map(), asked = new Set();
  let drawn = "", rung = null, moving = false;
  document.body.append(sheet);
  const all = () => state()?.accounts ?? [], others = () => all().filter((one) => !one.mine), several = () => all().length > 1, mine = () => all().find((one) => one.mine);
  const called = (one) => one?.name || "New account", counted = (one) => one.chats.reduce((sum, chat) => sum + chat.unread, 0) + one.asks.length + one.joined.count;
  const face = (one, small) => avatar(one.mine ? { key: "me", tone: `account ${one.id}`, name: one.name, page: true } : { key: `account ${one.id}`, name: one.name, faceId: one.faceId, page: true, account: one.id }, small);
  const badge = (count) => (count ? h("span", { class: "badge", text: String(count), "aria-label": `${count} new` }) : null);
  const busy = () => moving || ["in", "out", "on"].includes(state()?.call?.state);

  function enter(key) {
    moving = true;
    localStorage.setItem("key", key);
    history.replaceState(null, "", "/");
    location.reload();
  }
  async function ask(action, body = {}) {
    const r = await call(action, body).catch(() => null), told = r ? await r.json() : { error: "Moonlight isn't answering" };
    if (r?.ok) return told;
    ui.note = told.error;
    sheet.close();
    render();
    return null;
  }
  async function move(action, body) {
    if (busy()) return;
    const told = await ask(action, body);
    if (told) enter(told.key);
  }
  const open = () => { drawn = ""; draw(true); sheet.showModal(); sheet.focus(); };
  const row = (one) => h("button", { type: "button", class: "account", "aria-current": one.mine ? "true" : undefined, disabled: busy() && !one.mine, onclick: () => (one.mine ? sheet.close() : move("account-key", { id: one.id })) },
    face(one), h("span", { class: "grow any" }, h("strong", { text: called(one) }), one.username ? h("small", { class: "soft", text: `@${one.username}` }) : null), one.mine ? ico("tick") : badge(counted(one)));

  function draw(opening = false) {
    if (!opening && !sheet.open) return;
    const now = JSON.stringify([all(), busy(), ui.faces, ui.mine]);
    if (now === drawn) return;
    drawn = now;
    inside.replaceChildren(h("header", {}, h("h2", { text: "Accounts" }), round("close", "Close", () => sheet.close(), "bare")),
      h("div", { class: "accounts" }, all().map(row), h("button", { type: "button", class: "account", disabled: busy(), onclick: () => move("account-add") }, h("span", { class: "av add" }, ico("plus")), h("strong", { text: "Add account" }))));
  }

  const opener = (cls) => (mine() ? h("button", { type: "button", class: cls, "aria-label": `Accounts, ${called(mine())}`, "aria-haspopup": "dialog", onclick: open }, face(mine(), true), h("span", { class: "any", text: called(mine()) }), badge(waiting())) : null);
  const mark = () => { const count = badge(waiting()); count?.classList.add("narrow"); return count; };
  const waiting = () => others().reduce((sum, one) => sum + counted(one), 0);
  const ringing = () => (state()?.call ? null : others().find((one) => one.call?.state === "in"));

  async function decline(one) {
    const told = await ask("account-key", { id: one.id });
    if (told) await call("call-end", { call: one.call.id }, undefined, told.key).catch(() => {});
  }
  function bar() {
    const one = ringing();
    return one ? h("div", { class: "callbar", role: "alert" }, avatar({ key: one.call.key, name: one.call.name, page: true }, true), h("span", { class: "grow" }, h("strong", { text: nameOf(one.call) }), h("span", { class: "small soft one", text: `Calling ${called(one)}` })), btn("Switch", () => move("account-key", { id: one.id }), "red"), round("call", "Decline", () => decline(one), "red end")) : null;
  }

  function hear() {
    const one = ringing(), id = one?.call.id ?? null;
    if (id !== rung) {
      if (id) { ring("in"); if (document.hidden) tell("call", id, `${nameOf(one.call)} is calling`, called(one)); } else if (!state().call) ring("");
      rung = id;
    }
    for (const account of others()) {
      const before = heard.get(account.id), now = Object.fromEntries([...account.chats.map((chat) => [chat.key, chat.unread]), ["", account.joined.count]]);
      if (before && account.joined.count > before[""]) tell("followers", Date.now(), followed(account.joined), called(account));
      if (before) for (const chat of account.chats) if (chat.unread > (before[chat.key] ?? 0)) tell(chat.key, chat.at, `New message from ${nameOf(chat)}`, called(account));
      heard.set(account.id, now);
      for (const request of account.asks) if (!asked.has(request.id)) { asked.add(request.id); if (document.hidden) tell("ai", request.id, `Your AI asks: ${request.title}`, called(account)); }
    }
  }
  const lenders = () => others().filter((one) => one.cloud);

  return { draw, hear, bar, opener, mark, several, enter, next: () => others()[0], lenders, called: () => called(mine()), callId: () => ringing()?.call.id ?? "", cancel: () => (several() ? btn("Cancel", () => move("account-cancel")) : null), moving: () => moving };
}
