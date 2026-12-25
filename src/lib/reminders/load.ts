import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { getBreedingRows } from "@/lib/breeding/herdState";
import { feedRules } from "@/lib/watch/rules/feed";
import { addDaysKey, buildReminders, type ReminderInput } from "./build";
import { getReminderSettings, getOilChanges, getDoneKeys } from "./settings";

const key = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const at = (k: string) => new Date(`${k}T00:00:00.000Z`);

// Loads what the reminder rules need. Read-only. cache(): one load per request however many places show it.
export const loadReminderInput = cache(async (isAdmin: boolean): Promise<ReminderInput> => {
  const today = farmDateKey();
  const feedRule = feedRules.find((r) => r.id === "feed.days-left");
  const [settings, oil, done, rows, cows, ai, inseminationsThisMonth, defs, vaccinations, schedule, dewormed, dewormedAsVaccine, feed, milkedYesterday, pendingApprovals] =
    await Promise.all([
      getReminderSettings(),
      getOilChanges(1),
      getDoneKeys(),
      getBreedingRows(),
      prisma.cow.findMany({ where: { gender: "FEMALE", status: { notIn: ["SOLD", "DEAD"] } }, select: { id: true, expectedCalving: true, dryDate: true } }),
      prisma.insemination.findMany({ orderBy: [{ date: "desc" }, { createdAt: "desc" }], select: { id: true, cowId: true, date: true } }),
      prisma.insemination.count({ where: { date: { gte: at(`${today.slice(0, 7)}-01`), lt: at(addDaysKey(today, 1)) } } }),
      prisma.vaccineDef.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
      prisma.vaccinationRecord.findMany({ orderBy: { date: "desc" }, select: { vaccineDefId: true, vaccineName: true, date: true, nextDueDate: true } }),
      prisma.healthSchedule.findFirst({ where: { active: true, type: "DEWORMING" } }),
      prisma.treatmentRecord.findFirst({
        where: { OR: [{ medicineName: { contains: "deworm", mode: "insensitive" } }, { medicineName: { contains: "ivermectin", mode: "insensitive" } }] },
        orderBy: { date: "desc" },
        select: { date: true },
      }),
      prisma.vaccinationRecord.findFirst({
        where: { OR: [{ vaccineName: { contains: "deworm", mode: "insensitive" } }, { vaccineName: { contains: "ivermectin", mode: "insensitive" } }] },
        orderBy: { date: "desc" },
        select: { date: true },
      }),
      feedRule ? feedRule.run({ today: at(today), todayKey: today }) : Promise.resolve([]),
      prisma.milkingRecord.findFirst({ where: { date: at(addDaysKey(today, -1)) }, select: { id: true } }),
      isAdmin ? prisma.deletionRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
    ]);

  const dates = new Map(cows.map((c) => [c.id, c]));
  const lastAi = new Map<string, { id: string; date: string }>();
  for (const a of ai) if (!lastAi.has(a.cowId)) lastAi.set(a.cowId, { id: a.id, date: key(a.date)! });
  const lastDeworm = [dewormed?.date, dewormedAsVaccine?.date].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];

  return {
    today,
    settings,
    done,
    inseminationsThisMonth,
    lastOilChange: oil[0]?.date ?? null,
    animals: rows.map((r) => ({
      id: r.id,
      tag: r.tag,
      status: r.status,
      code: r.breeding?.code ?? null,
      days: r.breeding?.days ?? null,
      lastAi: lastAi.get(r.id) ?? null,
      expectedCalving: key(dates.get(r.id)?.expectedCalving),
      dryDate: key(dates.get(r.id)?.dryDate),
    })),
    vaccines: defs.map((def) => {
      const last = vaccinations.find((v) => v.vaccineDefId === def.id || v.vaccineName === def.name);
      return { name: def.name, everyDays: def.repeatIntervalDays, lastGiven: key(last?.date), nextDue: key(last?.nextDueDate) };
    }),
    deworming: schedule ? { everyDays: schedule.intervalDays, lastGiven: key(lastDeworm) } : null,
    feed: feed.map((f) => ({ title: f.title, detail: f.detail, urgent: f.severity === "HIGH" })),
    milkedYesterday: !!milkedYesterday,
    pendingApprovals,
  };
});

export async function loadReminders(isAdmin: boolean) {
  return buildReminders(await loadReminderInput(isAdmin));
}
