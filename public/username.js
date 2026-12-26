import { looksLike, NAME_MOST } from "./handle.js";

const FACE_SIDE = 64, FACE_MOST = 2500;
const partsOf = (handle) => { const at = handle.lastIndexOf("."); return at < 0 ? ["@", handle.slice(1)] : [handle.slice(0, at + 1), handle.slice(at + 1)]; };
const codeIn = (p) => (p.username ? partsOf(p.username)[1] : null);

export function usernamesOn({ h, btn, round, field, ico, avatar, act, call, copy, copyKey, start, go, render, ui, state }) {
  ui.found = {};
  const handleText = (handle) => { const [name, code] = partsOf(handle); return h("span", { class: "handle" }, h("strong", { text: name }), h("span", { class: "soft", text: code })); };
  const kindMark = (icon, text) => h("span", { class: "sort tiny soft" }, ico(icon, 16), text);
  const proven = () => h("span", { class: "sort tiny soft" }, ico("key", 16), "Key matches");

  function alikeLine(...said) {
    const [{ code = null }] = said.splice(0, 1), names = said.filter(Boolean);
    const known = state().people.find((p) => !(code && codeIn(p) === code) && [p.name, p.username && partsOf(p.username)[0]].filter(Boolean).some((one) => names.some((name) => looksLike(name, one))));
    if (!known) return null;
    return h("p", { class: "alike small", role: "note" }, ico("alert", 18), h("span", { class: "grow", text: code && codeIn(known) ? `Not your contact ${known.name}` : `May not be your contact ${known.name}` }));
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
    const kept = ui.found[o.code];
    if (kept && kept.id === o.face) return kept.src;
    if (kept?.src) URL.revokeObjectURL(kept.src);
    if (!o.face) { delete ui.found[o.code]; return null; }
    const mine = (ui.found[o.code] = { id: o.face, src: null });
    call("username-picture", { code: o.code }).then(async (r) => { if (r.ok && ui.found[o.code] === mine) { mine.src = URL.createObjectURL(await r.blob()); render(); } }).catch(() => {});
    return null;
  }
  const faceOf = (o) => { ui.faces[o.code] = { id: o.face, src: faceFor(o) }; return avatar({ key: o.code, name: o.name, faceId: o.face, online: o.state === "found" }); };

  const WORDS = { looking: "Looking…", none: "Offline, or not findable", self: "This is you", blocked: "You blocked this person" };
  function result(o) {
    if (o.state === "contact") {
      const p = state().people.find((one) => one.key === o.key);
      return p ? h("div", { class: "plain" }, avatar(p), h("span", { class: "grow" }, h("strong", { text: p.name || "Someone" }), h("br"), h("span", { class: "small soft", text: "Your contact" })), btn("Open", () => go("chat", p.key))) : null;
    }
    if (!o.pub) return h("p", { class: "small soft", role: "status", text: WORDS[o.state] });
    return h("div", { class: "person" },
      h("div", { class: "plain" }, faceOf(o), h("span", { class: "grow" }, h("strong", { text: o.name || "Someone" }), h("br"), handleText(o.username), h("br"), proven()), o.state === "gone" ? h("span", { class: "small soft", text: "Offline" }) : null),
      o.old ? h("p", { class: "small soft", text: `You typed ${partsOf(o.typed)[0].slice(0, -1)}` }) : null,
      alikeLine({ code: o.code }, o.name, partsOf(o.username)[0]),
      o.text ? h("p", { class: "body small", text: o.text }) : null,
      siteRow(o, { code: o.code }),
      h("div", { class: "acts foot" }, o.asked || o.waits ? h("span", { class: "small soft", text: "Asked, waiting" })
        : o.state === "found" ? [o.open ? btn("Follow", () => start(() => act("follow", { pub: o.pub }))) : null, btn("Ask to connect", () => start(() => act("ask", { pub: o.pub })), "red")] : null));
  }
  const shownFor = (o) => o.username ?? state().people.find((p) => p.key === o.key)?.username ?? o.typed;
  const sought = () => state().sought.map((o) => h("section", { class: "topic username" },
    h("div", { class: "trow" }, h("span", { class: "grow any" }, kindMark("at", "Username"), o.pub ? null : handleText(shownFor(o))), copyKey(shownFor(o)), round("close", "Remove", () => act("username-drop", { code: o.code }))),
    result(o)));

  function mine() {
    const { username: u } = state();
    if (u.name && !ui.editName) return h("section", { class: "card names" }, h("div", { class: "in" },
      h("div", { class: "head" }, h("h2", { text: "Username" }), btn("Edit", () => { ui.editName = true; render(); })),
      handleText(u.handle),
      siteRow(u, { code: u.code }),
      h("div", { class: "acts" }, btn(ui.copied === u.handle ? "Copied" : "Copy username", () => copy(u.handle), "red"), btn(ui.copied === u.link ? "Copied" : "Copy link", () => copy(u.link))),
      u.on ? null : h("div", { class: "head" }, h("span", { class: "small soft", text: "Not findable yet" }), btn("Privacy", () => go("visibility")))));
    const name = h("input", { type: "text", "data-keep": "username", maxLength: NAME_MOST, required: true, autocomplete: "off", autocapitalize: "off", spellcheck: false, value: u.name || u.suggested });
    const site = h("input", { type: "text", "data-keep": "username-site", maxLength: 200, autocomplete: "off", autocapitalize: "off", spellcheck: false, placeholder: "rowan.example", value: u.site });
    const save = async (e) => { e.preventDefault(); if (await act("username-save", { name: name.value.trim().replace(/^@/, "").toLowerCase(), site: site.value })) { ui.editName = false; render(); } };
    return h("section", { class: "card names" }, h("form", { class: "in", onsubmit: save }, h("h2", { text: "Username" }),
      field("Name", h("span", { class: "joined" }, h("span", { class: "soft", text: "@" }), name), `Then your code: .${u.code}`),
      field("Website", site, "Put your username link on its home page"),
      h("div", { class: "acts" }, h("button", { class: "btn red", text: "Save" }), u.name ? btn("Cancel", () => { ui.editName = false; render(); }) : null)));
  }

  function tick() {
    const { username: u, hidden } = state();
    return h("label", { class: hidden ? "check off" : "check" }, h("input", { type: "checkbox", checked: u.on, disabled: hidden, onchange: async (e) => {
      if (u.name) return void (await act("username-on", { on: e.target.checked }));
      go("profile");
      Object.assign(ui, { editName: true, note: "Pick a username first" });
      render();
    } }), h("span", { class: "grow" }, "Findable by username", h("br"), h("span", { class: "small soft", text: "Shows your name, description, photo and website" })));
  }

  const aboutThem = (p) => (p.username ? h("div", { class: "names" }, h("div", { class: "trow" }, h("span", { class: "grow any" }, kindMark("at", "Username"), handleText(p.username)), copyKey(p.username)), siteRow(p, { key: p.key })) : null);

  let drawing = false;
  const failed = new Set();
  async function sendFace() {
    const { username: u } = state();
    if (!u.wantsFace || drawing || failed.has(u.wantsFace)) return;
    drawing = true;
    try {
      const r = await call("my-photo", {}), picture = r.ok && (await createImageBitmap(await r.blob()));
      if (!picture) throw new Error();
      const canvas = h("canvas", { width: FACE_SIDE, height: FACE_SIDE }), ctx = canvas.getContext("2d"), side = Math.min(picture.width, picture.height);
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, FACE_SIDE, FACE_SIDE);
      ctx.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 4, side, side, 0, 0, FACE_SIDE, FACE_SIDE);
      let small = null;
      for (const quality of [0.85, 0.7, 0.55, 0.4, 0.25]) if (small === null || small.size > FACE_MOST) small = await new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (!(await call("username-face", small, "image/jpeg")).ok) failed.add(u.wantsFace);
    } catch { failed.add(u.wantsFace); } finally { drawing = false; }
  }
  return { sought, mine, tick, aboutThem, alikeLine, kindMark, sendFace };
}
