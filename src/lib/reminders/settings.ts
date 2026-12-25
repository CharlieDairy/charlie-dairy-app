import { prisma } from "@/lib/prisma";
import { DEFAULT_SETTINGS, type ReminderSettings } from "./build";

// Reminder settings, oil changes and ticked-off reminders are kept as rows of the lists table (MasterDataItem) under
// their own categories, so they are backed up and audited like everything else. The Master Data page does not show them.

export const SETTING = "REMINDER_SETTING";
export const OIL = "OIL_CHANGE";
export const DONE = "REMINDER_DONE";

export async function getReminderSettings(): Promise<ReminderSettings> {
  const rows = await prisma.masterDataItem.findMany({ where: { category: SETTING } });
  const saved = new Map(rows.map((r) => [r.code, Number(r.label)]));
  const out = { ...DEFAULT_SETTINGS };
  for (const name of Object.keys(out) as (keyof ReminderSettings)[]) {
    const n = saved.get(name);
    if (n !== undefined && Number.isInteger(n) && n > 0) out[name] = n;
  }
  return out;
}

export async function saveReminderSetting(name: keyof ReminderSettings, value: number | null): Promise<void> {
  const where = { category_code: { category: SETTING, code: name } };
  if (value === null) {
    await prisma.masterDataItem.deleteMany({ where: { category: SETTING, code: name } });
    return;
  }
  await prisma.masterDataItem.upsert({ where, create: { category: SETTING, code: name, label: String(value) }, update: { label: String(value) } });
}

/** Newest first. The code is the date of the change, the label who recorded it. */
export async function getOilChanges(take: number): Promise<{ id: string; date: string; by: string }[]> {
  const rows = await prisma.masterDataItem.findMany({ where: { category: OIL }, orderBy: { code: "desc" }, take });
  return rows.map((r) => ({ id: r.id, date: r.code, by: r.label }));
}

export async function getDoneKeys(): Promise<Set<string>> {
  // only recent ticks can still matter: every tickable reminder lasts a few days
  const since = new Date(Date.now() - 120 * 86_400_000);
  const rows = await prisma.masterDataItem.findMany({ where: { category: DONE, createdAt: { gte: since } }, select: { code: true } });
  return new Set(rows.map((r) => r.code));
}
