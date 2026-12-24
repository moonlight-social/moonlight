// The private address the owner's phones open the page at. Tor runs as this program's own child, with its own settings
// and keys in the owner's folder, and only while the owner has phones switched on.
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const AGAIN = 10_000; // the rest before starting Tor again after it stops by itself

// `onChange({ state, address, trouble })`, where state is "starting" or "on".
export function startTor({ folder, port, onChange }) {
  const home = join(folder, "tor"), site = join(home, "address"), hostname = join(site, "hostname");
  for (const dir of [home, site]) { mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700); }
  const quoted = (path) => JSON.stringify(path);
  writeFileSync(join(home, "defaults"), "");
  writeFileSync(join(home, "settings"), [
    `DataDirectory ${quoted(join(home, "data"))}`, "SocksPort 0", "ClientOnly 1",
    `HiddenServiceDir ${quoted(site)}`, `HiddenServicePort 80 127.0.0.1:${port}`,
    `__OwningControllerProcess ${process.pid}`, "Log notice stdout", "",
  ].join("\n"), { mode: 0o600 });

  let tor, stopped = false, again;
  const run = () => {
    let said = "", missing = false;
    const address = () => (existsSync(hostname) ? readFileSync(hostname, "utf8").trim() : null);
    onChange({ state: "starting", address: address(), trouble: null });
    tor = spawn("tor", ["-f", join(home, "settings"), "--defaults-torrc", join(home, "defaults")], { stdio: ["ignore", "pipe", "ignore"] });
    tor.stdout.on("data", (part) => {
      const lines = (said + part).split("\n");
      said = lines.pop().slice(-1000);
      if (!stopped && lines.some((line) => line.includes("Bootstrapped 100%"))) onChange({ state: "on", address: address(), trouble: null });
    });
    tor.on("error", (e) => { missing = e.code === "ENOENT"; });
    tor.on("close", () => {
      if (stopped) return;
      onChange({ state: "starting", address: address(), trouble: missing ? "Tor isn't installed on this computer. The README says how to install it." : "Tor stopped. Trying again." });
      again = setTimeout(run, AGAIN);
      again.unref();
    });
  };
  run();
  return {
    stop: () => new Promise((done) => {
      stopped = true;
      clearTimeout(again);
      if (!tor.pid || tor.exitCode !== null || tor.signalCode !== null) return done();
      const hard = setTimeout(() => tor.kill("SIGKILL"), 5_000);
      tor.once("close", () => { clearTimeout(hard); done(); });
      tor.kill("SIGTERM");
    }),
  };
}
