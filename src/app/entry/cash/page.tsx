import { prisma } from "@/lib/prisma";
import CashForm from "./CashForm";
import { getLiveUser } from "@/lib/access";
import { seesPartners } from "@/lib/modules";
import { isPartnerCategory } from "@/lib/accounting/cashClass";

export default async function CashEntryPage() {
  const [rows, vendors, customers] = await Promise.all([
    prisma.cashTransaction.findMany({
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
    prisma.vendor.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
    prisma.customer.findMany({ where: { active: true }, select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  const partners = seesPartners((await getLiveUser())?.role);
  const categories = rows.map((r) => r.category).filter((c) => partners || !isPartnerCategory(c));
  const vendorNames = vendors.map((v) => v.name);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Cash Entry</h1>
      <CashForm categories={categories} vendorNames={vendorNames} customerNames={customers.map((c) => c.name)} />
    </div>
  );
}
