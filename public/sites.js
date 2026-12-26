export const isWebAddress = (text) => /^\s*https?:\/\//i.test(text);

export function sitesOn({ h, btn, avatar, nameLine, call, go, ui, render }) {
  async function follow(address) {
    ui.following = true;
    render();
    const r = await call("site-follow", { address }).catch(() => null), told = r ? await r.json() : { error: "Moonlight didn't answer" };
    ui.following = false;
    if (r?.ok) go("feed"); else { ui.note = told.error; render(); }
    return Boolean(r?.ok);
  }
  const leave = async (site) => { const r = await call("site-leave", { key: site.key }); ui.note = r.ok ? "" : (await r.json()).error; ui.leaving = null; render(); };
  const stateOf = (site) => (site.off ? "Page is off" : "Public posts");
  const visit = (site) => open(site.page, "_blank", "noopener,noreferrer");
  return {
    follow, visit,
    form() {
      const address = h("input", { type: "text", "data-keep": "site", inputMode: "url", autocomplete: "off", autocapitalize: "off", spellcheck: false, maxLength: 300, placeholder: "Page address", "aria-label": "Page address", required: true });
      return h("section", { class: "sec", style: "gap:8px" }, h("h2", { text: "Follow a page" }),
        h("form", { class: "adder", onsubmit: async (e) => { e.preventDefault(); const text = address.value; if (await follow(text)) return; const live = document.querySelector("[data-keep=site]"); if (live) live.value = text; } }, address, h("button", { class: "btn red", disabled: ui.following === true, text: ui.following ? "Checking…" : "Follow" })));
    },
    list: (sites) => (sites.length ? h("section", { class: "sec sites", style: "gap:8px" }, h("h2", { text: "Pages you follow" }), sites.map((site) => h("div", { class: "contact" }, h("div", { class: "plain" },
      h("button", { type: "button", class: "who grow", title: "Open page", onclick: () => visit(site) }, avatar(site), nameLine(site.name, site.handle || site.page.slice(8), [" ", h("span", { class: "tiny soft kind", text: stateOf(site) })])),
      ui.leaving === site.key ? h("span", { class: "acts" }, btn("Unfollow", () => leave(site), "red"), btn("Keep", () => { ui.leaving = null; render(); })) : btn("Unfollow", () => { ui.leaving = site.key; render(); }))))) : null),
  };
}
