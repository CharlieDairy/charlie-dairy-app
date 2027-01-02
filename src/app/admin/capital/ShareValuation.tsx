import { formatRs } from "@/lib/format";
import { VALUATION, revalue, type CapitalRow } from "@/lib/partnerCapital";

const CELL = "px-3 py-2 text-center whitespace-nowrap";
const amount = (n: number) => (Math.round(n) ? Math.round(n).toLocaleString("en-PK") : "—");
const percent = (n: number) => (n ? `${(n * 100).toFixed(2)}%` : "—");

const toGoColour = (n: number | null) => (n === null || !Math.round(n) ? "" : n > 0 ? "text-red-600 font-semibold" : "text-green-700 font-semibold");

/** The owner's revaluation table: first split (Fattening), old valuation, balance to go, and each partner's part of the new asset value. */
export default function ShareValuation({ rows }: { rows: CapitalRow[] }) {
  const { lines, totals } = revalue(rows, VALUATION.asAt, VALUATION.newAssetValue, VALUATION.balanceAgainst);
  if (lines.length === 0) return null;
  const asAt = VALUATION.asAt.toISOString().slice(0, 10);
  // the balance to go counts everything paid to date, not only up to the valuation
  const targetToDate = rows.reduce((n, r) => (r.partner === VALUATION.balanceAgainst ? n + r.credit - r.debit : n), 0);

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-semibold text-neutral-900">New valuation (capital up to {asAt})</h2>
      <p className="text-sm text-neutral-700">
        Old valuation <b>{formatRs(totals.capital)}</b> · New asset value <b>{formatRs(VALUATION.newAssetValue)}</b>
      </p>
      <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100">
            <tr>
              <th className={CELL}>Partner</th>
              <th className={CELL}>Fattening (Rs)</th>
              <th className={CELL}>First share</th>
              <th className={CELL}>Old valuation (Rs)</th>
              <th className={CELL}>Old share</th>
              <th className={CELL}>Balance to go (Rs)</th>
              <th className={CELL}>Dairy share</th>
              <th className={CELL}>New value (Rs)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.partner} className="border-t border-neutral-100">
                <td className={`${CELL} font-medium`}>{l.partner}</td>
                <td className={CELL}>{amount(l.fattening)}</td>
                <td className={CELL}>{percent(l.fatteningShare)}</td>
                <td className={CELL}>{amount(l.capital)}</td>
                <td className={CELL}>{percent(l.oldShare)}</td>
                {l.partner === VALUATION.balanceAgainst ? (
                  <td className={`${CELL} font-semibold`}>{amount(targetToDate)}</td>
                ) : (
                  <td className={`${CELL} ${toGoColour(l.balanceToGo)}`}>{amount(l.balanceToGo ?? 0)}</td>
                )}
                <td className={CELL}>{percent(l.newShare)}</td>
                <td className={`${CELL} font-semibold`}>{amount(l.newValue)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-neutral-300 bg-neutral-50 font-semibold">
              <td className={CELL}>Total</td>
              <td className={CELL}>{amount(totals.fattening)}</td>
              <td className={CELL}>{percent(totals.fatteningShare)}</td>
              <td className={CELL}>{amount(totals.capital)}</td>
              <td className={CELL}>{percent(totals.oldShare)}</td>
              <td className={CELL} />
              <td className={CELL}>{percent(totals.newShare)}</td>
              <td className={CELL}>{amount(totals.newValue)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-neutral-500">
        First share: by Fattening money. Old share: by all capital paid in. Dairy share: a partner with no Dairy money gets
        none of the new value, and that partner&apos;s old share is divided equally among the others. Balance to go:{" "}
        {VALUATION.balanceAgainst}&apos;s capital less the partner&apos;s, counting all payments to date (red is still to put in, green is
        ahead).
      </p>
    </div>
  );
}
