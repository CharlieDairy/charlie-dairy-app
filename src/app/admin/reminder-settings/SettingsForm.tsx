"use client";

import { useKeptForm } from "@/components/useKeptForm";
import { saveReminderSettings, type FormState } from "@/app/entry/reminderActions";
import type { ReminderSettings } from "@/lib/reminders/build";

const FIELDS: { name: keyof ReminderSettings; label: string; hint: string }[] = [
  { name: "oilEveryDays", label: "Change milking machine oil every (days)", hint: "Leave empty for no reminder." },
  { name: "aiTargetPerMonth", label: "Inseminations wanted each month", hint: "Leave empty for no target." },
  { name: "progesteroneFrom", label: "Progesterone reminder from day", hint: "Days after insemination." },
  { name: "progesteroneTo", label: "Progesterone reminder to day", hint: "" },
  { name: "heatWatchFrom", label: "Watch for return to heat from day", hint: "" },
  { name: "heatWatchTo", label: "Watch for return to heat to day", hint: "" },
];

export default function SettingsForm({ settings }: { settings: ReminderSettings }) {
  const [state, onSubmit, isPending] = useKeptForm<FormState>(saveReminderSettings, undefined);
  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.name} className="flex flex-col gap-1 text-sm font-medium text-neutral-800">
            {f.label}
            <input type="text" inputMode="numeric" name={f.name} defaultValue={settings[f.name] ?? ""} className="rounded-md border border-neutral-300 px-3 py-2 font-normal" />
            {f.hint && <span className="text-xs font-normal text-neutral-500">{f.hint}</span>}
          </label>
        ))}
      </div>
      <button type="submit" disabled={isPending} className="self-start rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {isPending ? "Saving..." : "Save"}
      </button>
      {state && <p role="status" className={`text-sm ${state.success ? "text-green-700" : "text-red-700"}`}>{state.message}</p>}
    </form>
  );
}
