import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PERF-5e: strip console.log/debug/info from production bundles. The app's
  // deliberate diagnostics (logWarn/logError -> console.warn/error) are kept:
  // they are the failure surface a device's logcat is read through.
  compiler: {
    removeConsole: { exclude: ["error", "warn"] },
  },
  async headers() {
    return [
      {
        source: "/downloads/:path*",
        headers: [
          {
            key: "Content-Disposition",
            value: 'attachment; filename="odyssey-latest.apk"',
          },
          {
            key: "Content-Type",
            value: "application/vnd.android.package-archive",
          },
          // The ?v=<versionCode> query in apkUrl already cache-busts on every
          // release, so a stable file can be cached aggressively by the edge and
          // the device. max-age=31536000 lets Vercel's CDN and the phone serve
          // the APK from cache for a year; a new versionCode makes the URL
          // distinct so the old cached copy is never stale.
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
          {
            key: "Accept-Ranges",
            value: "bytes",
          },
          {
            key: "X-Accel-Buffering",
            value: "no",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
