import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getLiveUser } from "@/lib/access";
import { formatRs } from "@/lib/format";

export default async function CashBooksPage() {
  if ((await getLiveUser())?.role !== "ADMIN") notFound();

  const [books, totals] = await Promise.all([
    prisma.cashBook.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.cashBookEntry.groupBy({ by: ["bookId"], _sum: { amountIn: true, amountOut: true }, _count: true, _max: { date: true } }),
  ]);
  const byBook = new Map(totals.map((t) => [t.bookId, t]));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">All Cash Books</h1>
      <p className="text-sm text-neutral-600">
        Your CashBook books, copied into the app. They are kept as records only and are not added to Profit and Loss or the
        Balance Sheet. Only the Admin can see them.
      </p>
      <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-neutral-100 text-xs text-neutral-600">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Cash book</th>
              <th className="px-3 py-2 text-right font-medium">Entries</th>
              <th className="px-3 py-2 text-right font-medium">Cash In</th>
              <th className="px-3 py-2 text-right font-medium">Cash Out</th>
              <th className="px-3 py-2 text-right font-medium">Balance</th>
              <th className="px-3 py-2 text-left font-medium">Last entry</th>
            </tr>
          </thead>
          <tbody>
            {books.map((b) => {
              const t = byBook.get(b.id);
              const cashIn = t?._sum.amountIn ?? 0;
              const cashOut = t?._sum.amountOut ?? 0;
              const balance = Math.round((cashIn - cashOut) * 100) / 100;
              return (
                <tr key={b.id} className="border-t border-neutral-100">
                  <td className="px-3 py-3">
                    <Link href={`/admin/cash-books/${b.id}`} className="font-semibold text-primary underline">{b.name}</Link>
                  </td>
                  <td className="px-3 py-3 text-right">{(t?._count ?? 0).toLocaleString()}</td>
                  <td className="px-3 py-3 text-right text-green-700">{formatRs(cashIn)}</td>
                  <td className="px-3 py-3 text-right text-red-700">{formatRs(cashOut)}</td>
                  <td className={`px-3 py-3 text-right font-semibold ${balance < 0 ? "text-red-700" : ""}`}>{formatRs(balance)}</td>
                  <td className="px-3 py-3 text-neutral-500">{t?._max.date?.toISOString().slice(0, 10) ?? "—"}</td>
                </tr>
              );
            })}
            {books.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-neutral-400">No cash books yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
