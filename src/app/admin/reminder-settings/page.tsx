import { formatDate } from "@/lib/format";
import { getLiveUser } from "@/lib/access";
import { getOilChanges, getReminderSettings } from "@/lib/reminders/settings";
import { removeOilChange } from "@/app/entry/reminderActions";
import SettingsForm from "./SettingsForm";

export default async function ReminderSettingsPage() {
  const [settings, oil, user] = await Promise.all([getReminderSettings(), getOilChanges(5), getLiveUser()]);
  const isAdmin = user?.role === "ADMIN"; // removing a record is a delete
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Reminder Settings</h1>
        <p className="text-sm text-neutral-500">
          Vaccine and deworming intervals are set in Vaccines and Health Schedules. Pregnancy checks stay at day 40, confirmed by day 60.
        </p>
      </div>
      <SettingsForm settings={settings} />
      {oil.length > 0 && (
        <section className="rounded-lg border border-neutral-200 bg-white p-4">
          <h2 className="font-semibold text-neutral-900">Last oil changes recorded</h2>
          <ul className="mt-2 flex flex-col gap-2 text-sm">
            {oil.map((o) => (
              <li key={o.id} className="flex items-center gap-3">
                <span className="flex-1">
                  {formatDate(o.date)} - {o.by}
                </span>
                {isAdmin && (
                  <form action={removeOilChange}>
                    <input type="hidden" name="id" value={o.id} />
                    <button type="submit" className="rounded-md border border-neutral-300 px-3 py-1 text-red-700">
                      Remove
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
