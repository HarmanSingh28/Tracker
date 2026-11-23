"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

/**
 * P8F-1. Same wrapper shape as every other keep-alive screen (BUG-9/21/23):
 * the body mounts client-side only so the static shell stays an empty
 * Suspense fallback and can never disagree with the hydrated client.
 */
const FocusContent = dynamic(
  () => import("@/components/focus/focus-content").then((mod) => mod.FocusContent),
  { ssr: false }
);

export default function FocusPage() {
  return (
    <Suspense fallback={null}>
      <FocusContent />
    </Suspense>
  );
}
