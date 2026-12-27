import { existsSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { startAccounts } from "./src/accounts.js";
import { RELEASE_KEY, startUpdates } from "./src/release.js";
import { makeAgentFolder } from "./src/agent-folder.js";
import { answers, inChat, openOwnWindow, startFile } from "./src/own-window.js";

const port = Number(process.argv[3] ?? 8871), home = join(homedir(), ".moonlight"), before = join(homedir(), ".p2p_host");
if (await answers(port)) { console.error(`Something is already running on port ${port}. If it is Moonlight, stop it first with Ctrl+C.`); process.exit(1); }
if (inChat({ env: process.env, tty: process.stdout.isTTY })) {
  const args = process.argv[2] ? [resolve(process.argv[2]), String(port)] : [];
  if (await openOwnWindow({ root: import.meta.dirname, args, port, env: process.env })) { console.log(`Moonlight is running in a window of its own, at http://localhost:${port}. It keeps running when this chat ends.`); process.exit(0); }
  console.error(`Moonlight isn't running yet. It needs a window of its own, or it would stop when this chat ends. Open "${startFile(import.meta.dirname, process.platform)}" yourself.`);
  process.exit(1);
}
if (!process.argv[2] && !existsSync(home) && existsSync(before)) renameSync(before, home);
const root = import.meta.dirname, releaseKey = process.env.MOONLIGHT_RELEASE_KEY ?? RELEASE_KEY, version = JSON.parse(readFileSync(join(root, "package.json"))).version;
const folder = process.argv[2] ?? home, fromGit = existsSync(join(root, ".git")), site = await startAccounts({
  folder, port, root,
  updates: /^[0-9a-f]{64}$/.test(releaseKey) && !fromGit ? (changed, serve) => startUpdates({ folder, root, key: releaseKey, version, changed, serve }) : null,
  restart: async () => { await site.stop(); process.exit(75); },
  gone: () => process.exit(0),
});
if (!fromGit) try { makeAgentFolder({ root, folder, account: site.firstFolder() }); } catch (e) { console.error(`The Moonlight agent's files couldn't be written: ${e.message}`); }
console.log(`Moonlight is running. Open it with your private link: ${site.url}/#key=${site.key}`);
if (process.env.MOONLIGHT_OPEN) {
  const file = join(folder, "open.html"), link = `http://127.0.0.1:${port}/#key=${site.key}`, byTicket = process.platform === "linux";
  if (!byTicket) writeFileSync(file, `<!doctype html><meta charset="utf-8"><title>Moonlight</title><script>location.replace(${JSON.stringify(link)})</script>`, { mode: 0o600 });
  const target = byTicket ? `http://127.0.0.1:${port}/open/${site.ticket()}` : file;
  const [command, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", target]] : [process.platform === "darwin" ? "open" : "xdg-open", [target]];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
  setTimeout(() => rmSync(file, { force: true }), 30_000).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await site.stop(); process.exit(0); });
