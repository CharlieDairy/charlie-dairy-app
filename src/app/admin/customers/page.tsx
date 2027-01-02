import Link from "next/link";
import { getLiveUser, hasPermission, seesEverything } from "@/lib/access";
import StatCard from "@/components/StatCard";
import { formatRs } from "@/lib/format";
import { getCustomersWithSales } from "@/lib/reports/milkSalesByCustomer";
import { resolvePeriod } from "@/lib/period";
import CustomersTable from "./CustomersTable";
import AddCustomerToggle from "./AddCustomerToggle";
import PeriodBar from "@/components/PeriodBar";

const STATUS_OPTIONS = [
  { key: "active", label: "Active" },
  { key: "hidden", label: "Inactive" },
  { key: "all", label: "All" },
];

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; period?: string; from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const status = params.status === "hidden" || params.status === "all" ? params.status : "active";
  const { period, from, to } = await resolvePeriod(params, "month");

  const user = await getLiveUser();
  const isAdmin = user?.role === "ADMIN";
  const canEdit = seesEverything(user);
  const canToggle = !!user && hasPermission(user, "milk", "EDIT");

  const all = await getCustomersWithSales(period, from, to);
  const rows = status === "all" ? all : all.filter((c) => (status === "active" ? c.active : !c.active));

  const totalLitres = rows.reduce((n, r) => n + r.totalLitres, 0);
  const totalRevenue = rows.reduce((n, r) => n + r.totalSaleAmount, 0);
  // kept apart: one customer's advance must not hide what another owes
  const totalOwed = rows.reduce((n, r) => n + Math.max(0, r.outstandingBalance), 0);
  const paidAhead = rows.reduce((n, r) => n + Math.max(0, -r.outstandingBalance), 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">Customers / Milk Sale</h1>
        <div className="flex items-center gap-3">
          <Link href="/entry/daily" className="link-btn link-btn-primary">+ Record a Sale</Link>
          {canEdit && <AddCustomerToggle />}
        </div>
      </div>
      <p className="text-base font-semibold text-neutral-600">
        Milk buyers with contact details, payment terms, agreed rate and their sales summary in one place. Matched by
        name against the Day Sheet&apos;s customer list. Only an Admin can add a customer or change their agreed rate —
        that rate is the fixed price the Day Sheet uses, so every sale is priced exactly as approved. The Admin and the farm
        manager can make a customer active or inactive; an inactive customer is left out of the entry lists.
      </p>

      <div className="flex gap-1.5 flex-wrap">
        {STATUS_OPTIONS.map((s) => (
          <Link
            key={s.key}
            href={`?status=${s.key}&period=${period}`}
            className={`text-xs rounded-full px-3 py-1.5 border ${
              status === s.key ? "bg-primary text-white border-primary" : "border-border text-text-muted hover:bg-neutral-100"
            }`}
          >
            {s.label}
          </Link>
        ))}
      </div>
      <PeriodBar period={period} from={from} to={to} extraParams={{ status }} />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Customers" value={rows.length.toString()} />
        <StatCard label="Total Sales (Litres)" value={`${totalLitres.toLocaleString()} L`} />
        <StatCard label="Total Sales (Rs)" value={formatRs(totalRevenue)} />
        <StatCard label="Owed to you" value={formatRs(totalOwed)} tone={totalOwed > 0 ? "negative" : "positive"} />
        <StatCard label="Paid ahead" value={formatRs(paidAhead)} />
      </div>

      <CustomersTable rows={rows} isAdmin={isAdmin} canEdit={canEdit} canToggle={canToggle} />
    </div>
  );
}
