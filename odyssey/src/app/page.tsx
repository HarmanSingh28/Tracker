"use client";

/**
 * The first-run flow (A1 / XL14).
 *
 * This replaces a 710-line single-page marketing pitch with a step flow.
 * Three things changed beyond structure, and all three matter:
 *
 *   1. One way in. The old page had a "Launch App" header button, an
 *      "Explore Habit Studio" hero button and five footer links, and every one
 *      of them called `enterApp()` -- which marked onboarding complete. Four
 *      buttons could skip the entire introduction. Those are gone; the only way
 *      to reach the app is to finish the flow.
 *
 *   2. Habits created here are real. Step 2 uses the same
 *      `CreateHabitModal` the Habits tab uses and writes through the same store
 *      action, so nothing has to be copied or synced afterwards -- the habits are
 *      already on the Habits tab when the flow ends.
 *
 *   3. The profile must exist before a habit can save. `addHabit` needs a
 *      `userId`, so the flow awaits `getOrCreateUser()` on mount. Without it the
 *      first habit silently fails to write, and the user reaches a "your habits"
 *      step that is empty for no visible reason.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Compass } from "lucide-react";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { StepIntro } from "@/components/onboarding/step-intro";
import { StepCircadian } from "@/components/onboarding/step-circadian";
import { StepWelcomeHabits } from "@/components/onboarding/step-welcome-habits";
import { StepYourHabits, type OnboardingHabit } from "@/components/onboarding/step-your-habits";
import { StepBasics } from "@/components/onboarding/step-basics";
import { StepProtocol } from "@/components/onboarding/step-protocol";
import { CreateHabitModal } from "@/components/habits/create-habit-modal";
import { hasCompletedOnboarding, markOnboardingComplete } from "@/lib/utils/onboarding";
import { writePrimaryGoal } from "@/lib/utils/habit-template-order";
import { type HabitCategory } from "@/lib/db";
import { periodFromTime } from "@/lib/utils/time-period";
import {
  FIRST_STEP,
  canAdvance,
  isFirstStep,
  nextStep,
  prevStep,
  type OnboardingStep,
} from "@/lib/utils/onboarding-flow";
import { useHabitStore } from "@/lib/stores/habit-store";
import { getOrCreateUser } from "@/lib/user";

export default function OnboardingPage() {
  const router = useRouter();

  // First-run gate. The flag is read in an effect, never during render, so the
  // server pass and the first client render agree. `isChecking` starts true and
  // holds a plain splash until the browser has answered.
  const [isChecking, setIsChecking] = useState(true);

  // BUG-25. In Next 16 the object `useRouter()` returns changes identity on
  // every navigation (its memo includes the layout's bfcacheId), so with
  // `[router]` deps this effect re-ran on EVERY route change. This page stays
  // mounted (hidden) in the keep-alive shell after its redirect -- and the
  // phone's session always starts here, because the APK loads the root URL on
  // every cold start -- so each later navigation re-fired
  // `replace("/planner")`: Quick Schedule appeared and ~70ms later flipped
  // back to the Planner, every time. The gate runs once per mount.
  const checkedRef = useRef(false);

  useEffect(() => {
    if (checkedRef.current) return;
    checkedRef.current = true;
    if (hasCompletedOnboarding()) {
      router.replace("/planner");
      return;
    }
    // One extra render, once, on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsChecking(false);
  }, [router]);

  const [step, setStep] = useState<OnboardingStep>(FIRST_STEP);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  // M16 -- the goal tag tapped on the habits step, if any. Held as the modal's
  // `defaults` shape so an unknown category from a tag can never be injected.
  const [createDefaults, setCreateDefaults] = useState<
    { name?: string; icon?: string; category?: HabitCategory } | null
  >(null);

  /**
   * Habits created *in this flow*. Deliberately not "all habits in the store":
   * a returning user who cleared the onboarding flag already has habits, and
   * presenting those as the ones they just added would be a lie. Ids are
   * captured as they are created, so step 3 can only ever show these.
   */
  const [created, setCreated] = useState<OnboardingHabit[]>([]);

  /** The profile. Null until resolved -- the create button stays disabled. */
  const [profileId, setProfileId] = useState<string | null>(null);

  const addHabit = useHabitStore((s) => s.addHabit);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);

  useEffect(() => {
    let cancelled = false;
    getOrCreateUser()
      .then((u) => {
        if (!cancelled) setProfileId(u.id);
      })
      .catch(() => {
        // Leave it null: the create button stays disabled and the flow remains
        // usable. A failure here must not strand the user on a blank screen.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBegin = useCallback(() => setStep("circadian"), []);

  const handleNext = useCallback(() => {
    const n = nextStep(step);
    if (n) setStep(n);
  }, [step]);

  const handleBack = useCallback(() => {
    const p = prevStep(step);
    // Never before the first step. The shell hides Back there, and this is the
    // guard that keeps a stale event from doing it anyway.
    if (p && !isFirstStep(step)) setStep(p);
  }, [step]);

  const handleCommit = useCallback(() => {
    markOnboardingComplete();
    router.replace("/planner");
  }, [router]);

  // A5 -- skipping the hold. Same destination and the same completion flag as
  // committing: the user is declining the *ritual*, not the app, and the flag
  // means "the first-run flow is finished" rather than "the ceremony happened".
  // Deliberately the same handler, so the two exits cannot drift apart.
  const handleSkipProtocol = handleCommit;

  const handleCreateHabit = useCallback(
    async (data: {
      name: string;
      icon: string;
      category?: HabitCategory;
      frequency: number;
      targetDays: number[];
      /** A wall-clock time the user typed ("HH:MM"); empty means anytime. */
      timeOfDay?: string;
      /** A template's period bucket; a typed time overrides it. */
      period?: "morning" | "afternoon" | "evening";
    }) => {
      // Guarded rather than trusted: `addHabit` needs a userId, and calling it
      // with null would fail silently -- which reads as "the app ate my habit".
      if (!profileId) return;

      const habit = await addHabit({
        userId: profileId,
        name: data.name,
        icon: data.icon,
        category: data.category,
        frequency: "daily",
        targetDaysPerWeek: data.targetDays.length,
        targetDays: data.targetDays,
        timeOfDay: data.timeOfDay || undefined,
        period: data.timeOfDay ? periodFromTime(data.timeOfDay) : data.period,
        archivedAt: undefined,
      });

      setCreated((prev) => [
        ...prev,
        { id: habit.id, name: habit.name, icon: habit.icon, targetDays: data.targetDays },
      ]);
    },
    [profileId, addHabit]
  );

  const handleRemoveHabit = useCallback(
    async (id: string) => {
      await deleteHabit(id);
      setCreated((prev) => prev.filter((h) => h.id !== id));
    },
    [deleteHabit]
  );

  if (isChecking) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 text-on-surface">
        <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/40 flex items-center justify-center text-primary">
          <Compass className="w-6 h-6 animate-spin-slow" />
        </div>
        <span className="text-sm font-mono font-bold tracking-tight">ODYSSEY</span>
      </div>
    );
  }

  return (
    <>
      <OnboardingShell
        step={step}
        onNext={handleNext}
        onBack={handleBack}
        canGoNext={canAdvance(step)}
        // Two controls that do the same thing is the duplicate-control mistake
        // (M3's two (+) marks): `intro` has its own "Begin Your Odyssey" CTA, and
        // `protocol` exits only via the hold. Neither gets a shell Next button.
        showNext={step !== "protocol" && step !== "intro"}
        // The welcome step already has "Add your first habit" as its action.
        // A neutral "Next" beside it reads as an equal alternative when it
        // actually skips the whole point of the step, so it says so.
        nextLabel={
          step === "welcome" ? (created.length > 0 ? "Continue" : "Skip for now") : "Next"
        }
      >
        {step === "intro" && <StepIntro onBegin={handleBegin} addedCount={created.length} />}

        {step === "circadian" && <StepCircadian />}

        {step === "welcome" && (
          <StepWelcomeHabits
            onOpenCreate={(tag) => {
          // A3 -- persist the goal id, not just the suggestion shape. Without
          // this the library cannot be ordered for this user after onboarding,
          // because the tag id never left this component's state.
          if (tag) writePrimaryGoal(tag.id);
          setCreateDefaults(tag?.suggestion ?? null);
          setIsCreateOpen(true);
        }}
            addedCount={created.length}
          />
        )}

        {step === "habits" && (
          <StepYourHabits
            habits={created}
            onRemove={handleRemoveHabit}
            onAddMore={() => {
          setCreateDefaults(null);
          setIsCreateOpen(true);
        }}
          />
        )}

        {/* The habit this flow created, so the "mark it done" card shows their
            own habit rather than an invented one. `created` can legitimately be
            empty -- the habits step allows zero -- and the card falls back to a
            neutral placeholder rather than inventing a habit to display. */}
        {step === "basics" && (
          <StepBasics habit={created[0] ? { name: created[0].name, icon: created[0].icon } : undefined} />
        )}

        {step === "protocol" && (
          <StepProtocol onCommit={handleCommit} onSkip={handleSkipProtocol} />
        )}
      </OnboardingShell>

      <CreateHabitModal
        // M16 -- remount when the suggestion changes. This modal returns `null`
        // while closed but keeps its hooks, so `useState(defaults ?? "")` ran
        // once on first render with `defaults` still null and never re-read it --
        // tapping a goal tag opened an EMPTY form. Changing the key gives the
        // initialisers a fresh mount, which is also why no setState-in-effect was
        // needed (that would trip the react-hooks lint rule).
        key={createDefaults?.name ?? "blank"}
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setCreateDefaults(null);
        }}
        onSave={handleCreateHabit}
        existingHabitNames={created.map((h) => h.name)}
        // M16 -- carries the tapped goal tag's suggestion. Cleared on close so
        // the next plain "Add another habit" opens empty rather than inheriting
        // the previous tag's name and category.
        defaults={createDefaults ?? undefined}
      />
    </>
  );
}