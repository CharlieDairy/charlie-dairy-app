import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDate, formatMonth } from "@/lib/format";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { SALARY_DUES_FROM, monthsBetween, salaryMonth, salaryPaidByMonth } from "@/lib/salaries";

const CELL = "px-3 py-2 text-center";
const amount = (n: number) => (n ? Math.round(n).toLocaleString("en-PK") : "—");

function Table({ title, head, children }: { title: string; head: string[]; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold text-neutral-900">{title}</h2>
      <div className="max-h-[32rem] overflow-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-neutral-100">
            <tr>{head.map((h) => <th key={h} className={CELL}>{h}</th>)}</tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

/** What each person has been paid, month by month, and every payment with the day it was made. */
export default async function SalaryLedger({ employeeId }: { employeeId?: string }) {
  const people = await prisma.employee.findMany({
    where: employeeId ? { id: employeeId } : undefined,
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, active: true, monthlySalary: true,
      salaryPayments: {
        orderBy: { date: "asc" },
        select: { id: true, date: true, amount: true, forMonth: true, mode: true, cashTransaction: { select: { entryNo: true, remark: true } } },
      },
    },
  });
  const staff = people.filter((p) => p.active || p.salaryPayments.length > 0);
  const thisMonth = farmDateKey().slice(0, 7);
  const payments = staff.flatMap((s) => s.salaryPayments.map((p) => ({ ...p, employeeId: s.id, name: s.name })));
  if (payments.length === 0) return null;

  // Month by month: what is recorded for the month, except where dues are counted (there an over-payment is moved to
  // the earlier month it settled).
  const table = new Map(staff.map((s) => {
    const paid = new Map<string, number>();
    for (const p of s.salaryPayments) paid.set(salaryMonth(p), (paid.get(salaryMonth(p)) ?? 0) + p.amount);
    const salary = s.active ? s.monthlySalary ?? 0 : 0;
    const due = new Map<string, number>();
    if (salary > 0) {
      for (const [month, got] of salaryPaidByMonth(salary, s.salaryPayments, thisMonth)) {
        paid.set(month, got);
        // this month's salary is not owed until the month ends
        if (month < thisMonth && got < salary) due.set(month, salary - got);
      }
    }
    return [s.id, { paid, due }] as const;
  }));

  const first = payments.reduce((m, p) => (salaryMonth(p) < m ? salaryMonth(p) : m), thisMonth);
  const months = monthsBetween(first, thisMonth).reverse();
  const years = [...new Set(payments.map((p) => p.date.toISOString().slice(0, 4)))].sort();
  const paidIn = (id: string, year: string) => payments.filter((p) => p.employeeId === id && p.date.toISOString().startsWith(year)).reduce((n, p) => n + p.amount, 0);
  const owed = (id: string) => [...table.get(id)!.due.values()].reduce((n, v) => n + v, 0);
  const total = (id: string) => payments.filter((p) => p.employeeId === id).reduce((n, p) => n + p.amount, 0);
  const grand = payments.reduce((n, p) => n + p.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      {!employeeId && (
      <Table title="Salary summary" head={["Employee", "Monthly salary (Rs)", ...years.map((y) => `Paid in ${y} (Rs)`), "Total paid (Rs)", "Unpaid (Rs)"]}>
        {staff.map((s) => (
          <tr key={s.id} className="border-t border-neutral-100">
            <td className={CELL}>{s.name}</td>
            <td className={CELL}>{amount(s.monthlySalary ?? 0)}</td>
            {years.map((y) => <td key={y} className={CELL}>{amount(paidIn(s.id, y))}</td>)}
            <td className={`${CELL} font-semibold`}>{amount(total(s.id))}</td>
            <td className={`${CELL} font-semibold ${owed(s.id) ? "text-red-700" : ""}`}>{amount(owed(s.id))}</td>
          </tr>
        ))}
        <tr className="border-t-2 border-neutral-300 font-semibold">
          <td className={CELL}>Total</td>
          <td className={CELL}>{amount(staff.filter((s) => s.active).reduce((n, s) => n + (s.monthlySalary ?? 0), 0))}</td>
          {years.map((y) => <td key={y} className={CELL}>{amount(staff.reduce((n, s) => n + paidIn(s.id, y), 0))}</td>)}
          <td className={CELL}>{amount(grand)}</td>
          <td className={CELL}>{amount(staff.reduce((n, s) => n + owed(s.id), 0))}</td>
        </tr>
      </Table>
      )}

      <Table title="Salary month by month (the month the salary is for)" head={["Month", ...staff.map((s) => s.name), "Total paid (Rs)"]}>
        {months.map((month) => (
          <tr key={month} className="border-t border-neutral-100">
            <td className={`${CELL} whitespace-nowrap`}>{formatMonth(month)}</td>
            {staff.map((s) => {
              const { paid, due } = table.get(s.id)!;
              return (
                <td key={s.id} className={CELL}>
                  {amount(paid.get(month) ?? 0)}
                  {due.has(month) && <div className="text-xs text-red-700">{amount(due.get(month)!)} unpaid</div>}
                </td>
              );
            })}
            <td className={`${CELL} font-semibold`}>{amount(staff.reduce((n, s) => n + (table.get(s.id)!.paid.get(month) ?? 0), 0))}</td>
          </tr>
        ))}
      </Table>
      <p className="-mt-4 text-xs text-neutral-500">Unpaid amounts are counted from {formatMonth(SALARY_DUES_FROM)}, at today&apos;s monthly salary.</p>

      {!employeeId && (
      <Table title={`Salary ledger: when salaries were paid (${payments.length} payments)`} head={["Date paid", "Employee", "For month", "Amount (Rs)", "Paid from", "Cash Book", "Details"]}>
        {[...payments].sort((a, b) => b.date.getTime() - a.date.getTime() || a.name.localeCompare(b.name)).map((p) => (
          <tr key={p.id} className="border-t border-neutral-100">
            <td className={`${CELL} whitespace-nowrap`}>{formatDate(p.date)}</td>
            <td className={CELL}>{p.name}</td>
            <td className={`${CELL} whitespace-nowrap`}>{formatMonth(salaryMonth(p))}</td>
            <td className={CELL}>{amount(p.amount)}</td>
            <td className={CELL}>{p.mode === "BANK" ? "Bank" : "Cash"}</td>
            <td className={CELL}>
              {p.cashTransaction ? <Link href="/admin/reports/cash-register?mode=ALL" className="link-btn">#{p.cashTransaction.entryNo}</Link> : "—"}
            </td>
            <td className={CELL}>{p.cashTransaction?.remark ?? "—"}</td>
          </tr>
        ))}
      </Table>
      )}
    </div>
  );
}
