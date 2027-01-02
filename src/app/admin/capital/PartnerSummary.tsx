import Link from "next/link";
import type { PartnerSummarySheet } from "@/lib/partnerCapital";
import { toGo, toGoColour } from "./ShareValuation";

const num = (n: number) => (Math.round(n) === 0 ? "—" : Math.round(n).toLocaleString("en-PK"));
const share = (n: number) => `${Math.round(n * 100)}%`;
const TH = "px-2 py-2 text-center font-semibold whitespace-nowrap print:px-1";
const TD = "px-2 py-2 text-center tabular-nums whitespace-nowrap print:px-1";

/** The owner's pivot: share, partner, net capital in each venture, grand total and, beside it, the balance to go. */
export default function PartnerSummary({
  sheet,
  venture,
  balanceToGo,
}: {
  sheet: PartnerSummarySheet;
  venture?: string;
  /** Per partner; left out when the summary is narrowed to one venture. */
  balanceToGo?: Map<string, number | null>;
}) {
  const { groups, partners, totals } = sheet;
  const href = (partner: string) =>
    `/admin/capital?${new URLSearchParams({ ...(venture ? { venture } : {}), partner }).toString()}#entries`;
  // one venture only: its column would just repeat the total
  const columns = groups.length > 1 ? groups : [];

  return (
    <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg print:border-0 print:overflow-visible">
      <table className="min-w-full text-sm print:text-[9px]">
        <thead className="bg-neutral-100">
          <tr>
            <th className={TH}>Share</th>
            <th className={TH}>Partner</th>
            {columns.map((g) => <th key={g} className={TH}>{g}</th>)}
            <th className={TH}>Grand total</th>
            {balanceToGo && <th className={`${TH} border-l-4 border-neutral-300`}>Balance to go</th>}
          </tr>
        </thead>
        <tbody>
          {partners.map((p) => (
            <tr key={p.partner} className="border-t border-neutral-100">
              <td className={TD}>{share(p.share)}</td>
              <td className={`${TD} font-medium`}>
                <Link href={href(p.partner)} className="text-green-700 underline print:text-neutral-900 print:no-underline">
                  {p.partner}
                </Link>
              </td>
              {columns.map((g) => <td key={g} className={TD}>{num(p.byGroup[g] ?? 0)}</td>)}
              <td className={`${TD} font-semibold ${p.net < 0 ? "text-red-600" : ""}`}>{num(p.net)}</td>
              {balanceToGo && (
                <td className={`${TD} border-l-4 border-neutral-300 ${toGoColour(balanceToGo.get(p.partner) ?? null)}`}>
                  {toGo(balanceToGo.get(p.partner) ?? null)}
                </td>
              )}
            </tr>
          ))}
          {partners.length === 0 && (
            <tr>
              <td colSpan={4} className="px-3 py-6 text-center text-neutral-400">No entries.</td>
            </tr>
          )}
        </tbody>
        {partners.length > 0 && (
          <tfoot className="bg-neutral-100 font-semibold">
            <tr className="border-t border-neutral-300">
              <td className={TD} />
              <td className={TD}>Grand total</td>
              {columns.map((g) => <td key={g} className={TD}>{num(totals.byGroup[g] ?? 0)}</td>)}
              <td className={TD}>{num(totals.net)}</td>
              {balanceToGo && <td className={`${TD} border-l-4 border-neutral-300`} />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
