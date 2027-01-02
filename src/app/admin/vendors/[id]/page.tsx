import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import StatCard from "@/components/StatCard";
import { formatRs } from "@/lib/format";
import { getBook } from "@/lib/reports/vendorLedger";
import EditVendorForm from "./EditVendorForm";
import VendorBookTable from "../VendorBookTable";

export default async function VendorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const vendor = await prisma.vendor.findUnique({ where: { id } });
  if (!vendor) notFound();

  const lines = await getBook([vendor.name]);
  const paid = lines.reduce((n, l) => n + l.paid, 0);
  const owed = lines.reduce((n, l) => n + l.bill - l.paid, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">{vendor.name}</h1>
        <div className="flex items-center gap-3">
          <Link href={`/admin/reports/cash-register?add=out&for=expense&party=${encodeURIComponent(vendor.name)}`} className="link-btn link-btn-primary">+ Record a payment</Link>
          <Link href="/admin/vendors" className="link-btn">← Back to Vendor Ledger</Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Total paid" value={formatRs(paid)} />
        <StatCard label="Payments" value={lines.filter((l) => l.paid > 0).length.toString()} />
        <StatCard label="Balance owed" value={formatRs(owed)} />
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-neutral-900">Running ledger</h2>
        <VendorBookTable lines={lines} />
      </div>

      <EditVendorForm vendor={vendor} />
    </div>
  );
}
