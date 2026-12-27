export const RED = "#d81f4a";
const INK = "#16181c", PAPER = "#ffffff", LIGHT = "#f7f7f8", DARK = "#1c1e22", READABLE = 4.5;
export const isColour = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);
const parts = (colour) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
const glow = (colour) => parts(colour).map((part) => part / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)).reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (one, other) => { const [low, high] = [glow(one), glow(other)].sort((a, b) => a - b); return (high + 0.05) / (low + 0.05); };
const mixed = (one, other, share) => { const from = parts(one), to = parts(other); return `#${from.map((part, i) => Math.round(part + (to[i] - part) * share).toString(16).padStart(2, "0")).join("")}`; };
function readable(colour, behind, towards) {
  for (let share = 0; share < 1; share += 0.05) { const tried = mixed(colour, towards, share); if (contrast(tried, behind) >= READABLE) return tried; }
  return towards;
}
export function shadesOf(colour) {
  const words = contrast(colour, PAPER) >= READABLE || contrast(colour, PAPER) >= contrast(colour, INK) ? PAPER : INK;
  return { fill: colour, words, press: mixed(colour, words === PAPER ? INK : PAPER, 0.14), light: readable(colour, LIGHT, INK), dark: readable(colour, DARK, PAPER) };
}
