# BAT-01 | Measuring Odyssey on Android

Use the same physical phone, release APK, web revision, battery range, brightness, network, temperature, permissions, Reclaim rules and focus settings for each paired run. Record any changes. Use an already authorized wireless ADB connection while unplugged. Select one device with ANDROID_SERIAL if needed. Keep snapshots local outside Git. The tool runs once per invocation, never resets counters and installs no background task.

From odyssey in PowerShell, choose a unique run name and capture just before and after each workload. Leave the phone undisturbed between captures for idle tests.

~~~powershell
$run = Join-Path $env:TEMP 'odyssey-idle-before-01'
node scripts/battery-snapshot.mjs "$run-start.json"
# Perform one workload below.
node scripts/battery-snapshot.mjs "$run-end.json"
~~~

| Workload | Duration | Check during the run |
|---|---:|---|
| Overnight idle | 8 h | Lock before start. Check wakeups and scheduled reminders |
| Ordinary usage | 60 min | Repeat a fixed order of apps and dwell times |
| Active focus | 60 min | Check blocking, notification suppression, breaks and recovery |
| Continuous video | 30 min | Stay in one app, same video and quality |
| Rapid switching | 15 min | Repeat categorized apps, home and uncategorized exits. Time overlays and alerts |
| Daily limits | 30 min | Cross a limit, borrow, exhaust allowance and verify next-day deduction separately |
| Visible focus | 30 min | Compare frames, countdown and animation quality |
| Locked focus | 60 min | Lock before start. Check transitions, completion and restoration |

Run each workload at least three times per build. Check API, build, elapsed time, battery scale and stats start clock. Discard runs with charging, reboot, clock changes, counter resets or mismatched settings. Check the same device and release manually. A version code alone cannot identify a web deployment.

Subtract ending charge from starting charge in microamp-hours and divide by 1000 and elapsed hours for whole-phone mAh/h. Use percentage points per hour only as a coarse fallback. Neither attributes drain to Odyssey. Compare the median and range across repeats. Record cumulative Odyssey CPU user and kernel time, wakeup alarm counts and partial wake durations as end minus start after normalizing units. Empty arrays, null, unsupported charge readings and ambiguous stats are unavailable. Confirm missing or ambiguous data with Android Studio System Trace or Power Profiler. Use separate traces for query counts, frame timing and restart activity so tracing overhead stays out of battery runs.

Record each run with build pair, scenario, duration, device charge change, CPU delta, alarm delta, wake duration, latency, anomalies and feature outcomes. Do not claim savings inside run variability or accept a missed restriction, inaccurate total or late reminder. Retain the original build for comparison.

Run the offline parser checks with `node --test scripts/battery-snapshot.test.mjs`.

## USB investigation

For a one-off look at existing Android estimates, run `node scripts/battery-snapshot.mjs "$env:TEMP/odyssey-history.json" --history` with a fresh filename. This mode accepts a charging phone or debug build and labels the result historical. Do not use it for an unplugged comparison. Compare device radio and UID estimates only against the same Android power model. A running service duration does not measure CPU or wake time.

Some builds return multiple UIDs even for package-filtered requests. The collector resolves the exact package UID and reads its own counters. Discard snapshots produced before this isolation fix. Empty counters do not establish zero wakeups. The alarm service has a separate accounting window.
## Combined battery regression checks

Run `android/gradlew.bat -p android :app:testDebugUnitTest` from Odyssey. Six JVM checks cover account boundaries, switching, late events, screen-off, clock and day changes, interruption and recovery. The synthetic two-hour trace switches 240 times, compares every total with a fresh replay, and requires 8 full scans instead of 240. In a separate 30-minute uninterrupted session with a one-hour allowance, 600 three-second decisions require 30 bucket refreshes instead of 300 at the previous five-second cache lifetime. Near the base limit or while borrowing, use the original short cache. These are deterministic counts, not measured energy savings.

For phone comparisons include the Odyssey process, its WebView renderer, Android usage, alarm and notification services, and whole-device power. Check identical app switches and deadlines in both traces before interpreting CPU differences. Do not attribute shared process totals to Odyssey. Compare matched windows and correlate system work with individual Odyssey requests. Test with the same web deployment since the APK loads hosted content. Verify removal of a focus schedule cancels its pending alarm and that disabling usage or overlay permission stops enforcement.
