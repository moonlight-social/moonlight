import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, ".."), WORD = /[\w$]+/y;
const BEFORE_A_PATTERN = new Set(["", "return", "typeof", "case", "in", "of", "void", "delete", "throw", "new", "else", "do", "yield", "await", "instanceof", ..."(,=:[!&|?{};+-*%<>~^}"]);

const STARTED = /(^|\s)#(?!!)|^\s*@?(rem\b|::)|&\s*@?rem\b/im;

function commentsIn(src) {
  const found = [], modes = [0];
  let last = "", line = 1, i = 0;
  const skipTo = (end) => { line += src.slice(i, end).split("\n").length - 1; i = end; };
  while (i < src.length) {
    const c = src[i], two = src.slice(i, i + 2);
    if (modes.at(-1) === "text") {
      if (c === "\\") skipTo(i + 2);
      else if (c === "`") { modes.pop(); last = "text"; i++; }
      else if (two === "${") { modes.push(0); last = ""; i += 2; }
      else skipTo(i + 1);
    } else if (/\s/.test(c)) skipTo(i + 1);
    else if (two === "//" || two === "/*") {
      const close = two === "//" ? src.indexOf("\n", i) : src.indexOf("*/", i + 2), end = close < 0 ? src.length : two === "//" ? close : close + 2;
      found.push(`${line}: ${src.slice(i, end).slice(0, 80)}`);
      skipTo(end);
    } else if (c === "'" || c === '"') {
      let end = i + 1;
      while (end < src.length && src[end] !== c) end += src[end] === "\\" ? 2 : 1;
      skipTo(end + 1);
      last = "text";
    } else if (c === "`") { modes.push("text"); i++; }
    else if (c === "/" && BEFORE_A_PATTERN.has(last)) {
      let end = i + 1, inSet = false;
      for (; end < src.length && src[end] !== "\n" && (inSet || src[end] !== "/"); end++) {
        if (src[end] === "\\") end++;
        else if (src[end] === "[") inSet = true;
        else if (src[end] === "]") inSet = false;
      }
      skipTo(end + 1);
      last = "text";
    } else if (/[\w$]/.test(c)) {
      WORD.lastIndex = i;
      last = WORD.exec(src)[0];
      i += last.length;
    } else {
      if (c === "}" && modes.at(-1) === 0 && modes.length > 1) modes.pop();
      else if (c === "{" || c === "}") modes[modes.length - 1] += c === "{" ? 1 : -1;
      last = last === c && "+-".includes(c) ? c + c : c;
      i++;
    }
  }
  return found;
}

test("the code holds no comments", () => {
  const sample = 'const a = "//x", b = `${1 / 2} //`, c = /[/]\\//.test(a); // one\n/* two */ const d = 4 / 2, e = c++ / 2; // three';
  assert.deepEqual(commentsIn(sample), ["1: // one", "2: /* two */", "2: // three"], "a comment is told from a string, a pattern and a division");

  assert.deepEqual(["echo hi # one", "@rem two", "echo hi & rem three", "#!/bin/sh", "@echo off"].map((text) => STARTED.test(text)), [true, true, true, false, false], "and in a start file");

  const scripts = ["", "src", "public", "test", "tools"].flatMap((folder) => readdirSync(join(ROOT, folder)).filter((name) => /\.m?js$/.test(name)).map((name) => join(folder, name)));
  assert.ok(scripts.length > 25, `${scripts.length} scripts read`);
  const marked = readdirSync(join(ROOT, "public")).filter((name) => /\.(html|svg|webmanifest)$/.test(name)).map((name) => join("public", name));
  const kept = [
    ...scripts.flatMap((path) => commentsIn(readFileSync(join(ROOT, path), "utf8").replace(/^#!.*/, "")).map((at) => `${path}:${at}`)),
    ...marked.filter((path) => /<!--|\/\*[\s\S]*?\*\//.test(readFileSync(join(ROOT, path), "utf8"))),
    ...["Start Moonlight.command", "Start Moonlight.bat"].filter((path) => STARTED.test(readFileSync(join(ROOT, path), "utf8"))),
  ];
  assert.deepEqual(kept, []);
});
