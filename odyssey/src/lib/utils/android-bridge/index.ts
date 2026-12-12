/**
 * Native bridge barrel.
 *
 * Wallpaper support was removed; this now exports schedule sync, cadence
 * notifications, and app update helpers.
 */

export {
  type SyncVerificationResult,
  type OdysseyBridge,
  nativeBridge,
  hasNative,
  callNative,
  callNativeBool,
  isAndroidApp,
  isNativeBridgeAvailable,
  errText,
  trueStreak,
} from "./core";

export {
  buildNativeSchedulePayload,
  syncScheduleDataToNative,
  syncAndVerifySchedule,
  syncCurrentScheduleToNative,
} from "./schedule";

export {
  enableCadenceNotifications,
  disableCadenceNotifications,
  isCadenceNotificationsEnabled,
  triggerNativeTestNotification,
  sendTestNotificationToAndroid,
  getNotificationPermissionState,
  type NotificationPermissionState,
  type TestNotificationOutcome,
} from "./notifications";

export {
  type AppUpdateCheckResult,
  isAndroidNativeApp,
  getNativeAppVersion,
  downloadAndInstallNativeApk,
  checkForAppUpdate,
} from "./app-update";

export {
  type NativeFocusMode,
  type NativeFocusPhase,
  type NativeSessionSchedule,
  type NativeSchedule,
  type NativeFocusSession,
  NO_NATIVE_FOCUS_SESSION,
  hasNativeFocusSession,
  parseNativeFocusSession,
  nativeFocusRemainingMs,
  readNativeFocusSession,
  startNativeFocusSession,
  startNativeSessionScheduled,
  hasNativeScheduledSession,
  markNativeBankedThrough,
  syncNativeFocusSchedules,
  startNativeStopwatchSession,
  stopNativeFocusSession,
  pauseNativeFocusSession,
  hasNativeManualBreak,
  type NativeManualBreak,
  startNativeManualBreak,
  resumeNativeManualBreak,
} from "./focus-session";

export {
  type InstalledApp,
  DEFAULT_INSTALLED_APPS,
  parseInstalledApps,
  readInstalledApps,
} from "./apps";

export {
  type UsageAppRow,
  type UsageReport,
  type UsageCategory,
  USAGE_HISTORY_DAYS,
  parseUsageReport,
  readUsageReport,
  formatUsageDuration,
  formatTodayLabel,
  usageForApp,
  todayTotal,
  todayOpens,
  dailyTotals,
  dailyTotalsByCategory,
  dayTotalFromCategories,
  opensByCategory,
  isUsageAccessGranted,
  openUsageAccessSettings,
  isNotificationAccessGranted,
  openNotificationAccessSettings,
  isBatteryOptimizationIgnored,
  requestIgnoreBatteryOptimizations,
  canScheduleExactAlarms,
  openExactAlarmSettings,
} from "./usage";

export { syncReclaimEnforcement } from "./enforcement";

export * from "./reels";
