import { prisma } from "@/lib/prisma";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { formatDate } from "@/lib/format";
import { AGRI_RENT, landCosts, rentBillId, rentMonths, rentMonthsDue, rentSchedule } from "@/lib/agriLand";

export const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/**
 * Puts the rent that has fallen due into Bills to Pay. No money moves here: it is paid from Bills to Pay into the
 * Cash Book like any other bill. Called wherever unpaid bills are shown.
 */
export async function raiseDueRent(): Promise<void> {
  const due = rentMonthsDue(farmDateKey());
  if (due.length === 0) return;
  // looked up first, so that nothing is written (or logged) on the days when there is nothing new
  const have = new Set((await prisma.pendingBill.findMany({ where: { id: { in: due.map(rentBillId) } }, select: { id: true } })).map((b) => b.id));
  const missing = due.filter((m) => !have.has(rentBillId(m)));
  if (missing.length === 0) return;
  await prisma.pendingBill.createMany({
    data: missing.map((m) => ({
      id: rentBillId(m),
      date: new Date(`${m}-01T00:00:00.000Z`),
      supplier: AGRI_RENT.supplier,
      category: AGRI_RENT.category,
      description: `Agri land rent ${monthName(m)} (due ${formatDate(`${m}-01`)})`,
      amount: AGRI_RENT.amount,
      enteredBy: "Rent agreement",
    })),
    skipDuplicates: true,
  });
}

export async function getAgriLand() {
  await raiseDueRent();
  const [book, cash, bills] = await Promise.all([
    prisma.cashBook.findFirst({ where: { name: { contains: "AGRI", mode: "insensitive" } }, include: { entries: { orderBy: [{ date: "asc" }, { seq: "asc" }] } } }),
    prisma.cashTransaction.findMany({
      where: { category: { startsWith: "agri", mode: "insensitive" }, amountOut: { gt: 0 } },
      select: { date: true, remark: true, category: true, mode: true, amountOut: true },
    }),
    prisma.pendingBill.findMany({ where: { id: { in: rentMonths().map(rentBillId) } }, include: { payments: { select: { amountOut: true } } } }),
  ]);
  return {
    bookId: book?.id ?? null,
    costs: landCosts(book?.entries ?? [], cash),
    schedule: rentSchedule(bills, farmDateKey()),
  };
}
