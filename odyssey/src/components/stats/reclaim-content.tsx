"use client";

/** P8F-11: the Reclaim tab, adapted from the Stitch reference screen. */

import { useState } from "react";
import { Camera, Music2, PlaySquare, MessageCircle, AtSign } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { readNumber, readString, writeNumber, writeString } from "@/lib/utils/logger";

const LIMIT_KEY = "odyssey_reclaim_limit_minutes";
const RESTRICT_KEY = "odyssey_reclaim_restrictions";
const APPS = [
  { id: "instagram", label: "Instagram", Icon: Camera },
  { id: "tiktok", label: "TikTok", Icon: Music2 },
  { id: "shorts", label: "YouTube Shorts", Icon: PlaySquare },
  { id: "x", label: "X", Icon: AtSign },
  { id: "reddit", label: "Reddit", Icon: MessageCircle },
];

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-surface-container-low p-5 shadow-sm ${className}`}>
      {children}
    </section>
  );
}

function Insights() {
  return (
    <div className="space-y-4">
      <Card className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">This week</span>
          <span className="px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface-variant text-[10px] font-mono">
            Awaiting data
          </span>
        </div>
        <p className="text-3xl font-extrabold tabular-nums text-on-surface">-- hrs -- min</p>
        <p className="text-xs text-on-surface-variant">Daily average will calculate automatically.</p>
      </Card>

      <Card className="text-center space-y-2">
        <p className="text-base font-bold text-on-surface">Screen time data is not available yet</p>
        <p className="text-xs text-on-surface-variant">
          Your daily usage and patterns will appear here once tracking begins.
        </p>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-on-surface">By category</h3>
          <span className="text-[10px] font-mono text-on-surface-variant">Weekly</span>
        </div>
        {[
          ["Social", "bg-primary"],
          ["Video", "bg-secondary"],
          ["Productivity", "bg-primary/70"],
          ["Other", "bg-outline"],
        ].map(([label, color]) => (
          <div key={label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-on-surface">{label}</span>
              <span className="font-mono text-on-surface-variant">--</span>
            </div>
            <div className="h-2 rounded-full bg-surface-container-high overflow-hidden">
              <div className={`h-full w-0 rounded-full ${color}`} />
            </div>
          </div>
        ))}
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-on-surface">Daily trend</h3>
          <span className="text-[10px] font-mono text-on-surface-variant">Mon to Sun</span>
        </div>
        <div className="grid grid-cols-7 gap-2 items-end h-20">
          {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
            <div key={`${day}-${index}`} className="flex flex-col items-center gap-2 h-full justify-end">
              <span className="w-full max-w-4 h-1.5 rounded-full bg-surface-container-high" />
              <span className="text-[10px] font-mono text-on-surface-variant">{day}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-2">
        <h3 className="text-sm font-bold text-on-surface">Top apps</h3>
        <p className="text-xs text-on-surface-variant">No app usage recorded yet.</p>
      </Card>
    </div>
  );
}

function Controls() {
  const [limit, setLimit] = useState(() => readNumber(LIMIT_KEY, 30));
  const [restricted, setRestricted] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(readString(RESTRICT_KEY, "[]"));
      return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  });

  const changeLimit = (delta: number) => {
    const next = Math.min(120, Math.max(5, limit + delta));
    setLimit(next);
    writeNumber(LIMIT_KEY, next);
  };
  const toggle = (id: string) => {
    const next = restricted.includes(id) ? restricted.filter((item) => item !== id) : [...restricted, id];
    setRestricted(next);
    writeString(RESTRICT_KEY, JSON.stringify(next));
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-on-surface">Daily reels and shorts limit</h3>
          <p className="text-xs text-on-surface-variant">Set a gentle daily boundary for short-form video.</p>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-surface-container-high p-3">
          <button
            type="button"
            aria-label="Decrease daily limit by 5 minutes"
            disabled={limit <= 5}
            onClick={() => changeLimit(-5)}
            className="w-11 h-11 rounded-full bg-surface-container text-on-surface flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <span className="text-xl leading-none">-</span>
          </button>
          <span className="text-xl font-extrabold tabular-nums text-on-surface">{limit} min</span>
          <button
            type="button"
            aria-label="Increase daily limit by 5 minutes"
            disabled={limit >= 120}
            onClick={() => changeLimit(5)}
            className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            <span className="text-xl leading-none">+</span>
          </button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-on-surface">App and platform choices</h3>
          <p className="text-xs text-on-surface-variant">Choices stay on this device. Restriction enforcement is not built yet.</p>
        </div>
        {APPS.map(({ id, label, Icon }) => (
          <div key={id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-high p-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center text-primary shrink-0">
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-sm text-on-surface truncate">{label}</span>
            </div>
            <Switch
              checked={restricted.includes(id)}
              onCheckedChange={() => toggle(id)}
              aria-label={`Choose ${label} for restrictions`}
            />
          </div>
        ))}
      </Card>
    </div>
  );
}

export function ReclaimContent() {
  const [tab, setTab] = useState<"insights" | "controls">("insights");
  return (
    <div className="flex-1 flex flex-col w-full max-w-xl mx-auto px-4 pb-20 pt-2 space-y-4">
      <div className="pt-1">
        <h2 className="text-xl font-bold tracking-tight text-on-surface">Reclaim</h2>
        <p className="text-xs text-on-surface-variant">Understand and manage your daily screen time.</p>
      </div>
      <div className="p-1 rounded-full bg-surface-container grid grid-cols-2 gap-1">
        {(["insights", "controls"] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`py-2.5 rounded-full text-xs font-semibold capitalize cursor-pointer transition-colors ${
              tab === id ? "bg-primary text-on-primary shadow-sm" : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {id}
          </button>
        ))}
      </div>
      {tab === "insights" ? <Insights /> : <Controls />}
    </div>
  );
}
