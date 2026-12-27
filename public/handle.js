export const NAME_MOST = 30, PREFIX = "moonlight-", NAME_RULE = "Use 2 to 30 letters a to z, numbers and single dashes";
const NAME_LEAST = 2, WEB = ".pages.dev";
const LOOKS = {
  а: "a", в: "b", с: "c", ԁ: "d", е: "e", ё: "e", һ: "h", н: "h", і: "i", ї: "i", ј: "j", к: "k", ӏ: "l", м: "m", п: "n", о: "o", р: "p", ԛ: "q", г: "r", ѕ: "s", т: "t", у: "y", ѵ: "v", ԝ: "w", х: "x",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x", ω: "w", ı: "i", ł: "l", ø: "o", đ: "d", ɑ: "a", ɡ: "g", ß: "ss", æ: "ae", œ: "oe", þ: "th", ð: "d", 0: "o", 1: "l", 3: "e", 5: "s", i: "l",
};
const plain = (text) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
export const shapeOf = (name) => [...plain(name ?? "")].map((letter) => LOOKS[letter] ?? letter).map((letter) => LOOKS[letter] ?? letter).join("").replace(/rn/g, "m").replace(/vv/g, "w").replace(/[^\p{L}\p{N}]/gu, "");
function oneApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let at = 0;
  while (at < short.length && short[at] === long[at]) at++;
  return short.slice(at + (short.length === long.length ? 1 : 0)) === long.slice(at + 1);
}
export function looksLike(one, other) {
  const [a, b] = [shapeOf(one), shapeOf(other)];
  return Boolean(a && b) && (a === b || (Math.max(a.length, b.length) >= 6 && oneApart(a, b)));
}

const ANYWHERE = ["moonlight"], AS_A_PART = ["admin", "administrator", "support", "official", "moderator", "security", "staff", "verified"], ALONE = ["help", "team", "system", "root", "info", "contact", "abuse", "billing", "payments", "account", "accounts", "login", "about", "news", "api", "www", "cloudflare", "holepunch"];
const shapes = (names) => names.map(shapeOf);
const [anywhere, asAPart, alone] = [ANYWHERE, AS_A_PART, ALONE].map(shapes);
const OWN = "moonlight";
const misleads = (name) => { if (name === OWN) return false; const whole = shapeOf(name), parts = name.split("-").map(shapeOf); return anywhere.some((one) => whole.includes(one)) || asAPart.some((one) => whole === one || parts.includes(one)) || alone.includes(whole); };
const isShaped = (value) => typeof value === "string" && value.length >= NAME_LEAST && value.length <= NAME_MOST && /^[a-z0-9](-?[a-z0-9])+$/.test(value);
export const isName = (value) => isShaped(value) && !misleads(value);
export const whyNot = (value) => (!isShaped(value) ? NAME_RULE : misleads(value) ? "That name isn't available" : null);
export const handleOf = (name) => (name ? `@${name}` : "");
export const projectOf = (name) => `${PREFIX}${name}`;
export const linkOf = (name) => `https://${projectOf(name)}${WEB}`;
export const shopAt = (address) => `${address}/shop/`;

function saidIn(text) {
  const said = typeof text === "string" && text.length <= 300 ? text.trim().toLowerCase() : "";
  if (/^[@＠]/u.test(said)) return said.slice(1).trim();
  return /^(?:https?:\/\/)?moonlight-([a-z0-9-]+)\.pages\.dev\/?$/.exec(said)?.[1] ?? null;
}
export const readHandle = (text) => { const name = saidIn(text); return name !== null && isName(name) ? name : null; };
export const isMeantAsHandle = (text) => saidIn(text) !== null;
export function suggestName(name) {
  const said = plain(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, NAME_MOST).replace(/-+$/, "");
  return isName(said) && said !== OWN ? said : "";
}
