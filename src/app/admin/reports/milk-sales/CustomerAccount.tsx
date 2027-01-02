import RecordActions from "@/components/RecordActions";
import StatCard from "@/components/StatCard";
import { updateMilkSale, deleteMilkSale } from "@/app/entry/milk-sale/actions";
import { formatRs, formatDate } from "@/lib/format";
import { deleteConfirm } from "@/lib/deleteConfirm";
import { OPENING_DATE } from "@/lib/reports/arAging";
import type { customerAccount } from "@/lib/reports/customerAccount";
import type { CustomerPaymentRow, CustomerSaleRow } from "@/lib/reports/milkSalesByCustomer";
import { updateCustomerPayment, deleteCustomerPayment } from "./recordActions";

const day = (d: Date) => new Date(d).toISOString().slice(0, 10);
const balanceText = (n: number) => (n < 0 ? `${formatRs(-n)} paid ahead` : formatRs(n));
const DAY_MS = 86_400_000;

export default function CustomerAccount({
  buyer,
  customerNames,
  account,
  start,
  canEdit,
  canDelete,
  needsApproval,
}: {
  buyer: string;
  /** who a sale may be moved to */
  customerNames: string[];
  account: ReturnType<typeof customerAccount<CustomerSaleRow, CustomerPaymentRow>>;
  start: Date;
  canEdit: boolean;
  canDelete: boolean;
  needsApproval: boolean;
}) {
  const fromTheBeginning = start.getTime() <= OPENING_DATE.getTime() + DAY_MS;
  const broughtLabel = fromTheBeginning ? "Owed on 31 Aug 2026" : `Brought forward to ${formatDate(start)}`;
  const names = customerNames.includes(buyer) ? customerNames : [buyer, ...customerNames];
  const showActions = canEdit || canDelete;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label={broughtLabel} value={balanceText(account.broughtForward)} />
        <StatCard label="Amount due" value={`${formatRs(account.due)} · ${account.litres.toLocaleString()} L`} />
        <StatCard label="Collected" value={formatRs(account.collected)} tone="positive" />
        <StatCard label="Balance" value={balanceText(account.closing)} tone={account.closing > 0 ? "negative" : undefined} />
      </div>

      {fromTheBeginning && (
        <p className="text-sm text-neutral-500">The account starts on 1 September 2026. Earlier sales were paid in cash and are not listed here.</p>
      )}

      <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg">
        <table className="min-w-full text-sm">
          <thead className="bg-neutral-100">
            <tr>
              <th className="text-left px-3 py-2">Date</th>
              <th className="text-right px-3 py-2">Litres</th>
              <th className="text-right px-3 py-2">Rate</th>
              <th className="text-right px-3 py-2">Amount due</th>
              <th className="text-right px-3 py-2">Collected</th>
              <th className="text-right px-3 py-2">Balance</th>
              {showActions && <th className="text-left px-3 py-2">Actions</th>}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-neutral-100 text-neutral-500">
              <td className="px-3 py-2" colSpan={5}>{broughtLabel}</td>
              <td className="px-3 py-2 text-right font-medium">{balanceText(account.broughtForward)}</td>
              {showActions && <td />}
            </tr>
            {account.lines.map(({ date, balance, sale, payment }) => (
              <tr key={sale?.id ?? payment!.id} className={`border-t border-neutral-100 ${payment ? "bg-green-50" : ""}`}>
                <td className="px-3 py-2 whitespace-nowrap">{formatDate(date)}</td>
                {sale ? (
                  <>
                    <td className="px-3 py-2 text-right">{sale.litres.toLocaleString()} L</td>
                    <td className="px-3 py-2 text-right">{sale.rate !== null ? `Rs ${sale.rate.toFixed(2)}` : "—"}</td>
                    <td className="px-3 py-2 text-right">{formatRs(sale.amount)}</td>
                    <td />
                  </>
                ) : (
                  <>
                    <td className="px-3 py-2 text-neutral-500" colSpan={3}>
                      Received ({payment!.mode === "BANK" ? "Bank" : "Cash"}){payment!.notes ? ` — ${payment!.notes}` : ""}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-green-700">{formatRs(payment!.amount)}</td>
                  </>
                )}
                <td className="px-3 py-2 text-right font-medium">{balanceText(balance)}</td>
                {showActions && (
                  <td className="px-3 py-2">
                    {sale ? (
                      <RecordActions
                        id={sale.id}
                        title={`Sale ${formatDate(date)}`}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        updateAction={updateMilkSale}
                        deleteAction={deleteMilkSale}
                        deleteConfirm={deleteConfirm(needsApproval, `the sale of ${sale.litres} L on ${formatDate(date)}`)}
                        hidden={{ shift: sale.shift ?? "" }}
                        fields={[
                          { name: "date", label: "Date", type: "date", value: day(date), required: true },
                          { name: "buyer", label: "Customer", type: "select", value: buyer, required: true, options: names.map((n) => ({ value: n, label: n })) },
                          { name: "litres", label: "Litres (the rate comes from the customer page)", type: "number", step: "0.01", value: String(sale.litres), required: true },
                        ]}
                      />
                    ) : (
                      <RecordActions
                        id={payment!.id}
                        title={`Payment ${formatDate(date)}`}
                        canEdit={canEdit}
                        canDelete={canDelete}
                        updateAction={updateCustomerPayment}
                        deleteAction={deleteCustomerPayment}
                        deleteConfirm={deleteConfirm(needsApproval, `the ${formatRs(payment!.amount)} payment on ${formatDate(date)}`, "Its Cash Register entry is removed too.")}
                        fields={[
                          { name: "date", label: "Date", type: "date", value: day(date), required: true },
                          { name: "amount", label: "Amount", type: "number", step: "1", value: String(payment!.amount), required: true },
                          { name: "mode", label: "Mode", type: "select", required: true, value: payment!.mode, options: [{ value: "CASH", label: "Cash" }, { value: "BANK", label: "Bank" }] },
                          { name: "notes", label: "Notes", type: "textarea", value: payment!.notes ?? "" },
                        ]}
                      />
                    )}
                  </td>
                )}
              </tr>
            ))}
            {account.lines.length === 0 && (
              <tr className="border-t border-neutral-100">
                <td colSpan={showActions ? 7 : 6} className="px-3 py-6 text-center text-neutral-400">No sales or payments in this period.</td>
              </tr>
            )}
          </tbody>
          <tfoot className="bg-neutral-100 font-semibold">
            <tr>
              <td className="px-3 py-2">Total</td>
              <td className="px-3 py-2 text-right">{account.litres.toLocaleString()} L</td>
              <td />
              <td className="px-3 py-2 text-right">{formatRs(account.due)}</td>
              <td className="px-3 py-2 text-right">{formatRs(account.collected)}</td>
              <td className="px-3 py-2 text-right">{balanceText(account.closing)}</td>
              {showActions && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
