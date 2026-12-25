import test from "node:test";
import assert from "node:assert/strict";
import { snapshot } from "./battery-snapshot.mjs";

function device(overrides = {}) {
  const replies = {
    "pm list packages -U com.odyssey.tracker": "package:com.odyssey.tracker uid:10123",
    "getprop ro.kernel.qemu": "",
    "getprop ro.build.version.sdk": "35",
    "dumpsys package com.odyssey.tracker": "versionCode=51 flags=[ HAS_CODE ]",
    "dumpsys battery": "USB powered: false\n level: 83\n scale: 100\n Charge counter: 3210000",
    "dumpsys batterystats --charged":
      "private history\n  UID u0a123: 0.12 bg: 0.12\n  u0a122:\n    Total cpu time: 99s\n  u0a123:\n    Total cpu time: 2s usr + 1s krn\n    3 wakeup alarms:\n    TOTAL wake: 22ms partial\n  u0a124:\n    Total cpu time: 12s",
    ...overrides,
  };
  return (...args) => {
    assert.ok(Object.hasOwn(replies, args.join(" ")));
    return replies[args.join(" ")];
  };
}

test("keeps aggregate readings only", () => {
  const data = snapshot(device());
  assert.equal(data.chargeMicroAh, 3210000);
  assert.equal(data.level, 83);
  assert.equal(data.temperatureTenthsC, null);
  assert.equal(data.cpu.length + data.alarms.length + data.wake.length, 3);
  assert.ok(!JSON.stringify(data).includes("private"));
});
test("missing metrics remain unavailable", () => {
  assert.deepEqual(snapshot(device({"dumpsys batterystats --charged": ""})).cpu, []);
});
test("rejects unsuitable runs", () => {
  assert.throws(() => snapshot(device({"getprop ro.kernel.qemu": "1"})), /physical/);
  assert.throws(() => snapshot(device({"dumpsys battery": "USB powered: true"})), /unplugged/);
  assert.throws(() => snapshot(device({"dumpsys package com.odyssey.tracker": "versionCode=2 flags=[ DEBUGGABLE ]"})), /release/);
});
test("USB history is labeled separately and excludes other apps", () => {
  const data = snapshot(device({
    "dumpsys battery": "USB powered: true",
    "dumpsys package com.odyssey.tracker": "versionCode=51 flags=[ DEBUGGABLE ]",
  }), true);
  assert.equal(data.historical, true);
  assert.equal(data.debug, true);
  assert.equal(data.odysseyEstimatedMah, 0.12);
  assert.deepEqual(data.cpu, ["Total cpu time: 2s usr + 1s krn"]);
});
