"use client";

import { Switch } from "@/components/ui/switch";
import type { UsageReport } from "@/lib/utils/android-bridge";

export function ReclaimNudgeToggles({
  nudge,
  onProductiveCheck,
  onMilestoneNudges,
  onAllowFocusSession,
}: {
  nudge: { productiveCheck: boolean; milestoneNudges: boolean; allowFocusSession: boolean };
  onProductiveCheck: (value: boolean) => void;
  onMilestoneNudges: (value: boolean) => void;
  onAllowFocusSession: (value: boolean) => void;
}) {
  return (
    <section className="space-y-4 rounded-2xl bg-surface-container-low p-4">
      <h3 className="text-sm font-bold text-on-surface">Nudge &amp; focus settings</h3>
      <div className="flex items-center justify-between">
        <span className="text-sm text-on-surface">10-min productive check</span>
        <Switch checked={nudge.productiveCheck} onCheckedChange={onProductiveCheck} />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm text-on-surface">Usage milestone nudges</span>
        <Switch checked={nudge.milestoneNudges} onCheckedChange={onMilestoneNudges} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-sm text-on-surface block">Allow in Focus session</span>
          <span className="text-[11px] text-on-surface-variant">Show in Focus allowed-apps list</span>
        </div>
        <Switch
          checked={nudge.allowFocusSession}
          onCheckedChange={onAllowFocusSession}
          aria-label="Allow app in Focus session"
        />
      </div>
    </section>
  );
}

export function ReclaimBorrowSection({
  limitMinutes,
  borrowedMinutes,
  report,
  appId,
  onBorrow,
}: {
  limitMinutes: number;
  borrowedMinutes: number;
  report: UsageReport | null;
  appId: string;
  onBorrow: (amount: number) => void;
}) {
  const usageRecord = report ? report.apps[appId] : undefined;
  const usedMs = usageRecord ? usageRecord.todayMs : 0;
  const usedMins = Math.floor(usedMs / 60000);
  const isOverLimit = usedMins >= limitMinutes;
  
  if (!report || !isOverLimit) return null;

  const maxBorrow = Math.floor(limitMinutes * 0.5);
  const remainingBorrow = Math.max(0, maxBorrow - borrowedMinutes);
  const exhausted = remainingBorrow === 0;

  return (
    <section className="space-y-2 rounded-2xl bg-surface-container-low p-4">
      <h3 className="text-sm font-bold text-on-surface">Borrow time</h3>
      {exhausted ? (
        <p className="text-sm text-[var(--category-distracting)] font-semibold">Limit reached for today</p>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-on-surface-variant">Borrow up to {maxBorrow}m from tomorrow if you hit the limit today.</p>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface">Borrowed: {borrowedMinutes}m / {maxBorrow}m</span>
            <button
              type="button"
              onClick={() => onBorrow(5)}
              className="px-3 py-1.5 rounded-full bg-primary text-on-primary text-xs font-semibold cursor-pointer"
            >
              Borrow 5m more
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
