import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getLiveUser, hasPermission, seesEverything } from "@/lib/access";
import { toggleCustomerActive } from "../actions";
import { getCustomerDetail } from "@/lib/reports/milkSalesByCustomer";
import EditCustomerForm from "./EditCustomerForm";
import CustomerAccount from "@/app/admin/reports/milk-sales/CustomerAccount";
import { customerAccount } from "@/lib/reports/customerAccount";
import { OPENING_DATE } from "@/lib/reports/arAging";

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) notFound();

  const user = await getLiveUser();
  const canEdit = seesEverything(user);
  const canToggle = !!user && hasPermission(user, "milk", "EDIT");

  // the whole account, whatever period the reports are showing
  const detail = await getCustomerDetail(customer.name);
  const account = customerAccount(detail.openingBalance, detail.sales, detail.payments);
  const others = await prisma.customer.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-neutral-900">{customer.name}</h1>
        <Link href="/admin/customers" className="link-btn">
          ← Back to Customers
        </Link>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-neutral-900">Full ledger</h2>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/reports/cash-register?add=in&for=milk&customer=${encodeURIComponent(customer.name)}`} className="link-btn link-btn-primary">+ Record payment</Link>
            <Link href={`/admin/reports/milk-sales/invoice?buyer=${encodeURIComponent(customer.name)}`} className="link-btn">Print Statement</Link>
          </div>
        </div>
        <CustomerAccount
          buyer={customer.name}
          customerNames={others.map((c) => c.name)}
          account={account}
          start={OPENING_DATE}
          canEdit={!!user && hasPermission(user, "milk", "EDIT")}
          canDelete={!!user && hasPermission(user, "milk", "DELETE")}
          needsApproval={user?.role !== "ADMIN"}
        />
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
