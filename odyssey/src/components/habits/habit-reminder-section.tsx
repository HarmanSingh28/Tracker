"use client";

/**
 * HD6: the folded Reminder group on the habit edit page. Kept apart from the
 * already-large modal; both controls are existing Odyssey form primitives.
 */

import { FormSection } from "./form-section";
import { HabitTimeField } from "./habit-time-field";

interface HabitReminderSectionProps {
  value: string;
  onChange: (value: string) => void;
  open: boolean;
  onToggle: () => void;
}

export function HabitReminderSection({
  value,
  onChange,
  open,
  onToggle,
}: HabitReminderSectionProps) {
  return (
    <FormSection
      title="Reminder"
      open={open}
      onToggle={onToggle}
    >
      <HabitTimeField
        value={value}
        onChange={onChange}
        label="Remind me at"
        hint={null}
        ariaLabel="Reminder time"
      />
    </FormSection>
  );
}
