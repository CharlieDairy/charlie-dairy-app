// What each person has been paid towards each month's salary.

/** The salary records are complete to September 2026 as the books stood; what is still owed is counted from October on. */
export const SALARY_DUES_FROM = "2026-10";

export type SalaryPaid = { amount: number; forMonth: string | null; date: Date };

/** The month a payment is for: the one written on it, else the month it was paid in. */
export const salaryMonth = (p: SalaryPaid): string => (/^\d{4}-\d{2}$/.test(p.forMonth ?? "") ? p.forMonth! : p.date.toISOString().slice(0, 7));

/** Every month from `from` to `to`, as YYYY-MM. Empty if `to` is earlier. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, month] = from.split("-").map(Number);
  for (let key = from; key <= to; key = `${year}-${String(month).padStart(2, "0")}`) {
    months.push(key);
    month = (month % 12) + 1;
    if (month === 1) year += 1;
  }
  return months;
}

/** Salary still unpaid for the months before `thisMonth` (this month's is not owed until it ends). */
export function salaryOwed(salary: number, payments: SalaryPaid[], thisMonth: string): number {
  if (salary <= 0) return 0;
  return [...salaryPaidByMonth(salary, payments, thisMonth)].reduce((n, [month, paid]) => (month < thisMonth ? n + Math.max(0, salary - paid) : n), 0);
}

/**
 * How much of each month's salary is paid, from SALARY_DUES_FROM to `until`. A payment goes to the month it is for;
 * what is more than that month's salary ("Nov 60k and 15k of Oct") goes to the earliest month still short.
 */
export function salaryPaidByMonth(salary: number, payments: SalaryPaid[], until: string): Map<string, number> {
  const months = monthsBetween(SALARY_DUES_FROM, until);
  const paid = new Map(months.map((m) => [m, 0]));
  const give = (month: string, amount: number) => {
    const have = paid.get(month);
    if (have === undefined) return amount;
    const take = Math.max(0, Math.min(amount, salary - have));
    paid.set(month, have + take);
    return amount - take;
  };
  let spare = 0;
  for (const p of payments) if (salaryMonth(p) >= SALARY_DUES_FROM) spare += give(salaryMonth(p), p.amount);
  for (const m of months) spare = give(m, spare);
  return paid;
}
