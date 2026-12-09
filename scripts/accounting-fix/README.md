# Receipts and revenue fix (9 Oct 2026)

One-off data steps behind the cash-basis accounting change (code: `src/lib/accounting/cashClass.ts`, `src/lib/reports/pnl.ts`).

- `cashbook_import.js` - added the 533 CashBook entries (Jan-Sep 2025, 19 Sep - 8 Oct 2026) the app was missing. Expects `cb_rows.json`
  (the CashBook export parsed to rows, 2025 onward). Marker: cash entries with `account = "CashBook 09-10-2026"`.
- `link_receipts.js` - attached a CustomerPayment to each of the 11 milk receipts since 1 Sep 2026 (no new cash rows).
  City Sale = the lump "Cash Recived milk sale dd to dd" receipts (they equal City's bill for the period); the rest by customer name in the remark.
- An "Opening Balance" cash entry of Rs -9,460 dated 2025-01-01 (CashBook balance at 31 Dec 2024) makes the app's cash equal the CashBook balance.

Backups taken before each step: `backups/full-backup-2026-10-09T12-04-15-363Z.json` (before the CashBook import).
Undo the receipt links by deleting CustomerPayment rows whose `enteredBy` is "Receipt linking (9 Oct 2026)".

## Second step (9 Oct 2026): 2024 petty cash + Meezan bank account
- `cashbook_2024_import.js` - added the 518 petty-cash entries for Mar-Dec 2024 (marker `account = "CashBook 09-10-2026 (2024)"`) and removed the temporary 1 Jan 2025 opening row.
- `bank_import.ts` - added the Meezan Bank Account book from 1 Mar 2024 to 31 Jul 2025 (150 entries + an opening bank balance of Rs 1,181,479;
  marker `account = "CashBook Meezan 09-10-2026"`, mode BANK) and marked the 15 petty-cash "Cash from Company" receipts that are the other side of a bank transfer as class TRANSFER.
  Source export: `Meezan Bank Account 09-10-2026@CashBook.csv` (CashBook > Reports > Excel Report).
- Backups: `full-backup-2026-10-09T12-28-58-980Z.json` (before 2024), `full-backup-2026-10-09T12-39-24-935Z.json` (before the bank book).

## Third step (20 Nov 2026): petty cash 13 Oct - 19 Nov 2026
- `cashbook_sync_2026_11.js "<CashBook csv>"` - compares the CashBook petty-cash export with the app (date + amounts) and lists what is missing; `--apply` writes it.
  Marker: cash entries with `account = "CashBook sync 20-11-2026"`. Re-runnable for a newer export: it only adds rows the app does not already have.
- 63 entries added (3 zero-amount rows skipped). The 10 milk receipts were attached to their customer's payment (milk is counted when billed, so a receipt
  without a payment would be counted twice). "Transfer to Agri Expense Book" (Rs 80,000) is class TRANSFER. The 31 Oct silage purchase (64,440 kg, Rs 931,400) was added to feed stock.
  Tags 133 and 140 were set to SOLD (the cash book records their sale). App cash now equals the CashBook closing balance (-65,374).
- Backup before: `backups/full-backup-2026-11-20T15-24-09-010Z.json`.

## Fourth step (20 Nov 2026): salary records from the cash book
- `salary_records_from_cashbook.js` - creates the Team module's SalaryPayment records from the salary entries already in the cash book
  (183 records: Hakeem 138, Abdul Basit 30, Taha 15). Each is linked to its own cash entry (`cashTransactionId`), so no cash row is added and
  no P&L, cash flow or balance sheet figure changes. "A.B" is read as Abdul Basit and "Haleem" as Hakeem. Left alone: the 2 Dr. Ammar salaries
  (not an employee) and the Rs 9,200 temporary wedding labour. Marker: `enteredBy = "Salary backfill (cash book, 20 Nov 2026)"`. Safe to re-run.
- Backup before: `backups/full-backup-2026-11-20T15-52-42-063Z.json`.

## Fifth step (9 Dec 2026): paper Daily Record Sheets, 1 Nov - 8 Dec
- The 38 sheet photos in `E:\Charlie\NOv` were read by hand and saved as `E:\Charlie\NOv\_transcription\sheets.jsonl` (one line per day: milk per animal as
  `[morning, noon, evening, total]`, sales and milk-use litres, the feed lines, the note).
- `nov_sheets_reconcile.js` compares them with the app (read-only). `nov_sheets_apply.js` adds what was missing (preview by default, `--apply` to write; then
  `npx tsx scripts/repost-feed-costs.ts --apply`). Marker: `enteredBy = "Sheet catch-up (9 Dec 2026)"`.
- Added: 140 feed-use rows (4 feeds, 2 and 4 Nov - 8 Dec), 9 Wenda receipts (114 bags, rates from the cash book payments), 11 daily notes, the 5 Nov insemination of tag 53,
  14 H.S vaccinations (24 Nov), the 3 Dec calving of tag 57 (calf has no tag yet), and 5 milk corrections (4 Nov tag 54, 14 Nov tags 60 and 61).
- Left alone on purpose: 26 Nov tag 51 (the sheet's total 14.9 does not match its milkings 8.9; app has 9.2 in the morning), Hafiz Muneeb 4 L on 6 Nov and 10 L on 22 Nov (on the sheet,
  not in the app, and the sheet does not add up), the 6 bags added on 15 Nov and taken off on 6 Dec (cancel out).
- Backup before: `backups/full-backup-2026-12-09T17-07-19-184Z.json`.

## Sixth step (9 Dec 2026): October 2026 paper sheets
- 29 sheets in `E:\Charlie\Oct` (1-23, 25-27, 29-31 Oct) were read by hand into `E:\Charlie\Oct\_transcription\sheets.jsonl`. **No sheets for 24 and 28 Oct.**
- `oct_sheets_reconcile.js` (read-only) and `oct_sheets_apply.js` (preview, then `--apply`; then `npx tsx scripts/repost-feed-costs.ts --apply`). Marker: `enteredBy = "Sheet catch-up (October, 9 Dec 2026)"`.
- Added: cow 59's 29 Oct milkings (17.8 L), milk sales and milk use for 30 and 31 Oct (City 31 Oct = 87 L + 107 L leftover of an earlier day), 11 feed-use rows (30 and 31 Oct, and 28 Oct from the stock figures on the 27 and 29 Oct sheets), 13 daily notes; City 29 Oct corrected from 110 to 122 L.
- Result for October: milk billed 503,935 -> 559,145, feed used 546,594 -> 600,482, production 4,922.1 -> 4,939.9 L. All seven inseminations written on the sheets were already in the app.
- Still open: City's payments for 21-31 Oct (Rs 207,860) leave 232 L (Rs 35,960) for 24 and 28 Oct; no per-day figures were invented.
- Backup before: `backups/full-backup-2026-12-09T17-39-29-668Z.json`.
