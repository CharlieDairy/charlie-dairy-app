import { datesAsDMY } from "@/lib/format";
import Link from "next/link";
import type { Reminder, Urgency } from "@/lib/reminders/build";

const GROUPS: { urgency: Urgency; title: string; box: string; head: string }[] = [
  { urgency: "overdue", title: "Overdue", box: "border-red-200 bg-red-50", head: "text-red-800" },
  { urgency: "today", title: "To do today", box: "border-amber-200 bg-amber-50", head: "text-amber-800" },
  { urgency: "soon", title: "Coming up", box: "border-neutral-200 bg-white", head: "text-neutral-600" },
];

/** Reminders in three groups. `onDone` saves a tick for the ones that are done by hand. */
export default function ReminderList({ reminders, onDone }: { reminders: Reminder[]; onDone: (formData: FormData) => Promise<void> }) {
  if (reminders.length === 0) return <p className="rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600">Nothing is due.</p>;
  return (
    <div className="flex flex-col gap-4">
      {GROUPS.map((g) => {
        const list = reminders.filter((r) => r.urgency === g.urgency);
        if (list.length === 0) return null;
        return (
          <section key={g.urgency} className="flex flex-col gap-2">
            <h2 className={`text-sm font-semibold uppercase tracking-wide ${g.head}`}>
              {g.title} ({list.length})
            </h2>
            <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {list.map((r) => (
                <li key={r.key} className={`flex items-start gap-3 rounded-lg border p-3 ${g.box}`}>
                  <Link href={r.href} className="min-w-0 flex-1">
                    <span className="block font-medium text-neutral-900">{datesAsDMY(r.title)}</span>
                    <span className="block text-sm text-neutral-600">{datesAsDMY(r.detail)}</span>
                  </Link>
                  {r.doneKey && (
                    <form action={onDone}>
                      <input type="hidden" name="key" value={r.doneKey} />
                      <button type="submit" className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-semibold text-neutral-800">
                        Done
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
