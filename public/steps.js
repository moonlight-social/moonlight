export function stepsOn({ h, btn, round }) {
  return function steps({ title, site, page, list, label, paste, field }) {
    const inside = h("div"), sheet = h("dialog", { class: "tip", "aria-label": title, tabIndex: -1 }, inside);
    document.body.append(sheet);
    const line = ([text, name, more]) => h("li", {}, text, name ? h("strong", { text: name }) : null, more ? h("ul", {}, more.map((one) => h("li", { text: one }))) : null);
    function draw(opened) {
      const to = typeof page === "function" ? page() : page;
      inside.replaceChildren(
        h("header", {}, h("h2", { text: title }), round("close", "Close", () => sheet.close(), "bare")),
        h("div", { class: "paying steps" },
          h("ol", {}, list.map(line)),
          opened ? h("button", { type: "button", class: "btn red", text: paste, onclick: () => { sheet.close(); document.querySelector(`[data-keep="${field}"]`)?.focus(); } }) : null,
          h("a", { class: opened ? "btn" : "btn red", href: to, target: "_blank", rel: "noopener noreferrer", text: opened ? `Open ${site} again` : `Open ${site}`, onclick: () => setTimeout(() => draw(true)) })));
    }
    return () => btn(label, () => { draw(false); sheet.showModal(); sheet.focus(); });
  };
}
