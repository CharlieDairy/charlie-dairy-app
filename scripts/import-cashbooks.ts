// Copy the owner's CashBook reports into the app's Cash Books.
//   npx tsx --env-file=.env scripts/import-cashbooks.ts "<folder>" "<date in the file names, 01-01-2027>" [--write]
// Without --write it only reads the files and checks every row's balance against CashBook's own.
// A book that already has entries is left alone.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";
import { inBalanceOrder, parseCashBookCsv, withBalances } from "../src/lib/cashBooks";

// in the order CashBook lists them
const BOOKS = [
  "PENDING EXP", "Charlie - daily petty cash", "City sale Milk", "MONTHLY MILK SALE - CREDIT", "Charlie -AGRI COSTING",
  "Charlie PHASE III - Cost", "ANIMAL SALE LEDGER", "Charlie PHASE III - FUNDS", "Meezan Bank Account",
];

async function main() {
  const [folder, stamp] = process.argv.slice(2);
  const write = process.argv.includes("--write");
  for (const [sortOrder, name] of BOOKS.entries()) {
    const rows = inBalanceOrder(parseCashBookCsv(readFileSync(join(folder, `${name} ${stamp}@CashBook.csv`), "utf8"))).map((r, i) => ({ ...r, seq: i + 1 }));
    const ours = withBalances(rows);
    const wrong = ours.filter((r, i) => Math.abs(r.balance - rows[i].balance) > 0.01 || r.seq !== i + 1).length;
    const totalIn = rows.reduce((n, r) => n + r.amountIn, 0), totalOut = rows.reduce((n, r) => n + r.amountOut, 0);
    console.log(`${name} | ${rows.length} entries | in ${Math.round(totalIn)} | out ${Math.round(totalOut)} | balance ${ours.at(-1)?.balance ?? 0} | CashBook ${rows.at(-1)?.balance ?? 0} | rows that differ ${wrong}`);
    if (!write) continue;
    const book = await prisma.cashBook.upsert({ where: { name }, create: { name, sortOrder }, update: {} });
    if (await prisma.cashBookEntry.count({ where: { bookId: book.id } })) {
      console.log("  already has entries, left alone");
      continue;
    }
    const data = rows.map(({ balance: _balance, ...r }) => ({ ...r, bookId: book.id }));
    for (let i = 0; i < data.length; i += 500) await prisma.cashBookEntry.createMany({ data: data.slice(i, i + 500) });
    const saved = await prisma.cashBookEntry.aggregate({ where: { bookId: book.id }, _count: true, _sum: { amountIn: true, amountOut: true } });
    console.log(`  saved ${saved._count} entries, balance ${Math.round(((saved._sum.amountIn ?? 0) - (saved._sum.amountOut ?? 0)) * 100) / 100}`);
  }
}
main().finally(() => prisma.$disconnect());
