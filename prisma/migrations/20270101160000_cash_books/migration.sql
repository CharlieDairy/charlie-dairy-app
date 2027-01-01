-- Copies of the owner's CashBook books. Kept apart from the accounts: nothing here feeds P&L or the Balance Sheet.
CREATE TABLE "CashBook" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CashBook_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CashBook_name_key" ON "CashBook"("name");

CREATE TABLE "CashBookEntry" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "seq" INTEGER NOT NULL,
    "remark" TEXT NOT NULL DEFAULT '',
    "party" TEXT,
    "category" TEXT,
    "mode" TEXT,
    "project" TEXT,
    "enteredBy" TEXT,
    "amountIn" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amountOut" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CashBookEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CashBookEntry_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "CashBook"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CashBookEntry_bookId_date_seq_idx" ON "CashBookEntry"("bookId", "date", "seq");
