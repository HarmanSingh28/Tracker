"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

/**
 * BUG-21. The stats screen reads the persisted user store, IndexedDB and the
 * device clock on frame 0, so its server-rendered HTML always described a
 * different month list than the hydrated client (build-time "November" vs the
 * real journey start "September") and React threw a hydration error on the
 * month picker. This is the same failure class as the planner's BUG-9, and
 * this wrapper is that fix's exact shape: the screen mounts client-side only,
 * and the static shell stays an empty Suspense fallback.
 */
const StatsContent = dynamic(
  () =>
    import("@/components/stats/stats-content").then(
      (mod) => mod.StatsContent
    ),
  { ssr: false }
);

export default function StatsPage() {
  return (
    <Suspense fallback={null}>
      <StatsContent />
    </Suspense>
  );
}
