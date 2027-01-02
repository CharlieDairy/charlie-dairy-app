// What the farm is committed to paying, month by month: salaries, the land rent, partner loans with a repayment date
// and bills bought on credit. Each line is paid in the Cash Book, and what has been paid comes back from there.
import { AGRI_RENT, type RentRow } from "./agriLand";
import { billRemaining } from "./money";
import { SALARY_DUES_FROM, monthsBetween, salaryPaidByMonth, type SalaryPaid } from "./salaries";

export type CommitmentKind = "Salary" | "Land rent" | "Loan repayment" | "Bill";
export type Commitment = { month: string; kind: CommitmentKind; who: string; committed: number; paid: number; left: number; pay: string | null; /** YYYY-MM-DD, where a day was agreed */ due?: string };

/** Owner, 2 Jan 2027: the partners' loans then outstanding are repayable by the end of January. */
export const LOAN_DUE = { date: "2027-01-31", takenBy: "2027-01-02" } as const;

export type LoanEntry = { lender: string; date: Date; lent: number; repaid: number };

/**
 * Each lender's loans, split into those with the agreed repayment date and any taken since (no date yet). What has
 * been repaid goes to the dated ones first.
 */
export function splitLoans(rows: LoanEntry[]) {
  const by = new Map<string, { dated: number; later: number; repaid: number }>();
  for (const r of rows) {
    const l = by.get(r.lender) ?? { dated: 0, later: 0, repaid: 0 };
    l[r.date.toISOString().slice(0, 10) <= LOAN_DUE.takenBy ? "dated" : "later"] += r.lent;
    l.repaid += r.repaid;
    by.set(r.lender, l);
  }
  const all = [...by].sort(([a], [b]) => a.localeCompare(b));
  return {
    due: all.filter(([, l]) => l.dated > 0).map(([lender, l]) => ({ lender, lent: l.dated, paid: Math.min(l.repaid, l.dated) })),
    undated: all
      .map(([lender, l]) => ({ lender, lent: l.later, paid: Math.max(0, l.repaid - l.dated) }))
      .map((l) => ({ ...l, owed: l.lent - l.paid }))
      .filter((l) => l.owed > 0),
  };
}

const CASH_BOOK = "/admin/reports/cash-register";
const ORDER: CommitmentKind[] = ["Salary", "Land rent", "Loan repayment", "Bill"];

export function commitments({ staff, rent, bills, loans = [], today }: {
  staff: { id: string; name: string; monthlySalary: number | null; payments: SalaryPaid[] }[];
  rent: RentRow[];
  bills: { id: string; date: Date; supplier: string; amount: number; payments: { amountOut: number }[] }[];
  loans?: LoanEntry[];
  /** YYYY-MM-DD */
  today: string;
}): Commitment[] {
  const thisMonth = today.slice(0, 7);
  const until = AGRI_RENT.last > thisMonth ? AGRI_RENT.last : thisMonth;
  const lines: Commitment[] = [];

  for (const s of staff) {
    const salary = s.monthlySalary ?? 0;
    if (salary <= 0) continue;
    const paid = salaryPaidByMonth(salary, s.payments, until);
    for (const month of monthsBetween(SALARY_DUES_FROM, until)) {
      const done = paid.get(month) ?? 0;
      const left = Math.max(0, salary - done);
      const pay = left && month <= thisMonth ? `${CASH_BOOK}?add=out&for=salary&employee=${s.id}&month=${month}&amount=${Math.round(left)}` : null;
      lines.push({ month, kind: "Salary", who: s.name, committed: salary, paid: done, left, pay });
    }
  }
  for (const r of rent) {
    lines.push({ month: r.month, kind: "Land rent", who: AGRI_RENT.supplier, committed: r.rent, paid: r.paid, left: r.left, pay: r.billId && r.left ? `${CASH_BOOK}?bill=${r.billId}` : null });
  }
  for (const l of splitLoans(loans).due) {
    const month = LOAN_DUE.date.slice(0, 7);
    const left = Math.max(0, l.lent - l.paid);
    const pay = left ? `${CASH_BOOK}?add=out&for=loanOut&party=${encodeURIComponent(l.lender)}&amount=${Math.round(left)}` : null;
    lines.push({ month, kind: "Loan repayment", who: l.lender, committed: l.lent, paid: l.paid, left, pay, due: LOAN_DUE.date });
  }
  for (const b of bills) {
    const left = billRemaining(b.amount, b.payments);
    lines.push({ month: b.date.toISOString().slice(0, 7), kind: "Bill", who: b.supplier, committed: b.amount, paid: b.amount - left, left, pay: left ? `${CASH_BOOK}?bill=${b.id}` : null });
  }
  return lines.sort((a, b) => a.month.localeCompare(b.month) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.who.localeCompare(b.who));
}

export type MonthTotal = { month: string; salary: number; rent: number; loans: number; bills: number; committed: number; paid: number; left: number };

const KEY = { Salary: "salary", "Land rent": "rent", "Loan repayment": "loans", Bill: "bills" } as const;

export type Totals = { committed: number; paid: number; left: number };

const totals = (lines: Commitment[]): Totals =>
  lines.reduce((t, l) => ({ committed: t.committed + l.committed, paid: t.paid + l.paid, left: t.left + l.left }), { committed: 0, paid: 0, left: 0 });

/**
 * One month's position (or every month's, with "all"): to pay, paid and balance for each kind, their total, and what
 * is still unpaid from the months before it.
 */
export function monthSummary(lines: Commitment[], month: string) {
  const chosen = month === "all" ? lines : lines.filter((l) => l.month === month);
  return {
    salary: totals(chosen.filter((l) => l.kind === "Salary")),
    rent: totals(chosen.filter((l) => l.kind === "Land rent")),
    loans: totals(chosen.filter((l) => l.kind === "Loan repayment")),
    bills: totals(chosen.filter((l) => l.kind === "Bill")),
    total: totals(chosen),
    earlier: month === "all" ? 0 : totals(lines.filter((l) => l.month < month)).left,
  };
}

/** One row a month, starting at the oldest month that still has something to pay, or this month. */
export function byMonth(lines: Commitment[], thisMonth: string): MonthTotal[] {
  const first = lines.reduce((m, l) => (l.left > 0 && l.month < m ? l.month : m), thisMonth);
  const months = new Map<string, MonthTotal>();
  for (const l of lines) {
    if (l.month < first) continue;
    const row = months.get(l.month) ?? { month: l.month, salary: 0, rent: 0, loans: 0, bills: 0, committed: 0, paid: 0, left: 0 };
    row[KEY[l.kind]] += l.committed;
    row.committed += l.committed;
    row.paid += l.paid;
    row.left += l.left;
    months.set(l.month, row);
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}
