import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { seesPartners } from "@/lib/modules";
import { formatRs } from "@/lib/format";
import StatCard from "@/components/StatCard";
import AddAssetForm from "./AddAssetForm";
import AssetsTable from "./AssetsTable";
import { capitalNet, getCapitalRows } from "@/lib/reports/partnerCapital";
import BulkTypeSection from "@/app/admin/bulk/BulkTypeSection";
import { getBulkTypeMeta } from "@/lib/bulk/registry";

export default async function AssetsAdminPage() {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const isAdmin = role === "ADMIN";
  const partners = seesPartners(role);
  const [assets, capitalRows] = await Promise.all([
    prisma.asset.findMany({ orderBy: [{ assetClass: "asc" }, { details: "asc" }] }),
    // Same scope the Balance Sheet uses for equity (venture "Dairy" only).
    partners ? getCapitalRows() : [],
  ]);
  const bulkMeta = getBulkTypeMeta("assets")!;

  const totalCost = assets.reduce((n, a) => n + a.value, 0);
  const totalCurrent = assets.reduce((n, a) => n + a.currentValue, 0);
  const dairyCapital = capitalNet(capitalRows, "Dairy");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Assets</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Asset Lines" value={assets.length.toLocaleString()} />
        <StatCard label="Total Cost Value" value={formatRs(totalCost)} />
        <StatCard label="Total Current Value" value={formatRs(totalCurrent)} />
        {partners && <StatCard label="Capital Ledger (Dairy, net)" value={formatRs(dairyCapital)} />}
      </div>
      {partners && (
        <div className="-mt-3">
          <Link href="/admin/capital?venture=Dairy" className="link-btn">Open Capital Ledger →</Link>
        </div>
      )}

      <AddAssetForm />
      {/* bulk import is the Admin's alone */}
      {isAdmin && <BulkTypeSection meta={bulkMeta} />}
      <AssetsTable assets={assets} isAdmin={isAdmin} />
    </div>
  );
}
