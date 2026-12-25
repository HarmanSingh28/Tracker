import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const pkg = "com.odyssey.tracker";
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  join(process.env.LOCALAPPDATA || "", "Android", "Sdk");
const candidate = join(sdk, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb");
const adb = existsSync(candidate) ? candidate : "adb";

export function snapshot(shell) {
  if (shell("getprop", "ro.kernel.qemu").trim() === "1") throw Error("Use a physical phone");
  const info = shell("dumpsys", "package", pkg);
  const version = info.match(/versionCode=(\d+)/)?.[1];
  if (!version || /flags=\[[^\]]*DEBUGGABLE/i.test(info)) throw Error("Install a release APK");
  const battery = shell("dumpsys", "battery");
  if (!/powered:\s*false/i.test(battery) || /powered:\s*true|updates stopped/i.test(battery))
    throw Error("Use wireless debugging with the phone unplugged and live battery readings");
  const field = name => {
    const value = battery.match(new RegExp("^\\s*" + name + ":\\s*(-?\\d+)", "im"))?.[1];
    return value === undefined ? null : Number(value);
  };
  const stats = shell("dumpsys", "batterystats", "--charged", pkg);
  // Keep aggregate counters only. Discard history, identifiers and notification data.
  const lines = stats.split(/\r?\n/).map(line => line.trim());
  const counters = pattern => lines.filter(line => pattern.test(line));
  return {
    capturedAt: new Date().toISOString(), version,
    api: shell("getprop", "ro.build.version.sdk").trim(),
    level: field("level"), scale: field("scale"), chargeMicroAh: field("Charge counter"),
    temperatureTenthsC: field("temperature"),
    epoch: counters(/^Start clock time:/i),
    cpu: counters(/^Total cpu time:/i),
    alarms: counters(/^\d+ wakeup alarms?\b/i),
    wake: counters(/^TOTAL wake:/i),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const output = process.argv[2];
    if (!output) throw Error("Supply a new output JSON file path");
    const data = snapshot((...args) => execFileSync(adb, ["shell", ...args], {
      encoding: "utf8", timeout: 30000, maxBuffer: 16 * 1024 * 1024,
    }));
    writeFileSync(output, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
    process.stdout.write("Snapshot saved. Empty arrays and null mean unavailable.\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
