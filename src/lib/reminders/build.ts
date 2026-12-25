// What the farm has to do, worked out from the records already kept. Pure (data in, list out) so the rules are tested
// without a database. Dates are farm dates written "YYYY-MM-DD".

import { animalEventHref, type AnimalEventKey } from "@/lib/animalEvents";
import type { BreedingCode } from "@/lib/breeding/status";

export type Urgency = "overdue" | "today" | "soon";
export type Topic = "Breeding" | "Health" | "Stock" | "Machine" | "Records";

export type Reminder = {
  key: string;
  topic: Topic;
  urgency: Urgency;
  title: string;
  detail: string;
  href: string;
  /** set when the reminder can be ticked off by hand */
  doneKey?: string;
};

export type ReminderSettings = {
  /** days between milking machine oil changes; null until the owner sets it */
  oilEveryDays: number | null;
  /** inseminations wanted each month; null = no target */
  aiTargetPerMonth: number | null;
  progesteroneFrom: number;
  progesteroneTo: number;
  heatWatchFrom: number;
  heatWatchTo: number;
};

export const DEFAULT_SETTINGS: ReminderSettings = {
  oilEveryDays: null,
  aiTargetPerMonth: null,
  progesteroneFrom: 6,
  progesteroneTo: 8,
  heatWatchFrom: 18,
  heatWatchTo: 24,
};

export type AnimalInput = {
  id: string;
  tag: string;
  status: string;
  code: BreedingCode | null;
  /** days since the event behind the breeding stage */
  days: number | null;
  lastAi: { id: string; date: string } | null;
  expectedCalving: string | null;
  dryDate: string | null;
};

export type VaccineInput = {
  name: string;
  everyDays: number | null;
  lastGiven: string | null;
  /** next due date written on the latest record, if any */
  nextDue: string | null;
};

export type ReminderInput = {
  today: string;
  settings: ReminderSettings;
  animals: AnimalInput[];
  done: ReadonlySet<string>;
  inseminationsThisMonth: number;
  lastOilChange: string | null;
  vaccines: VaccineInput[];
  deworming: { everyDays: number; lastGiven: string | null } | null;
  feed: { title: string; detail: string; urgent: boolean }[];
  milkedYesterday: boolean;
  /** delete requests waiting for the Admin; 0 for everyone else */
  pendingApprovals: number;
};

const DAY = 86_400_000;
const at = (key: string) => Date.parse(`${key}T00:00:00.000Z`);
export const addDaysKey = (key: string, days: number) => new Date(at(key) + days * DAY).toISOString().slice(0, 10);
/** whole days from `from` to `to` (negative when `to` is earlier) */
export const daysFrom = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY);
const plural = (n: number, word = "day") => `${n} ${word}${n === 1 ? "" : "s"}`;
const tags = (list: AnimalInput[]) => list.map((a) => a.tag).join(", ");

const BOARD = "/entry/breeding/board";

function breeding({ today, animals, settings, done, inseminationsThisMonth }: ReminderInput): Reminder[] {
  const out: Reminder[] = [];
  const waiting: AnimalInput[] = [];

  for (const a of animals) {
    // with an event, the reminder opens that animal ready to record it
    const one = (key: string, urgency: Urgency, title: string, detail: string, event?: AnimalEventKey, doneKey?: string) =>
      out.push({ key: `${key}:${a.tag}`, topic: "Breeding", urgency, title, detail, href: event ? animalEventHref(a.id, event) : BOARD, doneKey });

    switch (a.code) {
      case "IN_HEAT":
        one("heat", "today", `Inseminate tag ${a.tag}`, "Heat has been seen. Record the insemination with its date.", "ai");
        break;
      case "CHECK_DUE":
        one("pd", "today", `Pregnancy check: tag ${a.tag}`, `${plural(a.days ?? 0)} since insemination.`, "pd");
        break;
      case "CHECK_OVERDUE":
        one("pd", "overdue", `Pregnancy check overdue: tag ${a.tag}`, `${plural(a.days ?? 0)} since insemination. Record pregnant or open.`, "pd");
        break;
      case "DUE_TO_CALVE":
        one("calving", "overdue", `Calving expected: tag ${a.tag}`, `Expected ${a.expectedCalving}. Record the calving.`, "calving");
        break;
      case "WAITING_FOR_HEAT":
      case "OPEN":
        waiting.push(a);
        break;
      case "INSEMINATED": {
        if (!a.lastAi) break;
        const day = daysFrom(a.lastAi.date, today);
        const prog = `prog:${a.lastAi.id}`;
        const { progesteroneFrom: from, progesteroneTo: to, heatWatchFrom, heatWatchTo } = settings;
        if (!done.has(prog) && day <= to && day >= from - 2) {
          const when = day >= from ? "today" : "soon";
          one(
            "prog",
            when,
            `Progesterone: tag ${a.tag}`,
            `Due days ${from} to ${to} after insemination (${addDaysKey(a.lastAi.date, from)} to ${addDaysKey(a.lastAi.date, to)}), as the vet advises.`,
            undefined,
            when === "today" ? prog : undefined,
          );
        }
        if (day >= heatWatchFrom && day <= heatWatchTo) {
          one("return", "today", `Watch for heat again: tag ${a.tag}`, `Day ${day} after insemination. A heat now means she did not conceive.`, "heat");
        }
        break;
      }
      case "PREGNANT": {
        if (a.expectedCalving) {
          const left = daysFrom(today, a.expectedCalving);
          if (left <= 14) one("calving", "soon", `Calving soon: tag ${a.tag}`, `Expected ${a.expectedCalving}, in ${plural(left)}.`, "calving");
        }
        break;
      }
    }

    const dry = a.dryDate ?? (a.expectedCalving ? addDaysKey(a.expectedCalving, -60) : null);
    if (a.status === "MILKING" && (a.code === "PREGNANT" || a.code === "DUE_TO_CALVE") && dry) {
      const left = daysFrom(today, dry);
      if (left <= 14 && left > -60) one("dry", left < 0 ? "overdue" : "soon", `Dry off tag ${a.tag}`, `Dry-off date ${dry}.`);
    }
  }

  if (waiting.length) {
    out.push({
      key: "waiting-for-heat",
      topic: "Breeding",
      urgency: "today",
      title: `Watch for heat: ${plural(waiting.length, "animal")} not yet inseminated`,
      detail: `Tags ${tags(waiting)}. Inseminate about 12 hours after standing heat is first seen.`,
      href: BOARD,
    });
  }

  const target = settings.aiTargetPerMonth;
  if (target && inseminationsThisMonth < target) {
    const day = Number(today.slice(8, 10));
    out.push({
      key: "ai-target",
      topic: "Breeding",
      // behind the pace for the month so far
      urgency: inseminationsThisMonth < Math.floor((target * day) / 30) ? "today" : "soon",
      title: `Insemination target: ${inseminationsThisMonth} of ${target} this month`,
      detail: `${plural(target - inseminationsThisMonth, "insemination")} still to do.`,
      href: BOARD,
    });
  }
  return out;
}

