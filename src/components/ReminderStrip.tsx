import ReminderStripBar from "./ReminderStripBar";
import { loadReminders } from "@/lib/reminders/load";

// The alert line across the top of every page, for the people who act on it. It must never break a page: if the
// reminders cannot be worked out, it simply does not show.
export default async function ReminderStrip({ role }: { role: string }) {
  if (role !== "ADMIN" && role !== "EDITOR") return null;
  let reminders;
  try {
    reminders = await loadReminders(role === "ADMIN");
  } catch (e) {
    console.error("[reminders] could not load", e);
    return null;
  }
  const overdue = reminders.filter((r) => r.urgency === "overdue").length;
  const today = reminders.filter((r) => r.urgency === "today").length;
  if (overdue + today === 0) return null;
  return <ReminderStripBar overdue={overdue} today={today} first={reminders[0].title} />;
}
