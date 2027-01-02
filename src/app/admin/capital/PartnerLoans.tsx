import Link from "next/link";
import { formatRs } from "@/lib/format";
import { owedByLender, type LoanRow } from "@/lib/partnerCapital";

const CELL = "px-3 py-2 text-center";
const amount = (n: number) => (n ? Math.round(n).toLocaleString("en-PK") : "—");

/** Money the partners lent: owed back to them, so it is shown apart from their capital. */
export default function PartnerLoans({ loans }: { loans: LoanRow[] }) {
  if (loans.length === 0) return null;
  const owed = owedByLender(loans);
  const total = owed.reduce((n, o) => n + o.owed, 0);

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold text-neutral-900">Loans from partners (to be paid back, not capital)</h2>
      <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100">
            <tr>
              <th className={CELL}>Date</th>
              <th className={CELL}>Partner</th>
              <th className={CELL}>Details</th>
              <th className={CELL}>Lent (Rs)</th>
              <th className={CELL}>Paid back (Rs)</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((l) => (
              <tr key={l.id} className="border-t border-neutral-100">
                <td className={`${CELL} whitespace-nowrap`}>{l.date.toISOString().slice(0, 10)}</td>
                <td className={CELL}>{l.lender}</td>
                <td className={CELL}>
                  {l.description}
                  <div className="text-xs text-neutral-500">
                    {l.book ? (
                      `${l.book} (not in the accounts)`
                    ) : (
                      <Link href="/admin/reports/cash-register?mode=ALL" className="link-btn">Cash Book #{l.cashEntryNo}</Link>
                    )}
                  </div>
                </td>
                <td className={CELL}>{amount(l.lent)}</td>
                <td className={CELL}>{amount(l.repaid)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-neutral-700">
        Still owed: {owed.map((o) => `${o.lender} ${formatRs(o.owed)}`).join(" · ")} · <b>Total {formatRs(total)}</b>
      </p>
    </div>
  );
}
