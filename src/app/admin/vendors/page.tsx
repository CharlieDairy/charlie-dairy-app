import Link from "next/link";
import StatCard from "@/components/StatCard";
import { formatRs } from "@/lib/format";
import { getBook, getVendorsWithSpend } from "@/lib/reports/vendorLedger";
import { prisma } from "@/lib/prisma";
import VendorsTable from "./VendorsTable";
import VendorBookTable from "./VendorBookTable";
import AddVendorToggle from "./AddVendorToggle";

const STATUS_OPTIONS = [
  { key: "active", label: "Active" },
  { key: "hidden", label: "Hidden" },
  { key: "all", label: "All" },
];

const chip = (on: boolean) => `text-xs rounded-full px-3 py-1.5 border ${on ? "bg-primary text-white border-primary" : "border-border text-text-muted hover:bg-neutral-100"}`;

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ status?: string; year?: string }> }) {
  const params = await searchParams;
  const status = params.status === "hidden" || params.status === "all" ? params.status : "active";

  // the running figures are worked out over everything, then the chosen year is shown
  const book = await getBook();
  const years = [...new Set(book.map((l) => l.date.slice(0, 4)))].sort().reverse();
  const year = params.year && years.includes(params.year) ? params.year : "all";
  const shown = year === "all" ? book : book.filter((l) => l.date.startsWith(year));

  const all = await getVendorsWithSpend(shown);
  // what is owed today does not depend on the year looked at
  const owedNow = await getVendorsWithSpend(book);
  const rows = all
    .map((v) => ({ ...v, owed: owedNow.find((o) => o.id === v.id)?.owed ?? 0 }))
    .filter((v) => status === "all" || v.active === (status === "active"));

  const unnamed = await prisma.cashTransaction.aggregate({
    where: { amountOut: { gt: 0 }, OR: [{ party: null }, { party: "" }], NOT: { category: { contains: "salary", mode: "insensitive" } } },
    _count: { _all: true },
    _sum: { amountOut: true },
  });
  const ids = Object.fromEntries(all.map((v) => [v.name, v.id]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">Vendor Ledger</h1>
        <div className="flex items-center gap-3">
          <Link href="/admin/reports/cash-register" className="link-btn">Open Cash Book</Link>
          <AddVendorToggle />
        </div>
      </div>
      <p className="text-sm text-neutral-600">
        Read straight from the Cash Book (petty cash and bank) and from bills bought on credit. A payment shows under a supplier when its
        &quot;Paid to&quot; name is the supplier&apos;s: edit the entry in the Cash Book to move it.
        {unnamed._count._all > 0 && ` ${unnamed._count._all.toLocaleString()} payments (${formatRs(unnamed._sum.amountOut ?? 0)}) have no name and are not listed here.`}
      </p>

      <div className="flex gap-1.5 flex-wrap">
        {STATUS_OPTIONS.map((s) => (
          <Link key={s.key} href={`?status=${s.key}&year=${year}`} className={chip(status === s.key)}>{s.label}</Link>
        ))}
        <span className="mx-2" />
        {["all", ...years].map((y) => (
          <Link key={y} href={`?status=${status}&year=${y}`} className={chip(year === y)}>{y === "all" ? "All years" : y}</Link>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Suppliers" value={rows.length.toString()} />
        <StatCard label={year === "all" ? "Total paid" : `Paid in ${year}`} value={formatRs(rows.reduce((n, r) => n + r.totalSpent, 0))} />
        <StatCard label="Payments" value={rows.reduce((n, r) => n + r.txnCount, 0).toString()} />
        <StatCard label="Balance owed now" value={formatRs(rows.reduce((n, r) => n + r.owed, 0))} />
      </div>

      <VendorsTable rows={rows} />

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-neutral-900">Running ledger: all suppliers</h2>
        <VendorBookTable lines={shown} ids={ids} />
      </div>
    </div>
  );
}
