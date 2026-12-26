export function sharesOn({ h, ico, btn, round, avatar, act, nameOf, when, money, mediaOf, toContact, lit, personOf, ui, render }) {
  const tick = (on, change, disabled) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, disabled, onchange: (e) => change(e.target.checked) }), "Allow sharing");
  const key = (on, press) => h("button", { type: "button", class: "rx", "aria-label": on ? "Undo share" : "Share", title: on ? "Undo share" : "Share", "aria-pressed": String(on), onclick: press }, ico("share", 18));
  const undo = (by, id) => act("pass-undo", { by, id });
  const names = (list) => (list.length > 2 ? `${list[0]} and ${list.length - 1} others` : list.join(" and "));
  const from = (p, mine) => h("p", { class: "from small soft" }, ico("share", 16), h("span", { text: `Shared by ${mine ? "you" : names(p.sharers.map((one) => nameOf(personOf(one) ?? {})))}` }));
  function author(p) {
    const contact = p.key && personOf(p.key), face = [avatar(contact ?? { key: p.by, name: p.name }, true), h("span", {}, h("strong", {}, lit(nameOf(contact ?? p))), contact ? null : [" ", h("span", { class: "tiny soft kind", text: "Not connected" })], h("br"), h("span", { class: "tiny soft", text: `${when(p.at)}${p.edited ? " · Edited" : ""}` }))];
    return contact ? h("button", { type: "button", class: "who", title: "Open contact", onclick: () => toContact(p.key) }, face) : h("span", { class: "who" }, face);
  }
  function barring(p) {
    const at = `${p.by} ${p.id}`, set = (to) => { ui.barring = to; render(); };
    if (p.key || !p.sharers.length) return null;
    return ui.barring === at ? h("span", { class: "acts" }, btn("Block", () => { ui.barring = null; act("pass-block", { by: p.by, id: p.id }); }, "red"), btn("Cancel", () => set(null))) : round("block", `Block ${nameOf(p)}`, () => set(at), "bare");
  }
  const holds = ({ kind, holds: many }) => (many ? [[many.photos, "photo"], [many.videos, "video"]].filter(([n]) => n).map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`).join(", ") : { photo: "Photo", video: "Video", text: "Text" }[kind]);
  const lockedBody = (p) => h("div", { class: p.preview ? "locked" : "locked bare" }, p.preview ? h("img", { src: `data:image/jpeg;base64,${p.preview}`, alt: "" }) : null,
    h("div", { class: "front" }, ico("lock", 26), h("span", { class: "small", text: holds(p) }), h("strong", { text: money(p.price) })));
  return {
    tick,
    holds,
    button: (p, who) => (p.share && who ? key(p.share.mine, () => (p.share.mine ? undo(p.share.by, p.id) : act("pass-on", { key: who.key, post: p.id }))) : null),
    post: (p, mine) => h("article", { class: `post passed${p.key ? "" : " far"}` }, from(p, mine || !p.sharers.length), h("div", { class: "by" }, author(p), barring(p)),
      p.title ? h("h2", { class: "any" }, lit(p.title)) : null,
      p.locked ? lockedBody(p) : null,
      p.text ? h("p", { class: "body" }, lit(p.text)) : null,
      p.media.length ? h("div", { class: `shots n${p.media.length}` }, p.media.map((m) => mediaOf("shared", { ...m, shared: true }))) : null,
      h("div", { class: "react" }, key(p.mine, () => (p.mine ? undo(p.by, p.id) : act("pass-on", { by: p.by, id: p.id }))))),
    seen: (list) => list.map((p) => [p, { name: p.name }]),
  };
}
