-- What a customer owed on 31 August 2026, before the app started billing. Not a sale: it only adds to what they owe.
ALTER TABLE "Customer" ADD COLUMN "openingBalance" DOUBLE PRECISION;
