import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getLiveUser } from "@/lib/access";
import { formatRs, formatDate } from "@/lib/format";
import { billRemaining } from "@/lib/money";
import { raiseDueRent } from "@/lib/agriLandData";
import BillActions from "./BillActions";

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export default async function BillsPage() {
  const user = await getLiveUser();
  if (!user) return null; // the layout already shows the blocked-account message
  await raiseDueRent();

  const bills = (await prisma.pendingBill.findMany({ include: { payments: { select: { amountOut: true } } }, orderBy: { date: "asc" } }))
    .map((b) => ({ ...b, left: billRemaining(b.amount, b.payments) }));
  const unpaid = bills.filter((b) => b.left > 0);
  const paid = bills.filter((b) => b.left === 0).reverse().slice(0, 20);
  const owed = unpaid.reduce((n, b) => n + b.left, 0);

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Bills to Pay</h1>
          <p className="text-sm text-neutral-500">{unpaid.length ? `${formatRs(owed)} still owed` : "Nothing is owed."}</p>
        </div>
        <Link href="/admin/reports/cash-register?add=out" className="link-btn link-btn-primary">+ Cash Out</Link>
      </div>

      {unpaid.length === 0 && (
        <p className="rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-600">
          When something is bought and not paid for, press Cash Out in the Cash Book, choose &quot;Not paid yet&quot; and it appears here.
        </p>
      )}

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

      {paid.length > 0 && (
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <h2 className="mb-2 font-semibold text-neutral-900">Paid</h2>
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
