import Link from "next/link";
import { redirect } from "next/navigation";
import { getLiveUser } from "@/lib/access";
import { formatDate, formatRs } from "@/lib/format";
import { AGRI_RENT, costsByYear } from "@/lib/agriLand";
import { getAgriLand, monthName } from "@/lib/agriLandData";

const CELL = "px-3 py-2 text-center";
const amount = (n: number) => (n ? Math.round(n).toLocaleString("en-PK") : "—");

export default async function AgriLandPage() {
  const user = await getLiveUser();
  // includes the Agri Costing book, which is the Admin's alone
  if (user?.role !== "ADMIN") redirect("/admin");

  const { bookId, costs, schedule } = await getAgriLand();
  const years = costsByYear(costs);
  const total = years.reduce((n, y) => n + y.total, 0);
  const rentPaid = schedule.reduce((n, r) => n + r.paid, 0);
  const dueNow = schedule.filter((r) => r.status === "Due" || r.status === "Part paid").reduce((n, r) => n + r.left, 0);
  const toCome = schedule.filter((r) => r.status === "Not yet due").reduce((n, r) => n + r.left, 0);

  const ledger = costs
    .reduce<((typeof costs)[number] & { running: number })[]>((rows, c) => [...rows, { ...c, running: (rows.at(-1)?.running ?? 0) + c.amount }], [])
    .reverse();

  const cards = [
    ["Total land cost to date", total],
    ["Rent due now", dueNow],
    ["Rent paid (this agreement)", rentPaid],
    ["Rent still to fall due", toCome],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">Agri Land</h1>
        <p className="text-sm text-neutral-500">
          Every cost of the agriculture land. Pay rent from Bills to Pay. Enter other land costs in the Agri Costing book, or in
          the Cash Book under an Agri category; they appear here by themselves.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href="/entry/bills" className="link-btn link-btn-primary">Pay rent (Bills to Pay)</Link>
          {bookId && <Link href={`/admin/cash-books/${bookId}`} className="link-btn">Open Agri Costing book</Link>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-neutral-200 bg-white p-3 text-center">
            <div className="text-xs text-neutral-500">{label}</div>
            <div className="mt-1 text-lg font-semibold text-neutral-900">{formatRs(value)}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-neutral-900">Cost by year</h2>
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-100">
              <tr>
                <th className={CELL}>Year</th>
                <th className={CELL}>Land rent (Rs)</th>
                <th className={CELL}>Other land costs (Rs)</th>
                <th className={CELL}>Total (Rs)</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y) => (
                <tr key={y.year} className="border-t border-neutral-100">
                  <td className={CELL}>{y.year}</td>
                  <td className={CELL}>{amount(y.rent)}</td>
                  <td className={CELL}>{amount(y.other)}</td>
                  <td className={`${CELL} font-semibold`}>{amount(y.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-neutral-900">
          Rent agreement: {formatRs(AGRI_RENT.amount)} a month, {monthName(AGRI_RENT.first)} to {monthName(AGRI_RENT.last)}
        </h2>
        <p className="text-sm text-neutral-500">Each month goes into Bills to Pay on its 1st. It counts as a cost once it is paid.</p>
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-100">
              <tr>
                <th className={CELL}>Month</th>
                <th className={CELL}>Due date</th>
                <th className={CELL}>Rent (Rs)</th>
                <th className={CELL}>Paid (Rs)</th>
                <th className={CELL}>Balance (Rs)</th>
                <th className={CELL}>Status</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((r) => (
                <tr key={r.month} className="border-t border-neutral-100">
                  <td className={`${CELL} whitespace-nowrap`}>{monthName(r.month)}</td>
                  <td className={`${CELL} whitespace-nowrap`}>{formatDate(`${r.month}-01`)}</td>
                  <td className={CELL}>{amount(r.rent)}</td>
                  <td className={CELL}>{amount(r.paid)}</td>
                  <td className={CELL}>{amount(r.left)}</td>
                  <td className={CELL}>
                    {r.status === "Due" || r.status === "Part paid" ? (
                      <Link href={`/admin/reports/cash-register?bill=${r.billId}`} className="link-btn link-btn-primary">{r.status} · Pay</Link>
                    ) : (
                      r.status
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-neutral-900">Land cost ledger ({ledger.length} entries)</h2>
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-100">
              <tr>
                <th className={CELL}>Date</th>
                <th className={CELL}>Details</th>
                <th className={CELL}>Type</th>
                <th className={CELL}>Paid from</th>
                <th className={CELL}>Amount (Rs)</th>
                <th className={CELL}>Total to date (Rs)</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((c, i) => (
                <tr key={i} className="border-t border-neutral-100">
                  <td className={`${CELL} whitespace-nowrap`}>{formatDate(c.date)}</td>
                  <td className={`${CELL} whitespace-pre-line`}>{c.details}</td>
                  <td className={`${CELL} whitespace-nowrap`}>{c.rent ? "Land rent" : "Other cost"}</td>
                  <td className={`${CELL} whitespace-nowrap`}>{c.paidFrom}</td>
                  <td className={CELL}>{amount(c.amount)}</td>
                  <td className={CELL}>{amount(c.running)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
