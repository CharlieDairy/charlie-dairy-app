import Link from "next/link";
import { auth } from "@/auth";
import { formatRs } from "@/lib/format";
import StatCard from "@/components/StatCard";
import { getCapitalRows, getPartnerLoans } from "@/lib/reports/partnerCapital";
import CapitalLedgerTable from "./CapitalLedgerTable";
import PartnerSummary from "./PartnerSummary";
import PartnerLoans from "./PartnerLoans";
import ShareValuation from "./ShareValuation";
import PrintButton from "@/app/admin/reports/milk-sales/PrintButton";
import { isVentureTransfer, summariseByPartner } from "@/lib/partnerCapital";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";

export default async function CapitalAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ venture?: string; partner?: string }>;
}) {
  const { venture: ventureFilter, partner: partnerFilter } = await searchParams;
  const session = await auth();
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === "ADMIN";

  // the other cash books are the Admin's, so only the Admin sees loans recorded in them
  const [all, loans] = await Promise.all([getCapitalRows(), getPartnerLoans({ otherBooks: isAdmin })]);
  const inVenture = ventureFilter ? all.filter((e) => e.venture === ventureFilter) : all;
  // the summary always shows every partner; picking one narrows the totals and the entries below it
  const entries = partnerFilter ? inVenture.filter((e) => e.partner === partnerFilter) : inVenture;
  const sheet = summariseByPartner(inVenture);
  const ventures = [...new Set(all.map((e) => e.venture).filter((v): v is string => !!v))].sort();
  const partners = [...new Set(all.map((e) => e.partner))].sort();

  // moving capital between ventures is neither money in nor money out
  const money = entries.filter((e) => !isVentureTransfer(e.description));
  const totalCredit = money.reduce((n, e) => n + e.credit, 0);
  const totalDebit = money.reduce((n, e) => n + e.debit, 0);
  const net = entries.reduce((n, e) => n + e.credit - e.debit, 0);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Capital Ledger</h1>
      <p className="text-sm text-neutral-500 print:hidden">
        Spans multiple ventures (Dairy, Fattening, various loan tranches) tracked by the same partner group.
        Filter by venture below to see Charlie Dairy-specific entries only.
      </p>

      <div className="flex flex-wrap gap-2 text-sm print:hidden">
        <Link href="/admin/capital" className={`px-3 py-1 rounded-full border ${!ventureFilter ? "bg-green-700 text-white border-green-700" : "border-neutral-300 text-neutral-700"}`}>
          All ventures
        </Link>
        {ventures.map((v) => (
          <Link key={v} href={`/admin/capital?venture=${encodeURIComponent(v)}`} className={`px-3 py-1 rounded-full border ${ventureFilter === v ? "bg-green-700 text-white border-green-700" : "border-neutral-300 text-neutral-700"}`}>
            {v}
          </Link>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-neutral-900">
            Summary by partner{ventureFilter ? ` — ${ventureFilter}` : ""}, as at {farmDateKey()}
          </h2>
          <PrintButton />
        </div>
        <PartnerSummary sheet={sheet} venture={ventureFilter} />
        <p className="text-xs text-neutral-500 print:hidden">Press a partner&apos;s name to see their entries.</p>
      </div>

      <ShareValuation rows={all} />

      <PartnerLoans loans={loans} />

      <div id="entries" className="flex flex-col gap-6 print:hidden">
      {partnerFilter && (
        <p className="text-sm text-neutral-700">
          Showing <b>{partnerFilter}</b> only.{" "}
          <Link href={ventureFilter ? `/admin/capital?venture=${encodeURIComponent(ventureFilter)}` : "/admin/capital"} className="text-green-700 underline">
            Show all partners
          </Link>
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Entries" value={entries.length.toLocaleString()} />
        <StatCard label="Total Credit (in)" value={formatRs(totalCredit)} />
        <StatCard label="Total Debit (out)" value={formatRs(totalDebit)} />
        <StatCard label={`Capital Ledger Total${ventureFilter ? ` — ${ventureFilter}` : ""}`} value={formatRs(net)} />
      </div>

      <div className="bg-white border border-neutral-200 rounded-lg p-4 flex flex-col gap-3">
        <p className="text-sm text-neutral-700">
          Partner money is entered in the Cash Book and appears here by itself. Entries up to 30 September 2026 are the
          earlier ledger.
        </p>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/reports/cash-register?add=in&for=partnerIn" className="link-btn">+ Money from a partner</Link>
            <Link href="/admin/reports/cash-register?add=out&for=partnerOut" className="link-btn">+ Money to a partner</Link>
            <Link href="/admin/reports/cash-register?add=in&for=loanIn" className="link-btn">+ Loan from a partner</Link>
            <Link href="/admin/reports/cash-register?add=out&for=loanOut" className="link-btn">+ Loan repaid</Link>
          </div>
        )}
      </div>

      <CapitalLedgerTable
        entries={entries.map((e) => ({
          id: e.id,
          date: e.date.toISOString().slice(0, 10),
          partner: e.partner,
          description: e.description,
          venture: e.venture,
          credit: e.credit,
          debit: e.debit,
          cashEntryNo: e.cashEntryNo,
        }))}
        partners={partners}
        ventures={ventures}
        isAdmin={isAdmin}
      />
      </div>
    </div>
  );
}
