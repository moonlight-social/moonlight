const BOTH = CSS.supports("color", "light-dark(#000,#fff)"), LIGHT = matchMedia("(prefers-color-scheme:light)");
function wear() {
  const look = BOTH ? localStorage.getItem("look") ?? (LIGHT.matches ? "light" : "dark") : "dark";
  document.documentElement.dataset.look = look;
  document.querySelector("meta[name=theme-color]").content = look === "light" ? "#f7f7f8" : "#131417";
}
wear();
LIGHT.addEventListener("change", wear);
