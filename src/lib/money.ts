// The one money form, opened by Cash In and Cash Out in the Cash Book: what a payment can be for, and the Cash Register category each
// one is filed under. The categories are the ones already in the cash books, so the P&L counts them as before
// (see accounting/cashClass.ts).

export const MONEY_PURPOSES = ["milk", "animal", "partnerIn", "loanIn", "otherIn", "feed", "salary", "vet", "expense", "bill", "partnerOut", "loanOut"] as const;
export type MoneyPurpose = (typeof MONEY_PURPOSES)[number];

export const RECEIVED: { key: MoneyPurpose; label: string }[] = [
  { key: "milk", label: "Milk money" },
  { key: "animal", label: "Animal or calf sold" },
  { key: "partnerIn", label: "From a partner" },
  { key: "loanIn", label: "Loan from a partner" },
  { key: "otherIn", label: "Other" },
];

export const PAID: { key: MoneyPurpose; label: string }[] = [
  { key: "feed", label: "Feed or supplement" },
  { key: "salary", label: "Salary" },
  { key: "vet", label: "A.I., vet or medicine" },
  { key: "expense", label: "Other farm expense" },
  { key: "bill", label: "A bill we owe" },
  { key: "partnerOut", label: "To a partner" },
  { key: "loanOut", label: "Loan repaid to a partner" },
];

/** The choices that name a partner: for the Admin and the Partners only. */
export const PARTNER_PURPOSES: readonly MoneyPurpose[] = ["partnerIn", "partnerOut", "loanIn", "loanOut"];

export const PARTNER_CATEGORY = "Cash from Company";
export const LOAN_IN_CATEGORY = "Loan from partner";
export const LOAN_OUT_CATEGORY = "Loan repaid to partner";
export const OTHER_IN_CATEGORY = "Cash Recived Other"; // spelt as in the cash books
export const ANIMAL_SALE_CATEGORY = { cow: "Cash sale proceed for Cows", calf: "Cash sale proceed for Calves" } as const;

export const VET_CATEGORY = { ai: "A.I", medicine: "Opex Medical", vaccine: "Vaccination", doctor: "Opex Medical" } as const;
export const VET_KINDS = ["ai", "medicine", "vaccine", "doctor"] as const;
export const VET_LABEL: Record<(typeof VET_KINDS)[number], string> = { ai: "A.I.", medicine: "Medicine", vaccine: "Vaccine", doctor: "Vet fee" };

export const EXPENSE_CATEGORY = { general: "Opex", fuel: "Opex Fuel", advance: "Advance Salary", capital: "CAPEX" } as const;
export const EXPENSE_KINDS = ["general", "fuel", "advance", "capital"] as const;
export const EXPENSE_LABEL: Record<(typeof EXPENSE_KINDS)[number], string> = {
  general: "Farm running cost",
  fuel: "Fuel",
  advance: "Salary advance",
  capital: "Equipment or building",
};

const SUPPLEMENT = /suppl|mineral|\bcad\b|bypass|glucose|buffer|yeast|toxin|\bsalt\b|bicarb|molasses|sugar|glycol|cress/i;

/** Which cash-book category a feed purchase goes under: supplements are kept apart from the main feeds. */
export function feedCashCategory(name: string, category?: string | null): string {
  return SUPPLEMENT.test(`${name} ${category ?? ""}`) ? "Feed supliment" : "Opex Feed";
}

/** "47, 50 and T-3" -> ["47", "50", "T-3"]. */
export function parseTagList(text: string | null | undefined): string[] {
  const tags = (text ?? "")
    .split(/[,;&+\s]+/)
    .map((t) => t.trim().toUpperCase())
    .filter((t) => t && t !== "AND" && t !== "TAG" && t !== "TAGS");
  return [...new Set(tags)];
}

/** A remark the animal reports can read: "Calf sale · Tag 137, 140 · paid at the farm". */
export function moneyRemark(lead: string | null, tags: string[], note: string | null): string | null {
  const parts = [lead, tags.length ? `Tag ${tags.join(", ")}` : null, note].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** What is still owed on a bill after the payments linked to it (never below zero). */
export function billRemaining(amount: number, payments: { amountOut: number }[]): number {
  const left = amount - payments.reduce((n, p) => n + p.amountOut, 0);
  return left > 0.5 ? Math.round(left * 100) / 100 : 0;
}

/** The choice that must be used for a category, because it also updates another record. Null: file it by hand. */
export function ownChoice(category: string, direction: "IN" | "OUT"): string | null {
  const c = category.trim().toLowerCase();
  if (c === "cash from company") return direction === "IN" ? "From a partner" : "To a partner";
  if (c === LOAN_IN_CATEGORY.toLowerCase()) return "Loan from a partner";
  if (c === LOAN_OUT_CATEGORY.toLowerCase()) return "Loan repaid to a partner";
  if (direction === "IN") {
    if (c === "cash sale proceed for milk" || c === "milk sale payment") return "Milk money";
    return c === ANIMAL_SALE_CATEGORY.cow.toLowerCase() || c === ANIMAL_SALE_CATEGORY.calf.toLowerCase() ? "Animal or calf sold" : null;
  }
  if (c === "opex feed" || c === "feed supliment") return "Feed or supplement";
  return c === "opex salaries" ? "Salary" : null;
}
