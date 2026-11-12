"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

/**
 * BUG-23. Same defect and same cure as the journey screen (see that wrapper):
 * the body read the persisted profile / localStorage during its first render
 * (the journey day number and, render-phase, the stored custom day name , 
 * the server could not read storage, so the two sides disagreed). Mounts
 * client-side only; the old SSR skeleton's real-HTML fallback is replaced by
 * the null Suspense fallback.
 */
const DayScheduleContent = dynamic(
  () =>
    import("@/components/schedule/day-schedule-content").then(
      (mod) => mod.DayScheduleContent
    ),
  { ssr: false }
);

export default function DaySchedulePage() {
  return (
    <Suspense fallback={null}>
      <DayScheduleContent />
    </Suspense>
  );
}
