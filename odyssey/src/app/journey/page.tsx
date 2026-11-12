"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

/**
 * BUG-23. This screen reads client-only state during its first render , the
 * persisted profile / localStorage (journey day number), so the server HTML
 * always described "Day 1" while the hydrated client read the real stored
 * journey start ("Day 60") and React threw a hydration error on the banner.
 * Same failure class as the planner's BUG-9 and the stats screen's BUG-21;
 * this wrapper is that fix's exact shape: the screen mounts client-side only,
 * and the static shell stays an empty Suspense fallback.
 */
const JourneyContent = dynamic(
  () => import("@/components/journey/journey-content").then((mod) => mod.JourneyContent),
  { ssr: false }
);

export default function JourneyPage() {
  return (
    <Suspense fallback={null}>
      <JourneyContent />
    </Suspense>
  );
}
