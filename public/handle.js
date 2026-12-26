const LETTERS = "0123456789abcdefghjkmnpqrstvwxyz", CODE = 16, NAME_LEAST = 2;
export const NAME_MOST = 20, PAGE = "https://mymoonlight.social/find";
const MEANT = { o: "0", i: "1", l: "1" };
const LOOKS = {
  а: "a", в: "b", с: "c", ԁ: "d", е: "e", ё: "e", һ: "h", н: "h", і: "i", ї: "i", ј: "j", к: "k", ӏ: "l", м: "m", п: "n", о: "o", р: "p", ԛ: "q", г: "r", ѕ: "s", т: "t", у: "y", ѵ: "v", ԝ: "w", х: "x",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x", ω: "w", ı: "i", ł: "l", ø: "o", đ: "d", ɑ: "a", ɡ: "g", ß: "ss", æ: "ae", œ: "oe", þ: "th", ð: "d", 0: "o", 1: "l", 3: "e", 5: "s", i: "l",
};
const plain = (text) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

export const isName = (value) => typeof value === "string" && value.length >= NAME_LEAST && value.length <= NAME_MOST && /^[a-z0-9]([_-]?[a-z0-9])+$/.test(value);
export const isCode = (value) => typeof value === "string" && value.length === CODE && [...value].every((letter) => LETTERS.includes(letter));
export function codeFrom(bytes) {
  let bits = 0, held = 0, code = "";
  for (const byte of bytes) for (held = (held << 8) | byte, bits += 8; bits >= 5; held &= (1 << bits) - 1) { bits -= 5; code += LETTERS[held >> bits]; }
  return code.slice(0, CODE);
}
const tidyCode = (text) => { const code = text.replace(/[\s-]/g, "").replace(/[oil]/g, (letter) => MEANT[letter]); return isCode(code) ? code : null; };

function afterLink(text) {
  if (!/^https:\/\//i.test(text)) return text;
  try {
    const { origin, pathname, hash } = new URL(text);
    return `${origin}${pathname.replace(/\/$/, "")}` === PAGE && hash ? decodeURIComponent(hash.slice(1)) : null;
  } catch { return null; }
}
export function readHandle(text) {
  if (typeof text !== "string" || text.length > 300) return null;
  const given = afterLink(text.trim())?.trim().toLowerCase();
  if (!given) return null;
  const sure = given.startsWith("@"), said = sure ? given.slice(1) : given, dot = said.lastIndexOf("."), name = dot < 0 ? "" : said.slice(0, dot), last = said.slice(dot + 1);
  if (dot >= 0 && !isName(name)) return null;
  if (!sure && (dot < 0 ? !isCode(last) || !/\d/.test(last) : !/\d/.test(last))) return null;
  const code = tidyCode(last);
  return code && { name, code };
}
export const isMeantAsHandle = (text) => typeof text === "string" && (text.trim().startsWith("@") || text.trim().toLowerCase().startsWith(PAGE));
export const handleOf = ({ name, code }) => `@${name ? `${name}.` : ""}${code}`;
export const linkOf = (one) => `${PAGE}#${handleOf(one)}`;
export function suggestName(name) {
  const said = plain(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, NAME_MOST).replace(/-+$/, "");
  return isName(said) ? said : "";
}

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
