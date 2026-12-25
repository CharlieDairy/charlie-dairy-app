import Link from "next/link";
import { getLiveUser, hasPermission } from "@/lib/access";
import type { PermissionModuleKey } from "@/lib/permissions";
import ReminderList from "@/components/ReminderList";
import { addDaysKey, buildReminders, healthPlan } from "@/lib/reminders/build";
import { loadReminderInput } from "@/lib/reminders/load";
import OilChangeForm from "./OilChangeForm";
import { markReminderDone } from "./reminderActions";

type Tile = { href: string; label: string; desc: string; module: PermissionModuleKey };

// The three kinds of record: the day as a whole, something that happened to one animal, and money.
const groups: { title: string; tiles: Tile[] }[] = [
  {
    title: "The day",
    tiles: [
      { href: "/entry/daily", label: "Day Sheet", desc: "The whole day on one sheet: milk by cow, sales, milk used, feed, notes", module: "milk" },
      { href: "/entry/feed", label: "Feed Entry", desc: "A second delivery, or a feed the sheet does not have", module: "feed" },
    ],
  },
  {
    title: "An animal",
    tiles: [
      { href: "/entry/breeding/reproduction", label: "Heat, A.I. and PD", desc: "Heat, insemination and pregnancy check", module: "breeding" },
      { href: "/entry/breeding/calving", label: "Calving", desc: "Record a calving and its calf", module: "breeding" },
      { href: "/entry/health/treatment", label: "Treatment", desc: "An illness and the medicine given", module: "health" },
      { href: "/entry/health/vaccination", label: "Vaccination", desc: "A vaccine or deworming given", module: "health" },
      { href: "/entry/weight", label: "Weight", desc: "Record an animal's weight", module: "weight" },
    ],
  },
  {
    title: "Money",
    tiles: [
      { href: "/entry/cash", label: "Cash Entry", desc: "Record cash in / cash out", module: "financial" },
      { href: "/entry/team/salary", label: "Salary Payment", desc: "Pay an employee's salary", module: "team" },
    ],
  },
];

const month = (key: string | null) =>
  key ? new Date(`${key}T00:00:00.000Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : "-";

export default async function TodayPage() {
  const user = await getLiveUser();
  if (!user) return null; // the layout already renders AccountBlocked in this case
  const visible = groups
    .map((g) => ({ ...g, tiles: g.tiles.filter((t) => hasPermission(user, t.module, "CREATE")) }))
    .filter((g) => g.tiles.length > 0);

  const isAdmin = user.role === "ADMIN";
  const input = await loadReminderInput(isAdmin);
  const { settings, lastOilChange, today } = input;
  const protocol = [
    ["Heat seen", "Record it. Inseminate about 12 hours after standing heat is first seen."],
    ["Day 0", "Record the insemination with the date it was done."],
    [`Day ${settings.progesteroneFrom} to ${settings.progesteroneTo}`, "Progesterone, as the vet advises. Tick it off here."],
    [`Day ${settings.heatWatchFrom} to ${settings.heatWatchTo}`, "Watch for heat. A heat now means she did not conceive."],
    ["Day 40", "Pregnancy check."],
    ["Day 60", "Result must be confirmed: pregnant or open."],
    ["Pregnant", "Dry off about 60 days before calving. Calving at about day 280."],
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Today</h1>

      <ReminderList reminders={buildReminders(input)} onDone={markReminderDone} />

      {visible.map((g) => (
        <section key={g.title} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Record: {g.title}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {g.tiles.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                className="block rounded-lg border border-neutral-200 bg-white p-4 shadow-sm transition active:scale-[0.98]"
              >
                <div className="font-medium text-neutral-900">{t.label}</div>
                <div className="mt-1 text-sm text-neutral-500">{t.desc}</div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section id="oil" className="flex flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold text-neutral-900">Milking machine oil</h2>
        <p className="text-sm text-neutral-600">
          {lastOilChange ? `Last changed ${lastOilChange}.` : "No oil change recorded yet."}{" "}
          {settings.oilEveryDays ? (
            lastOilChange && `Next due ${addDaysKey(lastOilChange, settings.oilEveryDays)} (every ${settings.oilEveryDays} days).`
          ) : isAdmin ? (
            <>
              No reminder until you set how often, in <Link href="/admin/reminder-settings" className="font-semibold underline">Reminder Settings</Link>.
            </>
          ) : (
            "The Admin has not set how often it is due."
          )}
        </p>
        <OilChangeForm today={today} />
      </section>

      <details className="rounded-lg border border-neutral-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-neutral-900">A.I. protocol</summary>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {protocol.map(([when, what]) => (
              <tr key={when} className="border-t border-neutral-100 align-top">
                <td className="whitespace-nowrap py-2 pr-4 font-medium">{when}</td>
                <td className="py-2">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-sm text-neutral-500">A general protocol. Have your vet confirm it.</p>
      </details>

      <details className="rounded-lg border border-neutral-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-neutral-900">Vaccine and deworming months</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-neutral-500">
                <th className="py-1 pr-4 font-medium">Vaccine</th>
                <th className="py-1 pr-4 font-medium">Every</th>
                <th className="py-1 pr-4 font-medium">Last given</th>
                <th className="py-1 font-medium">Next due</th>
              </tr>
            </thead>
            <tbody>
              {healthPlan(input).map((r) => (
                <tr key={r.name} className="border-t border-neutral-100">
                  <td className="py-2 pr-4 font-medium">{r.name}</td>
                  <td className="whitespace-nowrap py-2 pr-4">{r.everyDays} days</td>
                  <td className="whitespace-nowrap py-2 pr-4">{r.lastGiven ? month(r.lastGiven) : "No record"}</td>
                  <td className="whitespace-nowrap py-2">{r.nextDue ? month(r.nextDue) : "Now"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
