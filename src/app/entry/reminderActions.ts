"use server";

import { formatDate } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAccess, requireManage, requirePermission, runAction } from "@/lib/access";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { DEFAULT_SETTINGS, type ReminderSettings } from "@/lib/reminders/build";
import { DONE, OIL, saveReminderSetting } from "@/lib/reminders/settings";

export type FormState = { success: boolean; message: string } | undefined;

const refresh = () => revalidatePath("/", "layout"); // the strip is on every page

export async function recordOilChange(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    const user = await requirePermission("milk", "CREATE");
    const date = String(formData.get("date") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { success: false, message: "Choose the date the oil was changed." };
    if (date > farmDateKey() || date < "2020-01-01") return { success: false, message: "That date is in the future or too old. Check it." };
    await prisma.masterDataItem.upsert({
      where: { category_code: { category: OIL, code: date } },
      create: { category: OIL, code: date, label: user.name },
      update: { label: user.name },
    });
    refresh();
    return { success: true, message: `Oil change on ${formatDate(date)} saved.` };
  });
}

/** Ticks off a reminder that is done by hand (the progesterone step). */
export async function markReminderDone(formData: FormData): Promise<void> {
  const user = await requirePermission("breeding", "CREATE");
  const code = String(formData.get("key") ?? "");
  if (!/^prog:[a-z0-9]+$/i.test(code)) return;
  const label = `${farmDateKey()} ${user.name}`;
  await prisma.masterDataItem.upsert({ where: { category_code: { category: DONE, code } }, create: { category: DONE, code, label }, update: { label } });
  refresh();
}

const LIMITS: Record<keyof ReminderSettings, { max: number; label: string; optional?: boolean }> = {
  oilEveryDays: { max: 730, label: "Oil change days", optional: true },
  aiTargetPerMonth: { max: 200, label: "Monthly insemination target", optional: true },
  progesteroneFrom: { max: 39, label: "Progesterone from day" },
  progesteroneTo: { max: 39, label: "Progesterone to day" },
  heatWatchFrom: { max: 39, label: "Heat watch from day" },
  heatWatchTo: { max: 39, label: "Heat watch to day" },
};

export async function saveReminderSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    await requireManage();
    const values: Partial<Record<keyof ReminderSettings, number | null>> = {};
    for (const name of Object.keys(LIMITS) as (keyof ReminderSettings)[]) {
      const { max, label, optional } = LIMITS[name];
      const raw = String(formData.get(name) ?? "").trim();
      if (!raw) {
        values[name] = optional ? null : DEFAULT_SETTINGS[name];
        continue;
      }
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > max) return { success: false, message: `${label} must be a whole number from 1 to ${max}.` };
      values[name] = n;
    }
    if (values.progesteroneFrom! > values.progesteroneTo!) return { success: false, message: "Progesterone: the first day is after the last day." };
    if (values.heatWatchFrom! > values.heatWatchTo!) return { success: false, message: "Heat watch: the first day is after the last day." };
    for (const [name, value] of Object.entries(values)) await saveReminderSetting(name as keyof ReminderSettings, value);
    refresh();
    return { success: true, message: "Saved." };
  });
}

export async function removeOilChange(formData: FormData): Promise<void> {
  await requireAccess({ admin: true });
  await prisma.masterDataItem.deleteMany({ where: { id: String(formData.get("id") ?? ""), category: OIL } });
  refresh();
}
