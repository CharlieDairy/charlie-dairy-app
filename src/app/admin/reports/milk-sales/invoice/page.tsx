import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatRs, formatDate } from "@/lib/format";
import { getCustomerDetail } from "@/lib/reports/milkSalesByCustomer";
import { customerAccount } from "@/lib/reports/customerAccount";
import PrintButton from "../PrintButton";

function fmtDate(d: Date): string {
  return formatDate(new Date(d));
}

export default async function CustomerInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ buyer?: string }>;
}) {
  const { buyer } = await searchParams;
  if (!buyer) notFound();

  const { openingBalance, sales, payments } = await getCustomerDetail(buyer);
  const account = customerAccount(openingBalance, sales, payments);

  return (
    <div className="flex flex-col gap-6 max-w-3xl mx-auto print:max-w-none">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/admin/reports/milk-sales?buyer=${encodeURIComponent(buyer)}`} className="link-btn">
          ← Back
        </Link>
        <PrintButton />
      </div>

      <div className="bg-white border border-neutral-200 rounded-lg p-8 print:border-0 print:shadow-none">
        <div className="flex items-start justify-between border-b border-neutral-200 pb-4 mb-4">
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">Charlie Dairy Farm</h1>
            <p className="text-sm text-neutral-500">Milk Sales Statement</p>
          </div>
          <div className="text-right text-sm text-neutral-500">
            <p>Statement date: {formatDate(farmDateKey())}</p>
          </div>
        </div>

        <div className="mb-6">
          <p className="text-xs uppercase tracking-wide text-neutral-500">Customer</p>
          <p className="text-lg font-medium text-neutral-900">{buyer}</p>
        </div>

        <table className="w-full text-sm mb-6">
          <thead>
            <tr className="text-xs text-neutral-500 border-b border-neutral-200">
              <th className="text-left py-2 font-normal">Date</th>
              <th className="text-right py-2 font-normal">Litres</th>
              <th className="text-right py-2 font-normal">Rate</th>
              <th className="text-right py-2 font-normal">Amount due</th>
              <th className="text-right py-2 font-normal">Collected</th>
              <th className="text-right py-2 font-normal">Balance</th>
            </tr>
          </thead>
          <tbody>
            {openingBalance !== 0 && (
              <tr className="border-b border-neutral-100">
                <td className="py-2" colSpan={5}>Owed on 31 Aug 2026</td>
                <td className="py-2 text-right font-medium">{formatRs(openingBalance)}</td>
              </tr>
            )}
            {account.lines.map(({ date, balance, sale, payment }) => (
              <tr key={sale?.id ?? payment!.id} className="border-b border-neutral-100">
                <td className="py-2">{fmtDate(date)}</td>
                {sale ? (
                  <>
                    <td className="py-2 text-right">{sale.litres} L</td>
                    <td className="py-2 text-right">{sale.rate !== null ? `Rs ${sale.rate.toFixed(2)}` : "—"}</td>
                    <td className="py-2 text-right">{formatRs(sale.amount)}</td>
                    <td />
                  </>
                ) : (
                  <>
                    <td className="py-2 text-neutral-500" colSpan={3}>Received ({payment!.mode === "BANK" ? "Bank" : "Cash"}){payment!.notes ? ` — ${payment!.notes}` : ""}</td>
                    <td className="py-2 text-right">{formatRs(payment!.amount)}</td>
                  </>
                )}
                <td className="py-2 text-right font-medium">{formatRs(balance)}</td>
              </tr>
            ))}
            {account.lines.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-center text-neutral-400">No activity recorded for this customer.</td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-64 text-sm">
            {openingBalance !== 0 && (
              <div className="flex justify-between py-1">
                <span className="text-neutral-500">Owed before 1 Sep 2026</span>
                <span>{formatRs(openingBalance)}</span>
              </div>
            )}
            <div className="flex justify-between py-1">
              <span className="text-neutral-500">Total Sales</span>
              <span>{formatRs(account.due)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-neutral-500">Total Paid</span>
              <span>{formatRs(account.collected)}</span>
            </div>
            <div className="flex justify-between py-2 border-t border-neutral-200 font-semibold text-base">
              <span>Outstanding Balance</span>
              <span>{formatRs(account.closing)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
