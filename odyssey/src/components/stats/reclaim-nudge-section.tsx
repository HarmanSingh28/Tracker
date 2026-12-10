"use client";

import { Switch } from "@/components/ui/switch";

export function ReclaimNudgeToggles({
  nudge,
  onAllowFocusSession,
}: {
  nudge: { allowFocusSession: boolean };
  onAllowFocusSession: (value: boolean) => void;
}) {
  return (
    <section className="space-y-4 rounded-2xl bg-surface-container-low p-4">
      <h3 className="text-sm font-bold text-on-surface">Focus settings</h3>
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-sm text-on-surface block">Allow in Focus session</span>
          <span className="text-[11px] text-on-surface-variant">Use this app during focus sessions</span>
        </div>
        <Switch
          checked={nudge.allowFocusSession}
          onCheckedChange={onAllowFocusSession}
          aria-label="Allow app in Focus session"
        />
      </div>
      <p className="text-[11px] text-on-surface-variant">
        In focus: Distracting apps are blocked and Need Friction apps are delayed. Outside focus: Distracting apps get a 10-second wait.
      </p>
    </section>
  );
}
