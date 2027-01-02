import { prisma } from "@/lib/prisma";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { billRemaining } from "@/lib/money";
import { raiseDueRent } from "@/lib/agriLandData";
import { seesPartners } from "@/lib/modules";
import { getPartnerNames } from "@/lib/reports/partnerCapital";

const DAY_MS = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** The lists the money form offers: customers, employees, feeds, unpaid bills and the rest. */
export async function loadMoneyOptions(role: string) {
  const since = new Date(new Date(`${farmDateKey()}T00:00:00Z`).getTime() - 45 * DAY_MS);
  await raiseDueRent();
  const [customers, employees, feeds, bills, deliveries, medicines, vendors, cows, categoryRows] = await Promise.all([
    prisma.customer.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.employee.findMany({ where: { active: true }, select: { id: true, name: true, monthlySalary: true }, orderBy: { name: "asc" } }),
    prisma.feedItem.findMany({ where: { active: true }, select: { name: true, unit: true }, orderBy: { name: "asc" } }),
    prisma.pendingBill.findMany({ include: { payments: { select: { amountOut: true } } }, orderBy: { date: "asc" } }),
    // purchases in stock that no payment or bill has been matched to (the Day Sheet records stock only)
    prisma.feedTransaction.findMany({
      where: { direction: "IN", cashTransactionId: null, billId: null, date: { gte: since } },
      select: { id: true, date: true, feedType: true, quantity: true, rate: true },
      orderBy: { date: "desc" },
      take: 30,
    }),
    prisma.medicineDef.findMany({ where: { active: true }, select: { id: true, name: true, unit: true }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.cow.findMany({ where: { status: { notIn: ["SOLD", "DEAD"] } }, select: { tag: true } }),
    prisma.cashTransaction.findMany({ select: { category: true }, distinct: ["category"], orderBy: { category: "asc" } }),
  ]);
  const unpaid = bills
    .map((b) => ({ id: b.id, supplier: b.supplier, date: dayKey(b.date), description: b.description, left: billRemaining(b.amount, b.payments) }))
    .filter((b) => b.left > 0);
  return {
    customers: customers.map((c) => c.name),
    employees,
    feeds,
    bills: unpaid,
    deliveries: deliveries.map((d) => ({ id: d.id, date: dayKey(d.date), feedType: d.feedType, quantity: d.quantity, rate: d.rate })),
    medicines,
    suppliers: [...new Set([...vendors.map((v) => v.name), ...bills.map((b) => b.supplier)])].sort(),
    tags: cows.map((c) => c.tag).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    categories: categoryRows.map((r) => r.category),
    partners: seesPartners(role),
    partnerNames: seesPartners(role) ? await getPartnerNames() : [],
  };
}

export type MoneyOptions = Awaited<ReturnType<typeof loadMoneyOptions>>;
