"use client";

import { useEffect, useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import { callNative } from "@/lib/utils/android-bridge/core";
import {
  readReelStatus,
  enableReelCounting,
  disableReelCounting,
  setReelLimit,
  isCountingUnhealthy,
  type ReelStatus,
} from "@/lib/utils/android-bridge";

/** Check whether the Accessibility service is actually enabled on the device. */
function isAccessibilityServiceEnabled(): boolean {
  return callNative<boolean>("isAccessibilityServiceEnabled", [], false) ?? false;
}

const NUDGE_KEY = "odyssey_reel_nudge_dismissed";

function HealthBanner({ onFix }: { onFix: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-xl px-4 py-3 bg-[var(--category-friction)]/10 flex items-center gap-3"
    >
      <span className="flex-1 text-sm font-medium text-[var(--category-friction)]">
        Counting paused - tap to fix
      </span>
      <button
        type="button"
        onClick={onFix}
        className="shrink-0 text-xs font-semibold text-[var(--category-friction)] underline underline-offset-2 cursor-pointer"
      >
        Fix
      </button>
    </div>
  );
}

function LimitStepper({ activeLimit, pendingLimit }: { activeLimit: number; pendingLimit: number }) {
  const [, startTransition] = useTransition();
  const [display, setDisplay] = useState(pendingLimit >= 10 ? pendingLimit : activeLimit);

  const step = (delta: number) => {
    const next = Math.min(50, Math.max(10, display + delta));
    if (next === display) return;
    setDisplay(next);
    startTransition(() => {
      setReelLimit(next);
    });
  };

  const showing = pendingLimit >= 10 ? pendingLimit : activeLimit;
  const hasPending = pendingLimit >= 10 && pendingLimit !== activeLimit;
  const btnCls = "w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface font-bold text-base cursor-pointer disabled:opacity-40";
  
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-on-surface-variant">Daily limit . Changes start tomorrow</span>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Decrease limit" onClick={() => step(-1)} disabled={display <= 10} className={btnCls}>−</button>
          <span className="w-10 text-center text-sm font-semibold text-on-surface tabular-nums">{showing}</span>
          <button type="button" aria-label="Increase limit" onClick={() => step(1)} disabled={display >= 50} className={btnCls}>+</button>
        </div>
      </div>
      {hasPending && <p className="text-xs text-on-surface-variant text-right">Changes to {pendingLimit} tomorrow</p>}
    </div>
  );
}

function NudgeCard({ today, onDismiss }: { today: string; onDismiss: () => void }) {
  const dismiss = () => {
    try {
      writeString(NUDGE_KEY, today);
    } catch {
      /* storage unavailable */
    }
    onDismiss();
  };

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface-container-lowest border border-primary/30 shadow-2xl px-4 py-3 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-200">
      <p className="text-xs font-semibold text-on-surface leading-snug text-center">
        You&apos;ve hit your reel limit for today. That&apos;s okay - you saw what you needed.
      </p>
      <button type="button" onClick={dismiss} className="mx-auto text-xs font-bold text-primary cursor-pointer px-3 py-1 rounded-full bg-surface-container-low hover:bg-surface-container">
        Done for today
      </button>
    </div>
  );
}

export function ReelsCountSection() {
  const [status, setStatus] = useState<ReelStatus | null>(() => readReelStatus());
  const [nudgeDismissed, setNudgeDismissed] = useState(() => {
    const s = readReelStatus();
    return s?.today ? readString(NUDGE_KEY, "") === s.today : false;
  });

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        const fresh = readReelStatus();
        setStatus(fresh);
        if (fresh?.today) {
          setNudgeDismissed(readString(NUDGE_KEY, "") === fresh.today);
        }
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const openAccessibility = () => {
    try {
      callNative("openAccessibilitySettings");
    } catch {
      window.alert("Open Settings - Accessibility - Odyssey");
    }
  };

  const handleEnable = () => {
    // Set the opt-in flag first
    enableReelCounting();
    setStatus(readReelStatus());
    // Then open Accessibility settings so the user can actually grant the service
    openAccessibility();
  };

  if (status === null) return null;

  if (!status.enabled) {
    return (
      <section className="flex items-center justify-between gap-3 px-1 py-2">
        <span className="text-sm text-on-surface-variant">Reel counting off</span>
        <button
          type="button"
          onClick={handleEnable}
          className="text-xs font-semibold text-primary cursor-pointer"
        >
          Enable
        </button>
      </section>
    );
  }

  // Even if opted-in, the service might not be enabled yet - show the health banner immediately
  const serviceEnabled = isAccessibilityServiceEnabled();
  const unhealthy = !serviceEnabled || isCountingUnhealthy(status);
  const limitHit = status.count !== null && status.count >= status.activeLimit;

  return (
    <section className="flex flex-col gap-3">
      {unhealthy && HealthBanner({ onFix: openAccessibility })}

      {!unhealthy && (
        <div className="rounded-xl bg-surface-container-lowest shadow-sm px-4 py-3 flex items-center justify-between gap-4">
          <div>
            <p className="text-3xl font-bold text-on-surface tabular-nums leading-none">
              {status.count ?? "-"}
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5">est. reels watched today</p>
          </div>
          <Switch
            checked
            onCheckedChange={() => {
              disableReelCounting();
              setStatus(readReelStatus());
            }}
            aria-label="Turn off reel counting"
          />
        </div>
      )}

      <LimitStepper activeLimit={status.activeLimit} pendingLimit={status.pendingLimit} />

      {limitHit && !nudgeDismissed && (
        <NudgeCard today={status.today} onDismiss={() => setNudgeDismissed(true)} />
      )}
    </section>
  );
}
