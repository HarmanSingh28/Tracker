"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";

/**
 * BUG-23. Same defect and same cure as the journey screen (see that wrapper):
 * the body computed the journey day number from the persisted profile /
 * localStorage during its first render, so server HTML and the hydrated
 * client could disagree. Mounts client-side only.
 */
const WallpaperContent = dynamic(
  () => import("@/components/wallpaper/wallpaper-content").then((mod) => mod.WallpaperContent),
  { ssr: false }
);

export default function WallpaperPage() {
  return (
    <Suspense fallback={null}>
      <WallpaperContent />
    </Suspense>
  );
}
