"use client";

import { useEffect, useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { readString, writeString } from "@/lib/utils/logger";
import {
  readReelStatus,
  enableReelCounting,
  disableReelCounting,
  resetReelCountToday,
  setReelLimit,
  isCountingUnhealthy,
  openAccessibilitySettings,
  isOverlayPermissionGranted,
  openOverlayPermissionSettings,
  enableReelBubble,
  disableReelBubble,
  isReelBubbleEnabled,
  setHideFromPaymentsEnabled,
  isHideFromPaymentsEnabled,
  type ReelStatus,
} from "@/lib/utils/android-bridge";
import { ReelsPermissionGuide } from "./reels-permission-guide";
import { ReelsProgress } from "./reels-progress";

const NUDGE_KEY = "odyssey_reel_nudge_dismissed";

function HealthBanner({ onFix }: { onFix: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-xl px-4 py-3 bg-[var(--category-friction)]/10 space-y-1.5"
    >
      <div className="flex items-center gap-3">
        <span className="flex-1 text-sm font-medium text-[var(--category-friction)]">
          Counting paused - enable Odyssey in Accessibility
        </span>
        <button
          type="button"
          onClick={onFix}
          className="shrink-0 px-3 py-1 rounded-lg bg-[var(--category-friction)]/20 text-xs font-semibold text-[var(--category-friction)] cursor-pointer"
        >
          Open settings
        </button>
      </div>
      <p className="text-[11px] text-on-surface-variant leading-relaxed">
        Go to <span className="font-semibold">Downloaded apps → Odyssey → Use Odyssey</span>.
        If greyed out on Android 13+, open <span className="font-semibold">Settings → Apps → Odyssey → ⋮ → Allow restricted settings</span> first.
      </p>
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
      <button type="button" onClick={dismiss} className="mx-auto text-xs font-bold text-primary cursor-pointer px-3 py-1 rounded-lg bg-surface-container-low hover:bg-surface-container">
        Done for today
      </button>
    </div>
  );
}

export function ReelsCountSection() {
  // null until the phone answers. Reading the bridge in a state initializer made
  // the prerendered "counting off" HTML disagree with a phone that has it on.
  const [status, setStatus] = useState<ReelStatus | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const fresh = readReelStatus();
      setStatus(fresh);
      setNudgeDismissed(fresh.today !== "" && readString(NUDGE_KEY, "") === fresh.today);
    };

    refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const openSettings = () => {
    openAccessibilitySettings();
  };

  const confirmEnable = () => {
    enableReelCounting();
    setShowGuide(false);
    setStatus(readReelStatus());
    openSettings();
  };

  if (status === null) return null;

  if (!status.enabled) {
    if (showGuide) {
      return (
        <ReelsPermissionGuide
          onOpenSettings={confirmEnable}
          onDismiss={() => setShowGuide(false)}
        />
      );
    }
    return (
      <section className="flex items-center justify-between gap-3 px-1 py-2">
        <span className="text-sm text-on-surface-variant">Reel counting off</span>
        <button
          type="button"
          onClick={() => {
            // If the Accessibility service is already on, just turn counting on.
            // Only show the permission guide when the service still needs enabling.
            if (status.serviceHealthy) {
              enableReelCounting();
              setStatus(readReelStatus());
            } else {
              setShowGuide(true);
            }
          }}
          className="text-xs font-semibold text-primary cursor-pointer"
        >
          Enable
        </button>
      </section>
    );
  }

  // Exact-only counting: the fallback tier enforces but never counts, so an
  // unbound Accessibility service always means counting is paused.
  const unhealthy = isCountingUnhealthy(status);
  const limitHit = !unhealthy && status.count !== null && status.count >= status.activeLimit;

  return (
    <section className="flex flex-col gap-3">
      {unhealthy && <HealthBanner onFix={openSettings} />}

      {/* The off switch stays reachable while paused: the old layout hid this
          card behind !unhealthy, so counting could be turned on but never off. */}
      <div className="rounded-xl bg-surface-container-lowest shadow-sm px-4 py-3 flex items-center justify-between gap-4">
        <div>
          <p className="text-3xl font-bold text-on-surface tabular-nums leading-none">
            {unhealthy ? "-" : status.count ?? "-"}
          </p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {unhealthy ? "paused until Accessibility is allowed" : "reels watched today"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!unhealthy && (status.count ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => {
                resetReelCountToday();
                setStatus(readReelStatus());
              }}
              className="text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              Reset
            </button>
          )}
          <Switch
            checked
            onCheckedChange={() => {
              disableReelCounting();
              setStatus(readReelStatus());
            }}
            aria-label="Turn off reel counting"
          />
        </div>
      </div>

      <LimitStepper activeLimit={status.activeLimit} pendingLimit={status.pendingLimit} />

      {/* P8F-8: live-count bubble opt-in. Requires overlay permission. */}
      <div className="rounded-xl bg-surface-container-lowest shadow-sm px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex-1">
          <p className="text-sm font-medium text-on-surface">Live count bubble</p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Show today&apos;s count over other apps while scrolling
          </p>
        </div>
        <Switch
          checked={isReelBubbleEnabled()}
          onCheckedChange={(checked) => {
            if (checked) {
              if (!isOverlayPermissionGranted()) {
                openOverlayPermissionSettings();
                return;
              }
              enableReelBubble();
            } else {
              disableReelBubble();
            }
            setStatus(readReelStatus());
          }}
          aria-label="Toggle live count bubble"
        />
      </div>

      {/* Opt-in: hide the Accessibility service from payment apps' security warnings. */}
      <div className="rounded-xl bg-surface-container-lowest shadow-sm px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex-1">
          <p className="text-sm font-medium text-on-surface">Hide from payment apps</p>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Turn accessibility off automatically in payment apps so they stop showing security warnings. It turns back on automatically when you open any other app.
          </p>
        </div>
        <Switch
          checked={isHideFromPaymentsEnabled()}
          onCheckedChange={(checked) => {
            setHideFromPaymentsEnabled(checked);
            setStatus(readReelStatus());
          }}
          aria-label="Toggle hide from payment apps"
        />
      </div>

      {!unhealthy && <ReelsProgress byApp={status.byApp} byHour={status.byHour} />}

      {limitHit && !nudgeDismissed && (
        <NudgeCard today={status.today} onDismiss={() => setNudgeDismissed(true)} />
      )}
    </section>
  );
}
