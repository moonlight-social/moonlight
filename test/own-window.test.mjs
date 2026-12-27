import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { answers, inChat, windows } from "../src/own-window.js";
import { until } from "./help.mjs";

const ROOT = join(import.meta.dirname, ".."), PORT = Number(process.env.PORT ?? 13500);

const start = async (t, port, stub) => {
  const place = mkdtempSync(join(tmpdir(), "moonlight-test-")), bin = join(place, "bin"), pid = join(place, "pid");
  mkdirSync(bin);
  for (const name of ["open", "x-terminal-emulator", "xdg-open", "gnome-terminal", "konsole", "xfce4-terminal", "xterm"]) writeFileSync(join(bin, name), stub(pid), { mode: 0o755 });
  t.after(async () => {
    if (existsSync(pid)) { process.kill(-Number(readFileSync(pid, "utf8")), "SIGTERM"); await until(async () => !(await answers(port)), "the copy stops"); }
    rmSync(place, { recursive: true, force: true, maxRetries: 5 });
  });
  const child = spawn(process.execPath, ["start.mjs", join(place, "my data"), String(port)], { cwd: ROOT, env: { ...process.env, PATH: [bin, process.env.PATH].join(delimiter), CLAUDECODE: "1", MOONLIGHT_RELEASE_KEY: "none" } });
  let said = "";
  for (const from of [child.stdout, child.stderr]) from.on("data", (part) => { said += part; });
  const code = await new Promise((done) => child.once("close", done));
  return { code, said, place };
};

test("started inside a Claude chat, Moonlight runs in a window of its own", { timeout: 120_000, skip: process.platform === "win32" }, async (t) => {
  const { code, said, place } = await start(t, PORT, (pid) => `#!/bin/sh\ncase "$1" in *.html|http*) exit 0;; -*) shift;; esac\necho $$ > "${pid}"\n[ "$1" = sh ] && exec "$@"\nexec sh "$1"\n`);
  assert.equal(code, 0, said);
  assert.match(said, new RegExp(`in a window of its own, at http://localhost:${PORT}\\.`));
  assert.doesNotMatch(said, /#key=/, "the private link stays out of the chat");
  assert.equal(await answers(PORT), true, "it still runs once the command that started it has ended");
  await until(() => existsSync(join(place, "my data", "data.json")), "it uses the folder it was given", 30);
});

test("where no window can open, Moonlight says so and doesn't start", { timeout: 60_000, skip: process.platform === "win32" }, async (t) => {
  const { code, said, place } = await start(t, PORT + 40, () => "#!/bin/sh\nexit 1\n");
  assert.equal(code, 1);
  assert.match(said, /isn't running yet.*Open ".*Start Moonlight\.command" yourself/);
  assert.deepEqual([await answers(PORT + 40), existsSync(join(place, "my data"))], [false, false]);
});

test("only a chat gets a window opened for it", () => {
  assert.deepEqual([{ env: { CLAUDECODE: "1" } }, { env: { CLAUDECODE: "1" }, tty: true }, { env: {} }, { env: { CLAUDECODE: "" } }].map(inChat), [true, false, false, false]);
  assert.deepEqual(windows({ root: "C:\\Moonlight", args: ["C:\\my data", "8872"], platform: "win32" }), [["cmd", ["/c", "start", "", "Start Moonlight.bat", "C:\\my data", "8872"]]]);
});
