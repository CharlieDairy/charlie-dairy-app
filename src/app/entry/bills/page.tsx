import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLiveUser, seesEverything } from "@/lib/access";
import { seesPartners } from "@/lib/modules";
import { formatRs, formatDate, formatMonth } from "@/lib/format";
import { billRemaining } from "@/lib/money";
import { AGRI_RENT, rentSchedule, rentBillId, rentMonths } from "@/lib/agriLand";
import { raiseDueRent } from "@/lib/agriLandData";
import { LOAN_DUE, byMonth, commitments, monthSummary, splitLoans, type Commitment, type Totals } from "@/lib/commitments";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import { getPartnerLoans } from "@/lib/reports/partnerCapital";
import BillActions from "./BillActions";
import MonthPicker from "./MonthPicker";

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const CELL = "px-3 py-2 text-center";
const amount = (n: number) => (n ? Math.round(n).toLocaleString("en-PK") : "—");
const sum = (rows: { left: number }[]) => rows.reduce((n, r) => n + r.left, 0);

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-neutral-100">
          <tr>{head.map((h) => <th key={h} className={CELL}>{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Lines({ lines, showMonth }: { lines: Commitment[]; showMonth?: boolean }) {
  return (
    <Table head={[...(showMonth ? ["Month"] : []), "What", "Who", "Amount (Rs)", "Paid (Rs)", "Balance (Rs)", "Pay"]}>
      {lines.map((l, i) => (
        <tr key={i} className="border-t border-neutral-100">
          {showMonth && <td className={`${CELL} whitespace-nowrap`}>{formatMonth(l.month)}</td>}
          <td className={CELL}>
            {l.kind}
            {l.due && <div className="text-xs text-neutral-500">due {formatDate(l.due)}</div>}
          </td>
          <td className={CELL}>{l.who}</td>
          <td className={CELL}>{amount(l.committed)}</td>
          <td className={CELL}>{amount(l.paid)}</td>
          <td className={`${CELL} font-semibold`}>{amount(l.left)}</td>
          <td className={CELL}>
            {l.left === 0 ? <span className="text-green-700">Paid</span> : l.pay ? <Link href={l.pay} className="link-btn link-btn-primary">Pay</Link> : "—"}
          </td>
        </tr>
      ))}
    </Table>
  );
}

function SummaryRow({ label, totals, strong }: { label: string; totals: Totals; strong?: boolean }) {
  return (
    <tr className={strong ? "border-t-2 border-neutral-300 bg-green-50 font-semibold" : "border-t border-neutral-100"}>
      <td className={CELL}>{label}</td>
      <td className={CELL}>{amount(totals.committed)}</td>
      <td className={CELL}>{amount(totals.paid)}</td>
      <td className={`${CELL} font-semibold`}>{amount(totals.left)}</td>
    </tr>
  );
}

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const asked = (await searchParams).month;
  const user = await getLiveUser();
  if (!user) return null; // the layout already shows the blocked-account message
  await raiseDueRent();

  const today = farmDateKey();
  const thisMonth = today.slice(0, 7);
  const salaries = seesEverything(user);
  const partners = seesPartners(user.role);
  const [all, staff, loanRows] = await Promise.all([
    prisma.pendingBill.findMany({ include: { payments: { select: { amountOut: true } } }, orderBy: { date: "asc" } }),
    salaries
      ? prisma.employee.findMany({ where: { active: true }, select: { id: true, name: true, monthlySalary: true, salaryPayments: { select: { amount: true, forMonth: true, date: true }, orderBy: { date: "asc" } } } })
      : [],
    partners ? getPartnerLoans({ otherBooks: user.role === "ADMIN" }) : [],
  ]);

  // the land rent has its own months; every other bill is listed as it is
  const rentIds = new Set(rentMonths().map(rentBillId));
  const otherBills = all.filter((b) => !rentIds.has(b.id));
  const lines = commitments({
    staff: staff.map((s) => ({ ...s, payments: s.salaryPayments })),
    rent: rentSchedule(all.filter((b) => rentIds.has(b.id)), today),
    bills: otherBills,
    loans: loanRows,
    today,
  });
  const options = [
    ...[...new Set([...lines.map((l) => l.month), thisMonth])].sort().map((m) => ({ value: m, label: formatMonth(m) })),
    { value: "all", label: "All months" },
  ];
  const selected = options.some((o) => o.value === asked) ? asked! : thisMonth;
  const oneMonth = selected !== "all";
  const title = oneMonth ? formatMonth(selected) : "All months";
  const summary = monthSummary(lines, selected);
  const chosen = lines.filter((l) => l.month === selected);
  const earlier = oneMonth ? lines.filter((l) => l.month < selected && l.left > 0) : [];
  const months = byMonth(lines, thisMonth);

  // loans taken since the repayment date was agreed have no month yet: the same whichever month is chosen
  const loans = splitLoans(loanRows).undated;
  const loanTotals: Totals = { committed: loans.reduce((n, l) => n + l.lent, 0), paid: loans.reduce((n, l) => n + l.paid, 0), left: loans.reduce((n, l) => n + l.owed, 0) };
  const loanTotal = loanTotals.left;
  const everything: Totals = {
    committed: summary.total.committed + summary.earlier + loanTotals.committed,
    paid: summary.total.paid + loanTotals.paid,
    left: summary.total.left + summary.earlier + loanTotals.left,
  };

  const withLeft = all.map((b) => ({ ...b, left: billRemaining(b.amount, b.payments) }));
  const unpaid = withLeft.filter((b) => b.left > 0 && !rentIds.has(b.id));
  const paid = withLeft.filter((b) => b.left === 0).reverse().slice(0, 20);

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Bills to Pay</h1>
          <p className="text-sm text-neutral-500">What is committed, month by month. Pay opens the Cash Book with the entry filled in.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/reports/cash-register" className="link-btn">Cash Book</Link>
          <Link href="/admin/reports/cash-register?add=out" className="link-btn link-btn-primary">+ Cash Out</Link>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-center font-semibold text-neutral-900">Summary: {title}</h2>
        <MonthPicker options={options} selected={selected} />
        <Table head={["Commitment", "To pay (Rs)", "Paid (Rs)", "Balance (Rs)"]}>
          {salaries && <SummaryRow label="Salaries" totals={summary.salary} />}
          <SummaryRow label="Land rent" totals={summary.rent} />
          {partners && <SummaryRow label={`Partner loans (due ${formatDate(LOAN_DUE.date)})`} totals={summary.loans} />}
          <SummaryRow label="Other bills" totals={summary.bills} />
          <SummaryRow label={oneMonth ? `${title} total` : "All months total"} totals={summary.total} strong />
          {summary.earlier > 0 && <SummaryRow label="Unpaid from earlier months" totals={{ committed: summary.earlier, paid: 0, left: summary.earlier }} />}
          {loanTotal > 0 && <SummaryRow label="Partner loans (no repayment date)" totals={loanTotals} />}
          {(summary.earlier > 0 || loanTotal > 0) && <SummaryRow label="Total outstanding" totals={everything} strong />}
        </Table>
        <p className="text-center text-xs text-neutral-500">
          Paid is what has been paid towards these amounts in the Cash Book, on whatever date.
          {salaries && " A month's salary falls due at the end of that month."}
        </p>
      </div>

      {oneMonth && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-neutral-900">Details: {title}</h2>
          {chosen.length ? <Lines lines={chosen} /> : <p className="text-sm text-neutral-600">Nothing is committed for this month.</p>}
        </div>
      )}

      {earlier.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-neutral-900">Unpaid from before {title}</h2>
          <Lines lines={earlier} showMonth />
        </div>
      )}

      {loans.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold text-neutral-900">Loans from partners (no repayment date set)</h2>
          <Table head={["Partner", "Still owed (Rs)", "Repay"]}>
            {loans.map((l) => (
              <tr key={l.lender} className="border-t border-neutral-100">
                <td className={CELL}>{l.lender}</td>
                <td className={`${CELL} font-semibold`}>{amount(l.owed)}</td>
                <td className={CELL}>
                  <Link href={`/admin/reports/cash-register?add=out&for=loanOut&party=${encodeURIComponent(l.lender)}&amount=${Math.round(l.owed)}`} className="link-btn">Repay</Link>
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-neutral-900">Commitments month by month</h2>
        <Table head={["Month", ...(salaries ? ["Salaries (Rs)"] : []), "Land rent (Rs)", ...(partners ? ["Partner loans (Rs)"] : []), "Other bills (Rs)", "To pay (Rs)", "Paid from Cash Book (Rs)", "Balance (Rs)"]}>
          {months.map((m) => (
            <tr key={m.month} className={`border-t border-neutral-100 ${m.month === selected ? "bg-green-50" : ""}`}>
              <td className={`${CELL} whitespace-nowrap`}><Link href={`/entry/bills?month=${m.month}`} className="text-primary underline">{formatMonth(m.month)}</Link></td>
              {salaries && <td className={CELL}>{amount(m.salary)}</td>}
              <td className={CELL}>{amount(m.rent)}</td>
              {partners && <td className={CELL}>{amount(m.loans)}</td>}
              <td className={CELL}>{amount(m.bills)}</td>
              <td className={CELL}>{amount(m.committed)}</td>
              <td className={CELL}>{amount(m.paid)}</td>
              <td className={`${CELL} font-semibold`}>{amount(m.left)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-neutral-300 font-semibold">
            <td className={CELL}>Total</td>
            {salaries && <td className={CELL}>{amount(months.reduce((n, m) => n + m.salary, 0))}</td>}
            <td className={CELL}>{amount(months.reduce((n, m) => n + m.rent, 0))}</td>
            {partners && <td className={CELL}>{amount(months.reduce((n, m) => n + m.loans, 0))}</td>}
            <td className={CELL}>{amount(months.reduce((n, m) => n + m.bills, 0))}</td>
            <td className={CELL}>{amount(months.reduce((n, m) => n + m.committed, 0))}</td>
            <td className={CELL}>{amount(months.reduce((n, m) => n + m.paid, 0))}</td>
            <td className={CELL}>{amount(sum(months))}</td>
          </tr>
          {loanTotal > 0 && (
            <tr className="border-t border-neutral-100 font-semibold">
              <td className={CELL} colSpan={5 + (salaries ? 1 : 0) + (partners ? 1 : 0)}>Balance including loans with no date</td>
              <td className={CELL}>{amount(sum(months) + loanTotal)}</td>
            </tr>
          )}
        </Table>
        <p className="text-xs text-neutral-500">
          {salaries && "Salaries at today's monthly rates, counted from October 2026. "}
          Land rent: {formatRs(AGRI_RENT.amount)} a month to {formatMonth(AGRI_RENT.last)}.
        </p>
      </div>

      {unpaid.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="font-semibold text-neutral-900">Bills bought on credit</h2>
          {unpaid.map((b) => (
            <div key={b.id} className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-neutral-900">{b.supplier}</p>
                  <p className="text-sm text-neutral-600">{formatDate(b.date)}{b.description ? ` · ${b.description}` : ""}</p>
                  {b.left < b.amount && <p className="text-xs text-neutral-500">{formatRs(b.amount - b.left)} of {formatRs(b.amount)} paid</p>}
                </div>
                <p className="text-lg font-semibold text-neutral-900">{formatRs(b.left)}</p>
              </div>
              <Link href={`/admin/reports/cash-register?bill=${b.id}`} className="link-btn link-btn-primary w-fit">Pay</Link>
              <BillActions bill={{ id: b.id, supplier: b.supplier, date: dayKey(b.date), amount: b.amount, description: b.description }} />
            </div>
          ))}
        </div>
      )}

      {paid.length > 0 && (
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <h2 className="mb-2 font-semibold text-neutral-900">Bills paid</h2>
          <ul className="flex flex-col divide-y divide-neutral-100 text-sm">
            {paid.map((b) => (
              <li key={b.id} className="flex justify-between gap-2 py-1.5">
                <span className="text-neutral-600">{formatDate(b.date)} · {b.supplier}{b.description ? ` · ${b.description}` : ""}</span>
                <span className="text-neutral-900">{formatRs(b.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
