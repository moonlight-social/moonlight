import { linkOf, looksLike, NAME_MOST } from "./handle.js";

export const tidyTyped = (text) => text.trim().toLowerCase().replace(/^[@＠]/u, "");

export function usernamesOn({ h, btn, round, field, ico, avatar, act, call, copy, copyKey, start, go, render, ui, state, lenders }) {
  ui.found = {};
  const handleText = (handle) => h("strong", { class: "handle", text: handle });
  const kindMark = (icon, text) => h("span", { class: "sort tiny soft" }, ico(icon, 16), text);
  const warning = (text) => h("p", { class: "alike small", role: "note" }, ico("alert", 18), h("span", { class: "grow", text }));

  function alikeLine(sure, ...said) {
    const names = said.filter(Boolean), known = state().people.find((p) => !p.follower && [p.name, p.username?.slice(1)].filter(Boolean).some((one) => names.some((name) => looksLike(name, one))));
    return known ? warning(`${sure && known.signed ? "Not" : "May not be"} your contact ${known.name || known.username}`) : null;
  }

  const TOLD = {
    both: () => "Confirmed: links to this username", silent: () => "Doesn't link to this username", moved: (one) => (one.to ? `Moves to ${one.to}` : "Moves to another site"),
    private: () => "Not a public website", large: () => "Page too large to check", slow: () => "Took too long", away: () => "Couldn't open the site",
  };
  function siteRow({ site, siteCheck: found }, ask) {
    if (!site) return null;
    const busy = found?.state === "checking", told = found && !busy ? TOLD[found.state](found) : null;
    return h("div", { class: "site" }, ico("globe", 18),
      h("span", { class: "grow" }, h("a", { href: `https://${site}/`, target: "_blank", rel: "noreferrer noopener", text: site }), h("br"),
        h("span", { class: found?.state === "both" ? "sort tiny" : "tiny soft", role: "status" }, found?.state === "both" ? ico("tick", 16) : null, busy ? "Checking…" : told ?? "The site sees your internet address")),
      busy ? null : btn(told ? "Check again" : "Check", () => act("username-check", ask)));
  }

  function faceFor(o) {
    const kept = ui.found[o.name];
    if (kept && kept.id === o.face) return kept.src;
    if (kept?.src) URL.revokeObjectURL(kept.src);
    if (!o.face) { delete ui.found[o.name]; return null; }
    const mine = (ui.found[o.name] = { id: o.face, src: null });
    call("username-picture", { name: o.name }).then(async (r) => { if (r.ok && ui.found[o.name] === mine) { mine.src = URL.createObjectURL(await r.blob()); render(); } }).catch(() => {});
    return null;
  }
  const faceOf = (o) => { const key = `@${o.name}`; ui.faces[key] = { id: o.face, src: faceFor(o) }; return avatar({ key, name: o.called || o.now, faceId: o.face, page: true }); };
  async function follow(o) {
    const r = await call("username-follow", { name: o.name }).catch(() => null);
    ui.note = r?.ok ? "" : r ? (await r.json()).error : "Moonlight isn't answering";
    render();
  }

  const WORDS = { looking: "Looking…", none: "Nobody has this username", away: "Couldn't look it up", self: "This is you", blocked: "You blocked this person" };
  const formerLine = (o) => {
    if (o.former === undefined) return null;
    const known = state().people.find((p) => p.key === o.formerKey), was = known?.name || o.former;
    return warning(`@${o.name} has changed hands. It used to be ${known && !known.follower ? "your contact " : ""}${was || "someone else"}.`);
  };
  function result(o) {
    const known = o.key && state().people.find((one) => one.key === o.key);
    if (o.state === "contact" && known) return h("div", { class: "plain" }, avatar(known), h("span", { class: "grow" }, h("strong", { text: known.name || "Someone" }), h("br"), h("span", { class: "small soft", text: "Your contact" })), btn("Open", () => go("chat", known.key)));
    if (!["found", "following"].includes(o.state)) return h("div", { class: "head" }, h("p", { class: "small soft", role: "status", text: WORDS[o.state] }), o.state === "away" ? btn("Try again", () => act("topic-add", { word: `@${o.name}` })) : null);
    return h("div", { class: "person" },
      h("div", { class: "plain" }, faceOf(o), h("span", { class: "grow" }, h("strong", { text: o.called || `@${o.now}` }), o.called ? [h("br"), h("span", { class: "handle soft", text: `@${o.now}` })] : null)),
      o.now !== o.name ? h("p", { class: "small soft", text: `Was @${o.name}` }) : null,
      formerLine(o),
      o.state === "found" && !state().people.some((p) => p.key === o.formerKey && !p.follower) ? alikeLine(true, o.called, o.now) : null,
      o.text ? h("p", { class: "body small", text: o.text }) : null,
      siteRow(o, { name: o.name }),
      h("div", { class: "acts foot" },
        o.state === "following" ? h("span", { class: "small soft", text: "Following" }) : o.follow ? btn("Follow", () => follow(o)) : null,
        o.waits ? h("span", { class: "small soft", text: "Asked, waiting" }) : o.asks ? btn("Ask to connect", () => start(() => act("username-ask", { name: o.name })), "red") : null));
  }
  const sought = () => state().sought.map((o) => h("section", { class: "topic username" },
    h("div", { class: "trow" }, h("span", { class: "grow any" }, kindMark("at", "Username"), handleText(`@${o.name}`)), copyKey(`@${o.name}`), round("close", "Remove", () => act("username-drop", { name: o.name }))),
    result(o)));

  function nameField(value, about, keep, titled) {
    const at = h("small", {}), tell = (name) => { at.textContent = name && titled ? linkOf(name).slice(8) : about; };
    const input = h("input", { type: "text", name: "username", "aria-label": "Username", "data-keep": keep, maxLength: NAME_MOST + 1, required: true, autocomplete: "off", autocapitalize: "off", spellcheck: false, value, oninput: () => tell(tidyTyped(input.value)) });
    tell(tidyTyped(document.querySelector(`[data-keep=${keep}]`)?.value ?? value));
    return h("label", { class: "field" }, titled ? h("b", { text: "Username" }) : null, h("span", { class: "joined" }, h("span", { class: "soft", text: "@" }), input), about || titled ? at : null);
  }

  const tokenField = (label) => field(label, h("input", { type: "password", name: "token", "data-keep": "cloud", autocomplete: "off", maxLength: 300, required: true, oninput: () => { if (ui.whichAccount || ui.web.accounts) { ui.whichAccount = ui.web.accounts = null; render(); } } }));
  const lent = () => { const from = lenders(); return ui.lender === "" ? null : from.find((one) => one.id === ui.lender) ?? from[0] ?? null; };
  function tokenFields(label, held = null) {
    const from = lenders(), now = lent();
    return [from.length ? field("Cloudflare token", h("select", { name: "from", onchange: (e) => { ui.lender = e.target.value; ui.whichAccount = ui.web.accounts = null; render(); } }, from.map((one) => h("option", { value: one.id, selected: one === now, text: `From ${one.name}` })), h("option", { value: "", selected: !now, text: "New token" }))) : null, ...(now ? [] : [held, tokenField(from.length ? "Paste your token" : label)])];
  }
  const wayIn = ({ token, account }) => (token ? { token: token.value, account: account?.value } : lent() && { from: lent().id });
  const accountField = (accounts) => field("Cloudflare account", h("select", { name: "account", "data-keep": "cloud-account" }, accounts.map(({ id, name }) => h("option", { value: id, text: name }))));
  const page = `https://dash.cloudflare.com/profile/api-tokens?${new URLSearchParams({ permissionGroupKeys: '[{"key":"page","type":"edit"},{"key":"account_settings","type":"read"}]', accountId: "*", zoneId: "all", name: "Moonlight" })}`;
  const inside = h("div"), sheet = h("dialog", { class: "tip", "aria-label": "Get a Cloudflare token", tabIndex: -1 }, inside);
  document.body.append(sheet);
  function steps(opened) {
    inside.replaceChildren(
      h("header", {}, h("h2", { text: "Get a Cloudflare token" }), round("close", "Close", () => sheet.close(), "bare")),
      h("div", { class: "paying steps" },
        h("ol", {}, [["Sign in to Cloudflare, or sign up free"], ["Press ", "Continue to summary"], ["Press ", "Create token"], ["Copy the token"], ["Come back here and paste it"]].map(([text, name]) => h("li", {}, text, name ? h("strong", { text: name }) : null))),
        opened ? h("button", { type: "button", class: "btn red", text: "Paste token", onclick: () => { sheet.close(); document.querySelector("[data-keep=cloud]")?.focus(); } }) : null,
        h("a", { class: opened ? "btn" : "btn red", href: page, target: "_blank", rel: "noopener noreferrer", text: opened ? "Open Cloudflare again" : "Open Cloudflare", onclick: () => setTimeout(() => steps(true)) })));
  }
  const getToken = () => btn("Get a token", () => { steps(false); sheet.showModal(); sheet.focus(); });

  const back = () => { ui.naming = ui.looks = ui.leaving = ui.whichAccount = null; render(); };
  const register = () => btn("Register username", () => { ui.naming = true; go("profile"); document.querySelector("[data-keep=username]")?.focus(); }, "red");
  function pick() {
    const { username: u, phone } = state();
    if (phone) return h("div", { class: "in" }, h("h2", { text: "Username" }), h("p", { class: "small soft", text: "Register it on your computer" }));
    if (!ui.naming) return h("div", { class: "in" }, h("h2", { text: "Username" }), h("div", { class: "acts" }, register()));
    const save = async (e) => {
      e.preventDefault();
      const { username } = e.target, name = tidyTyped(username.value);
      ui.reserving = true; render();
      const r = await call("username-reserve", { name, sure: ui.looks === name, ...(!u.hasToken && wayIn(e.target)) }).catch(() => null), told = r ? await r.json() : { error: "Moonlight isn't answering" };
      ui.reserving = false;
      ui.note = r?.ok ? "" : told.error;
      ui.looks = told.looks ? name : null;
      if (told.accounts) ui.whichAccount = told.accounts;
      if (r?.ok && !told.looks) { ui.whichAccount = null; for (const box of document.querySelectorAll("[data-keep=username], [data-keep^=cloud]")) box.removeAttribute("data-keep"); if (u.name && u.name !== name) ui.note = `${u.handle} is still yours`; ui.naming = null; }
      render();
    };
    return h("form", { class: "in", onsubmit: save }, h("h2", { text: "Username" }), nameField(u.name || u.suggested, "", "username"),
      ui.looks ? h("p", { class: "small", role: "status", text: `@${ui.looks} looks taken` }) : null,
      u.hasToken ? null : [...tokenFields("Paste your token", lenders().length ? null : h("div", { class: "head" }, h("span", { class: "grow" }, h("strong", { text: "Cloudflare token" })), getToken())), ui.whichAccount ? accountField(ui.whichAccount) : null],
      h("div", { class: "acts" }, h("button", { class: "btn red", disabled: Boolean(ui.reserving), text: ui.reserving ? "Registering…" : ui.looks ? "Try anyway" : "Register" }), u.hasToken || lent() || !lenders().length ? null : getToken(), btn("Cancel", back)));
  }
  const stateLine = (one) => one.trouble ?? (one.state === "waiting" ? "Waiting for Cloudflare" : one.state === "updating" ? "Updating…" : null);
  function leaving(one, last) {
    if (state().phone) return null;
    if (ui.leaving !== one.name) return round("trash", "Give up", () => { ui.leaving = one.name; render(); });
    return h("span", { class: "acts" }, btn("Give up", async () => { if (await act("username-give-up", { name: one.name, forget: one.refused })) { ui.leaving = null; if (last) ui.naming = null; render(); } }, "red"), btn("Keep", () => { ui.leaving = null; render(); }));
  }
  const leftLine = (one) => (ui.leaving === one.name ? (one.refused ? `Delete ${one.project} in Cloudflare first` : "Someone else could take it") : stateLine(one));
  function website(u) {
    if (!ui.editSite) return u.site ? h("div", { class: "own" }, siteRow(u, {}), h("div", { class: "acts" }, btn("Edit website", () => { ui.editSite = true; render(); }))) : h("div", { class: "acts" }, btn("Add website", () => { ui.editSite = true; render(); }));
    const site = h("input", { type: "text", "data-keep": "username-site", maxLength: 200, autocomplete: "off", autocapitalize: "off", spellcheck: false, placeholder: "yourwebsite.com", value: u.site });
    return h("form", { class: "webform", onsubmit: async (e) => { e.preventDefault(); if (await act("username-save", { site: site.value, shown: u.shown })) { ui.editSite = false; render(); } } },
      field("Your website", site, "Put your username link on its home page, so people can check it's you"), h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), btn("Cancel", () => { ui.editSite = false; render(); })));
  }
  function mine() {
    const { username: u, web } = state();
    if (!u.name || ui.naming) return h("section", { class: "card names" }, pick());
    const one = { ...u, name: u.name }, told = leftLine(one);
    return h("section", { class: "card names" }, h("div", { class: "in" },
      h("div", { class: "head" }, h("h2", { text: "Username" }), state().phone ? null : round("edit", "Change", () => { ui.naming = true; render(); })),
      h("div", { class: "head" }, h("span", { class: "grow" }, handleText(u.handle), told ? [h("br"), h("span", { class: "small soft", role: "status", text: told })] : null), web?.named && !u.kept.length ? null : leaving(one, true)),
      h("div", { class: "acts" }, btn(ui.copied === u.handle ? "Copied" : "Copy username", () => copy(u.handle), "red"), btn(ui.copied === u.link ? "Copied" : "Copy link", () => copy(u.link))),
      web ? null : h("label", { class: "check" }, h("input", { type: "checkbox", checked: u.shown, onchange: (e) => act("username-save", { site: u.site, shown: e.target.checked }) }), h("span", { class: "grow" }, "Show my name, photo and description")),
      website(u),
      u.kept.length ? h("div", { class: "kept" }, h("p", { class: "small soft", text: "Old usernames that still find you" }), u.kept.map((old) => { const line = leftLine(old); return h("div", { class: "head" }, h("span", { class: "grow" }, h("span", { class: "handle", text: `@${old.name}` }), line ? [h("br"), h("span", { class: "tiny soft", text: line })] : null), leaving(old)); })) : null));
  }

  function setting() {
    const { username: u, phone } = state();
    return h("div", {}, h("span", { class: "grow" }, u.name ? handleText(u.handle) : h("strong", { text: "Username" }), phone && !u.name ? [h("br"), h("span", { class: "small soft", text: "Register it on your computer" })] : null), u.name ? btn("Open", () => go("profile")) : phone ? null : register());
  }

  function tick() {
    const { username: u, hidden } = state();
    return u.name ? h("label", { class: hidden ? "check off" : "check" }, h("input", { type: "checkbox", checked: u.on, disabled: hidden, onchange: (e) => act("username-on", { on: e.target.checked }) }),
      h("span", { class: "grow", text: "Requests by username" })) : null;
  }

  const aboutThem = (p) => (p.username || p.lostName ? h("div", { class: "names" },
    p.lostName ? warning(`${p.lostName} now belongs to someone else`) : null,
    p.username ? h("div", { class: "trow" }, h("span", { class: "grow any" }, kindMark("at", "Username"), handleText(p.username)), copyKey(p.username)) : null, siteRow(p, { key: p.key })) : null);

  return { sought, mine, setting, tick, aboutThem, alikeLine, kindMark, nameField, tokenField, tokenFields, lent: () => Boolean(lent()), wayIn, accountField, getToken };
}
