import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const quoted = (word) => `'${word.replaceAll("'", `'\\''`)}'`;

export const answers = (port) => new Promise((done) => {
  const line = connect(port, "127.0.0.1");
  line.once("connect", () => { line.destroy(); done(true); });
  line.once("error", () => done(false));
});

export const inChat = ({ env, tty }) => Boolean(env.CLAUDECODE) && !tty;

export function startFile(root, platform) { return join(root, platform === "win32" ? "Start Moonlight.bat" : "Start Moonlight.command"); }

export function windows({ root, args, platform }) {
  const file = startFile(root, platform);
  if (platform === "win32") return [["cmd", ["/c", "start", "", "Start Moonlight.bat", ...args]]];
  if (platform !== "darwin") return [["x-terminal-emulator", ["-e"]], ["gnome-terminal", ["--"]], ["konsole", ["-e"]], ["xfce4-terminal", ["-x"]], ["xterm", ["-e"]]].map(([program, lead]) => [program, [...lead, "sh", file, ...args]]);
  if (!args.length) return [["open", [file]]];
  const once = join(mkdtempSync(join(tmpdir(), "moonlight-start-")), "Moonlight.command");
  writeFileSync(once, `#!/bin/sh\nrm -rf "$(dirname "$0")"\nexec sh ${[file, ...args].map(quoted).join(" ")}\n`, { mode: 0o700 });
  return [["open", [once]]];
}

export async function openOwnWindow({ root, args, port, env, platform = process.platform, wait = 90_000 }) {
  const { CLAUDECODE, MOONLIGHT_OPEN, ...clean } = env, until = Date.now() + wait;
  for (const [program, words] of windows({ root, args, platform })) {
    let failed = false;
    const child = spawn(program, words, { cwd: root, env: clean, stdio: "ignore", detached: true });
    child.once("error", () => { failed = true; });
    child.once("exit", (code) => { if (code) failed = true; });
    child.unref();
    while (!failed && Date.now() < until) {
      if (await answers(port)) return true;
      await new Promise((next) => setTimeout(next, 250));
    }
    if (Date.now() >= until) return false;
  }
  return false;
}
