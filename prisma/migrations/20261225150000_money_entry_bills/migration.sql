-- Bills bought on credit, and the links from a payment or a bill to the feed delivery it is for. Additions only.
CREATE TABLE "PendingBill" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "supplier" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "enteredBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingBill_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PendingBill_date_idx" ON "PendingBill"("date");

ALTER TABLE "CashTransaction" ADD COLUMN "billId" TEXT;
CREATE INDEX "CashTransaction_billId_idx" ON "CashTransaction"("billId");
ALTER TABLE "CashTransaction" ADD CONSTRAINT "CashTransaction_billId_fkey" FOREIGN KEY ("billId") REFERENCES "PendingBill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FeedTransaction" ADD COLUMN "cashTransactionId" TEXT;
ALTER TABLE "FeedTransaction" ADD COLUMN "billId" TEXT;
CREATE INDEX "FeedTransaction_cashTransactionId_idx" ON "FeedTransaction"("cashTransactionId");
CREATE INDEX "FeedTransaction_billId_idx" ON "FeedTransaction"("billId");
ALTER TABLE "FeedTransaction" ADD CONSTRAINT "FeedTransaction_cashTransactionId_fkey" FOREIGN KEY ("cashTransactionId") REFERENCES "CashTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FeedTransaction" ADD CONSTRAINT "FeedTransaction_billId_fkey" FOREIGN KEY ("billId") REFERENCES "PendingBill"("id") ON DELETE SET NULL ON UPDATE CASCADE;
