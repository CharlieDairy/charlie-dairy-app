import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLiveUser } from "@/lib/access";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { billRemaining } from "@/lib/money";
import { seesPartners } from "@/lib/modules";
import MoneyForm from "./MoneyForm";

const DAY_MS = 86_400_000;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ bill?: string }> }) {
  const user = await getLiveUser();
  if (!user) return null; // the layout already shows the blocked-account message
  const { bill } = await searchParams;
  const since = new Date(new Date(`${farmDateKey()}T00:00:00Z`).getTime() - 45 * DAY_MS);

  const [customers, employees, feeds, bills, deliveries, medicines, vendors, cows] = await Promise.all([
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
  ]);

  const unpaid = bills
    .map((b) => ({ id: b.id, supplier: b.supplier, date: dayKey(b.date), description: b.description, left: billRemaining(b.amount, b.payments) }))
    .filter((b) => b.left > 0);
  const owed = unpaid.reduce((n, b) => n + b.left, 0);
  const suppliers = [...new Set([...vendors.map((v) => v.name), ...bills.map((b) => b.supplier)])].sort();

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Money Entry</h1>
        <p className="text-sm text-neutral-500">Type each payment once. The customer balance, feed stock, salary record or bill is updated with it.</p>
      </div>
      {unpaid.length > 0 && (
        <Link href="/entry/bills" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          {unpaid.length} bill{unpaid.length === 1 ? "" : "s"} not yet paid · Rs {Math.round(owed).toLocaleString("en-PK")}
        </Link>
      )}
      <MoneyForm
        customers={customers.map((c) => c.name)}
        employees={employees}
        feeds={feeds}
        bills={unpaid}
        deliveries={deliveries.map((d) => ({ id: d.id, date: dayKey(d.date), feedType: d.feedType, quantity: d.quantity, rate: d.rate }))}
        medicines={medicines}
        suppliers={suppliers}
        tags={cows.map((c) => c.tag).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))}
        startBill={unpaid.some((b) => b.id === bill) ? bill : undefined}
        partners={seesPartners(user.role)}
      />
    </div>
  );
}