export type PlanRow = { name: string; everyDays: number; lastGiven: string | null; nextDue: string | null };

/** When each vaccine and the deworming was last given and is next due. */
export function healthPlan(input: Pick<ReminderInput, "vaccines" | "deworming">): PlanRow[] {
  const next = (lastGiven: string | null, everyDays: number, written: string | null = null) =>
    written ?? (lastGiven ? addDaysKey(lastGiven, everyDays) : null);
  const rows: PlanRow[] = input.vaccines
    .filter((v) => v.everyDays)
    .map((v) => ({ name: v.name, everyDays: v.everyDays!, lastGiven: v.lastGiven, nextDue: next(v.lastGiven, v.everyDays!, v.nextDue) }));
  const d = input.deworming;
  if (d) rows.push({ name: "Deworming", everyDays: d.everyDays, lastGiven: d.lastGiven, nextDue: next(d.lastGiven, d.everyDays) });
  return rows;
}

function health(input: ReminderInput): Reminder[] {
  const out: Reminder[] = [];
  for (const row of healthPlan(input)) {
    const href = "/entry/health/vaccination";
    const push = (urgency: Urgency, title: string, detail: string) => out.push({ key: `health:${row.name}`, topic: "Health", urgency, title, detail, href });
    if (!row.nextDue) {
      push("overdue", `No record of ${row.name}`, `It should be given every ${plural(row.everyDays)}. If it was given, record it with its date.`);
      continue;
    }
    const left = daysFrom(input.today, row.nextDue);
    if (left < 0) push("overdue", `${row.name} is overdue`, `Was due ${row.nextDue}. Last given ${row.lastGiven}.`);
    else if (left <= 30) push(left === 0 ? "today" : "soon", `${row.name} is due`, `Due ${row.nextDue}, in ${plural(left)}.`);
  }
  return out;
}

function machine({ today, settings, lastOilChange }: ReminderInput): Reminder[] {
  const every = settings.oilEveryDays;
  if (!every) return [];
  const base = { key: "oil", topic: "Machine" as const, href: "/entry#oil" };
  if (!lastOilChange) return [{ ...base, urgency: "today", title: "Milking machine oil", detail: "Record the date of the last oil change." }];
  const due = addDaysKey(lastOilChange, every);
  const left = daysFrom(today, due);
  if (left > 7) return [];
  return [
    {
      ...base,
      urgency: left < 0 ? "overdue" : left === 0 ? "today" : "soon",
      title: left < 0 ? "Milking machine oil change is overdue" : "Milking machine oil change",
      detail: `Due ${due}. Last changed ${lastOilChange}.`,
    },
  ];
}

function records({ today, milkedYesterday, pendingApprovals }: ReminderInput): Reminder[] {
  const out: Reminder[] = [];
  if (!milkedYesterday) {
    const y = addDaysKey(today, -1);
    out.push({ key: "milk-missing", topic: "Records", urgency: "overdue", title: "Yesterday's milk is not recorded", detail: `Fill the Day Sheet for ${y}.`, href: `/entry/daily?date=${y}` });
  }
  if (pendingApprovals > 0) {
    out.push({ key: "approvals", topic: "Records", urgency: "today", title: `${plural(pendingApprovals, "delete request")} waiting for you`, detail: "Approve or refuse them.", href: "/admin/approvals" });
  }
  return out;
}

const ORDER: Record<Urgency, number> = { overdue: 0, today: 1, soon: 2 };

/** Every reminder, most urgent first. */
export function buildReminders(input: ReminderInput): Reminder[] {
  const feed: Reminder[] = input.feed.map((f, i) => ({ key: `feed:${i}`, topic: "Stock", urgency: f.urgent ? "today" : "soon", title: f.title, detail: f.detail, href: "/admin/reports/feed" }));
  return [...records(input), ...breeding(input), ...health(input), ...feed, ...machine(input)].sort((a, b) => ORDER[a.urgency] - ORDER[b.urgency]);
}
