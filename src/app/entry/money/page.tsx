import { redirect } from "next/navigation";

// Money is entered with Cash In and Cash Out in the Cash Book. This address only forwards old links there.
export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ bill?: string }> }) {
  const { bill } = await searchParams;
  redirect(bill ? `/admin/reports/cash-register?bill=${encodeURIComponent(bill)}` : "/admin/reports/cash-register?mode=ALL");
}
