import { existsSync, renameSync } from "node:fs";
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import { startSite } from "./src/site.js";

const port = Number(process.argv[3] ?? 8871), home = join(homedir(), ".moonlight"), before = join(homedir(), ".p2p_host");
const taken = await new Promise((r) => { const s = connect(port, "127.0.0.1"); s.once("connect", () => { s.destroy(); r(true); }); s.once("error", () => r(false)); });
if (taken) { console.error(`Something is already running on port ${port}. If it is Moonlight, stop it first with Ctrl+C.`); process.exit(1); }
if (!process.argv[2] && !existsSync(home) && existsSync(before)) renameSync(before, home);
const site = await startSite({ folder: process.argv[2] ?? home, port });
console.log(`Moonlight is running. Open it with your private link: ${site.url}/#key=${site.key}`);
if (process.env.MOONLIGHT_OPEN) {
  const link = `${site.url}/#key=${site.key}`;
  const [command, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", link]] : process.platform === "darwin" ? ["open", [link]] : ["xdg-open", [link]];
  spawn(command, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, async () => { await site.stop(); process.exit(0); });
