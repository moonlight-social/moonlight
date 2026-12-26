import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const says = (command, args) => new Promise((done) => execFile(command, args, { timeout: 10_000, windowsHide: true }, (error, out) => done(error ? "" : String(out))));
const SUPPLIES = "/sys/class/power_supply";
export async function onBattery() {
  if (process.platform === "darwin") return (await says("pmset", ["-g", "batt"])).includes("'Battery Power'");
  if (process.platform === "win32") return (await says("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_Battery).BatteryStatus"])).trim() === "1";
  try { return readdirSync(SUPPLIES).some((name) => name.startsWith("BAT") && readFileSync(join(SUPPLIES, name, "status"), "utf8").trim() === "Discharging"); } catch { return false; }
}
