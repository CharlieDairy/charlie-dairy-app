import Link from "next/link";
import { getLiveUser, hasPermission } from "@/lib/access";
import type { PermissionModuleKey } from "@/lib/permissions";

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

export default async function EntryHome() {
  const user = await getLiveUser();
  if (!user) return null; // the layout already renders AccountBlocked in this case
  const visible = groups
    .map((g) => ({ ...g, tiles: g.tiles.filter((t) => hasPermission(user, t.module, "CREATE")) }))
    .filter((g) => g.tiles.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">What would you like to record?</h1>
      {visible.map((g) => (
        <section key={g.title} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{g.title}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {g.tiles.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                className="block bg-white border border-neutral-200 rounded-lg p-4 shadow-sm active:scale-[0.98] transition"
              >
                <div className="font-medium text-neutral-900">{t.label}</div>
                <div className="text-sm text-neutral-500 mt-1">{t.desc}</div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {visible.length === 0 && (
        <p className="text-sm text-neutral-400">Your account is View Only, so there are no data entry forms for it.</p>
      )}
    </div>
  );
}
