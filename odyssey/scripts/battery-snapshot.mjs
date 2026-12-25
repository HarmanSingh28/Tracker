import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const pkg = "com.odyssey.tracker";
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  join(process.env.LOCALAPPDATA || "", "Android", "Sdk");
const candidate = join(sdk, "platform-tools", process.platform === "win32" ? "adb.exe" : "adb");
const adb = existsSync(candidate) ? candidate : "adb";

export function snapshot(shell, historical = false) {
  if (shell("getprop", "ro.kernel.qemu").trim() === "1") throw Error("Use a physical phone");
  const info = shell("dumpsys", "package", pkg);
  const version = info.match(/versionCode=(\d+)/)?.[1];
  const debug = /flags=\[[^\]]*DEBUGGABLE/i.test(info);
  if (!version || (debug && !historical)) throw Error("Install a release APK");
  const battery = shell("dumpsys", "battery");
  if (!historical && (!/powered:\s*false/i.test(battery) || /powered:\s*true|updates stopped/i.test(battery)))
    throw Error("Use wireless debugging with the phone unplugged and live battery readings");
  const field = name => {
    const value = battery.match(new RegExp("^\\s*" + name + ":\\s*(-?\\d+)", "im"))?.[1];
    return value === undefined ? null : Number(value);
  };
  const packages = shell("pm", "list", "packages", "-U", pkg);
  const match = packages.match(/^package:com\.odyssey\.tracker\s+uid:(\d+)\s*$/m);
  if (!match) throw Error("Cannot identify Odyssey UID");
  const id = Number(match[1]);
  const uid = "u" + Math.floor(id / 100000) + "a" + (id % 100000 - 10000);
  const stats = shell("dumpsys", "batterystats", "--charged");
  // Keep aggregate counters only. Discard history, identifiers and notification data.
  const lines = stats.split(/\r?\n/).map(line => line.trim());
  // OEMs can return every UID even when given a package filter.
  const start = lines.indexOf(uid + ":");
  const own = [];
  if (start >= 0) {
    for (const line of stats.split(/\r?\n/).slice(start + 1)) {
      if (/^\s{0,2}\S/.test(line)) break;
      own.push(line.trim());
    }
  }
  const counters = pattern => own.filter(line => pattern.test(line));
  const energy = prefix => {
    const value = lines.find(line => line.startsWith(prefix))?.slice(prefix.length).trim().split(/\s/)[0];
    return value && Number.isFinite(Number(value)) ? Number(value) : null;
  };
  return {
    capturedAt: new Date().toISOString(), version,
    api: shell("getprop", "ro.build.version.sdk").trim(),
    level: field("level"), scale: field("scale"), chargeMicroAh: field("Charge counter"),
    temperatureTenthsC: field("temperature"),
    historical, debug,
    odysseyEstimatedMah: energy("UID " + uid + ":"),
    deviceRadioEstimatedMah: energy("mobile_radio:"),
    epoch: lines.filter(line => /^Start clock time:/i.test(line)),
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
    }), process.argv[3] === "--history");
    writeFileSync(output, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
    process.stdout.write("Snapshot saved. Empty arrays and null mean unavailable.\n");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
