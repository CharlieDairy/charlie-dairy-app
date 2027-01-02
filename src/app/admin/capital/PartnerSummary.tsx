import Link from "next/link";
import { formatPct } from "@/lib/format";
import type { PartnerSummarySheet } from "@/lib/partnerCapital";

const num = (n: number) => (Math.round(n) === 0 ? "—" : Math.round(n).toLocaleString("en-PK"));
const TH = "px-3 py-2 text-center font-semibold";
const TD = "px-3 py-2 text-center tabular-nums whitespace-nowrap";

/** One line per partner: net capital in each venture, then gross investment, adjustment, net and share of the whole. */
export default function PartnerSummary({ sheet, venture }: { sheet: PartnerSummarySheet; venture?: string }) {
  const { groups, partners, totals } = sheet;
  const href = (partner: string) =>
    `/admin/capital?${new URLSearchParams({ ...(venture ? { venture } : {}), partner }).toString()}#entries`;
  // one venture only: its column would just repeat the net
  const columns = groups.length > 1 ? groups : [];

  return (
    <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg print:border-0">
      <table className="min-w-full text-sm">
        <thead className="bg-neutral-100">
          <tr>
            <th className={TH}>Partner</th>
            {columns.map((g) => <th key={g} className={TH}>{g}</th>)}
            <th className={TH}>Gross investment</th>
            <th className={TH}>Adjustment</th>
            <th className={TH}>Net capital (Rs)</th>
            <th className={TH}>Share</th>
          </tr>
        </thead>
        <tbody>
          {partners.map((p) => (
            <tr key={p.partner} className="border-t border-neutral-100">
              <td className={`${TD} font-medium`}>
                <Link href={href(p.partner)} className="text-green-700 underline print:text-neutral-900 print:no-underline">
                  {p.partner}
                </Link>
              </td>
              {columns.map((g) => <td key={g} className={TD}>{num(p.byGroup[g] ?? 0)}</td>)}
              <td className={TD}>{num(p.putIn)}</td>
              <td className={TD}>{num(p.takenBack)}</td>
              <td className={`${TD} font-semibold ${p.net < 0 ? "text-red-600" : ""}`}>{num(p.net)}</td>
              <td className={TD}>{formatPct(p.share)}</td>
            </tr>
          ))}
          {partners.length === 0 && (
            <tr>
              <td colSpan={5} className="px-3 py-6 text-center text-neutral-400">No entries.</td>
            </tr>
          )}
        </tbody>
        {partners.length > 0 && (
          <tfoot className="bg-neutral-100 font-semibold">
            <tr className="border-t border-neutral-300">
              <td className={TD}>Total</td>
              {columns.map((g) => <td key={g} className={TD}>{num(totals.byGroup[g] ?? 0)}</td>)}
              <td className={TD}>{num(totals.putIn)}</td>
              <td className={TD}>{num(totals.takenBack)}</td>
              <td className={TD}>{num(totals.net)}</td>
              <td className={TD}>{formatPct(totals.net ? 1 : 0)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
