export function leaveOn({ h, btn, round, field, two, many, call, wordmark, scene, several, enter, state }) {
  const inside = h("div"), sheet = h("dialog", { class: "tip", tabIndex: -1 }, inside);
  const title = () => (several() ? "Delete this account" : "Delete Moonlight");
  let now = null, over = false;
  document.body.append(sheet);
  sheet.addEventListener("cancel", (e) => { if (now?.busy) e.preventDefault(); });
  const close = () => { if (!now?.busy) sheet.close(); };
  const nameOf = () => state().name || "Moonlight";

  function open() {
    now = { typed: "", keep: false, keepNames: false, left: [], done: false, wrong: "", busy: false };
    draw();
    sheet.setAttribute("aria-label", title());
    sheet.showModal();
    sheet.focus();
  }
  const tick = (what, label) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: now[what], disabled: now.busy, onchange: (e) => { now[what] = e.target.checked; draw(); } }), h("span", { class: "grow", text: label }));

  function goes() {
    const { username: u, web, subscriptions, pay } = state(), names = [u.name, ...u.kept.map((one) => one.name)].filter(Boolean).map((name) => `@${name}`);
    return [
      now.keep ? null : "Your messages, posts, contacts and keys",
      web ? "Your public page" : null,
      names.length && !(now.keep && now.keepNames) ? `${names.join(" and ")}, which anyone can then take` : null,
      subscriptions ? `${many(subscriptions, "subscription")} people pay you for` : null,
      pay && !now.keep ? "Your Stripe key" : null,
      "Access from your other devices",
    ].filter(Boolean);
  }

  async function erase(e) {
    e.preventDefault();
    now.busy = true;
    now.wrong = "";
    draw();
    let r, told;
    try { r = await call("moonlight-delete", { name: now.typed, keep: now.keep, keepNames: now.keepNames, done: now.done ? now.left.map((one) => one.text) : [] }); told = await r.json(); } catch { told = { error: "Moonlight didn't answer" }; }
    now.busy = false;
    if (r?.ok) return finish(told);
    if (told.left) { now.left = told.left; now.done = false; }
    now.wrong = told.left ? "" : told.error;
    draw();
  }

  function finish({ root, copy, rest, next }) {
    over = true;
    if (next) localStorage.setItem("key", next.key); else localStorage.clear();
    sheet.close();
    const app = document.getElementById("app"), place = (title, path) => (path ? h("div", {}, two(title, path)) : null);
    app.toggleAttribute("data-bare", true);
    app.replaceChildren(h("div", { class: "main side" }, scene("tall"), h("div", { class: "pad" }, h("h1", {}, wordmark()), h("p", { role: "status", text: next ? "The account is deleted." : "Moonlight is deleted." }),
      h("div", { class: "box" }, place("Put this folder in the bin", root), place("Your copy", copy), place("Files that aren't Moonlight's are still in", rest)), next ? h("div", { class: "acts" }, btn(`Open ${next.name || "New account"}`, () => enter(next.key), "red")) : null)));
  }

  function draw() {
    const { username: u } = state(), typing = document.activeElement?.name === "confirm", go = h("button", { class: "btn red big", text: now.busy ? "Deleting…" : title() });
    const mark = () => { go.disabled = now.busy || now.typed.trim() !== nameOf() || (now.left.length > 0 && !now.done); };
    const name = h("input", { type: "text", name: "confirm", autocomplete: "off", spellcheck: false, value: now.typed, disabled: now.busy, oninput: () => { now.typed = name.value; mark(); } });
    mark();
    inside.replaceChildren(h("header", {}, h("h2", { text: title() }), round("close", "Close", close, "bare")),
      h("form", { onsubmit: (e) => { now.typed = now.typed.trim(); erase(e); } },
        h("div", {}, h("b", { text: now.keep ? "This goes" : "This goes for good" }), h("ul", { class: "goes" }, goes().map((text) => h("li", { text })))),
        h("p", { class: "small soft", text: "Messages and posts other people already have stay with them." }),
        tick("keep", "Keep a copy in Downloads"),
        now.keep && u.name ? tick("keepNames", u.kept.length ? "Keep my usernames" : `Keep @${u.name}`) : null,
        now.left.length ? h("div", { class: "goes" }, h("b", { text: "Do these first" }), now.left.map((one) => (one.url ? h("a", { href: one.url, target: "_blank", rel: "noopener noreferrer", text: one.text }) : h("span", { text: one.text }))), tick("done", "I've done these")) : null,
        field(`Type ${nameOf()} to confirm`, name),
        now.wrong ? h("p", { class: "wrong", role: "alert", text: now.wrong }) : null, go));
    if (typing) name.focus();
  }

  return { over: () => over, busy: () => Boolean(now?.busy), row: () => h("div", {}, two(title(), several() ? null : "Everything on this computer and online"), round("trash", title(), open)) };
}
