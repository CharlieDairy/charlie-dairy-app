import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getLiveUser, hasPermission, seesEverything } from "@/lib/access";
import { toggleCustomerActive } from "../actions";
import { formatRs } from "@/lib/format";
import { getCustomerDetail } from "@/lib/reports/milkSalesByCustomer";
import EditCustomerForm from "./EditCustomerForm";

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) notFound();

  const user = await getLiveUser();
  const canEdit = seesEverything(user);
  const canToggle = !!user && hasPermission(user, "milk", "EDIT");

  const detail = await getCustomerDetail(customer.name);
  const totalLitres = detail.sales.reduce((n, s) => n + s.litres, 0);
  const totalSaleAmount = detail.sales.reduce((n, s) => n + s.amount, 0);
  const totalPaid = detail.payments.reduce((n, p) => n + p.amount, 0);
  const outstanding = detail.openingBalance + totalSaleAmount - totalPaid;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-neutral-900">{customer.name}</h1>
        <Link href="/admin/customers" className="link-btn">
          ← Back to Customers
        </Link>
      </div>

      <div className="bg-white border border-neutral-200 rounded-lg p-4">
        <h2 className="font-semibold text-text mb-3">Sales Summary</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          {detail.openingBalance !== 0 && <div><span className="text-neutral-500">Owed before 1 Sep 2026:</span> {formatRs(detail.openingBalance)}</div>}
          <div><span className="text-neutral-500">Total Litres:</span> {totalLitres.toLocaleString()} L</div>
          <div><span className="text-neutral-500">Total Sales:</span> {formatRs(totalSaleAmount)}</div>
          <div><span className="text-neutral-500">Total Paid:</span> {formatRs(totalPaid)}</div>
          <div>
            <span className="text-neutral-500">Outstanding:</span>{" "}
            <span className={outstanding > 0 ? "text-danger font-medium" : "text-text"}>{formatRs(outstanding)}</span>
          </div>
        </div>
        <Link href={`/admin/reports/milk-sales?buyer=${encodeURIComponent(customer.name)}`} className="link-btn mt-3">
          View full sales & payments ledger →
        </Link>
      </div>

      {canEdit ? (
        <EditCustomerForm customer={customer} isAdmin={user?.role === "ADMIN"} />
      ) : (
        <div className="bg-white border border-neutral-200 rounded-lg p-4 text-sm">
          <p className="text-neutral-500">
            Phone: {customer.phone ?? "—"} · Payment terms: {customer.paymentTerms ?? "—"} · Agreed rate:{" "}
            {customer.agreedRate !== null ? `Rs ${customer.agreedRate.toFixed(2)}/L` : "not set"}
          </p>
          <p className="text-xs text-neutral-400 mt-2">Only an Admin can edit customer details or their agreed rate.</p>
          {canToggle && (
            <form action={toggleCustomerActive} className="mt-3 flex items-center gap-3">
              <input type="hidden" name="id" value={customer.id} />
              <input type="hidden" name="active" value={(!customer.active).toString()} />
              <span>This customer is <b>{customer.active ? "Active" : "Inactive"}</b>.</span>
              <button type="submit" className="rounded-md border border-neutral-300 px-4 py-2 text-sm hover:bg-neutral-100">
                {customer.active ? "Make inactive" : "Make active"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
