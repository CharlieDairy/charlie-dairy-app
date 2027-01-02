import StatCard from "@/components/StatCard";
import { formatRs } from "@/lib/format";
import { getExpenseBreakdown } from "@/lib/reports/expenses";
import { prisma } from "@/lib/prisma";
import { getLiveUser } from "@/lib/access";
import { seesPartners } from "@/lib/modules";
import { CLASS_LABEL } from "@/lib/accounting/cashClass";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { parsePnlSelection, selectionLabel, selectionRange } from "@/lib/reports/pnlPeriod";
import YearMonthBar from "@/components/YearMonthBar";

export default async function ExpenseBreakdownPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string; range?: string }>;
}) {
  const today = farmDateKey();
  const sel = parsePnlSelection(await searchParams, today);
  const { from, to } = selectionRange(sel, today);

  const [{ total, categories, notExpense }, dates] = await Promise.all([
    getExpenseBreakdown("custom", from, to),
    prisma.cashTransaction.findMany({ select: { date: true }, distinct: ["date"] }),
  ]);
  const haveData = new Set(dates.map((d) => d.date.toISOString().slice(0, 7)));
  const years = [...new Set([...dates.map((d) => d.date.getUTCFullYear()), Number(today.slice(0, 4))])].sort();
  const partners = seesPartners((await getLiveUser())?.role);
  const shownApart = partners ? notExpense : notExpense.filter((n) => n.label !== CLASS_LABEL.PARTNER_OUT && n.label !== CLASS_LABEL.LOAN_OUT);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Expense Breakdown</h1>
      <p className="text-base font-semibold text-neutral-600">
        What it cost to run the farm, {selectionLabel(sel, today)}, by category (cash basis: counted when paid). Money that is not a running cost, such as capital spending, is listed separately below.
      </p>
      <YearMonthBar selection={sel} years={years} haveData={haveData} today={today} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Operating cost" value={formatRs(total)} />
        {shownApart.map((n) => <StatCard key={n.label} label={`${n.label} (not a running cost)`} value={formatRs(n.amount)} />)}
      </div>

      <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-neutral-100">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-neutral-600">Category</th>
              <th className="text-right px-3 py-2 font-medium text-neutral-600">Amount</th>
              <th className="text-right px-3 py-2 font-medium text-neutral-600">% of Total</th>
              <th className="text-left px-3 py-2 font-medium text-neutral-600 w-1/3">&nbsp;</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.category} className="border-t border-neutral-100">
                <td className="px-3 py-2">{c.category}</td>
                <td className="px-3 py-2 text-right font-medium">{formatRs(c.amount)}</td>
                <td className="px-3 py-2 text-right text-neutral-500">{c.pctOfTotal.toFixed(1)}%</td>
                <td className="px-3 py-2">
                  <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-600 rounded-full" style={{ width: `${Math.max(0, Math.min(100, c.pctOfTotal))}%` }} />
                  </div>
                </td>
              </tr>
            ))}
            {categories.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-neutral-400">No expenses recorded in this period.</td>
              </tr>
            )}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
