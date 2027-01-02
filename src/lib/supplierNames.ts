// Who a payment went to, read from what was written on the Cash Book entry. Used when "Paid to" is left empty, so the
// supplier ledger stays linked to the Cash Book without anything being typed twice. Only names the remark really gives:
// anything else stays unnamed.

// Money moved to another book or person's account, or a mistake entry: not a payment to a supplier.
const NOT_A_SUPPLIER = /wrong ent|transfer(red)? to (agri|phase|abid)|send to abid|added to charlie phase|agri expen[cs]e book|for agri expen|^(\[[^\]]*\] )?(supp?li?e?ments? cargo|cargo charges)/i;

// First match wins.
const RULES: [RegExp, string][] = [
  [/suncrop/i, "Suncrop Wanda"],
  [/adam\b.*wanda|adam wanda|wanda.*\badam\b/i, "Adam Wanda"],
  [/wanda quality|dr\.? bilal/i, "Dr Bilal"],
  // the feed itself, not its carriage or a bucket that happens to mention it
  [/wanda (payment|purchase|supplier|stock)|(paid|payment).*wanda/i, "Wanda supplier (not named)"],
  [/supp?li?e?ment|suppliment|supliment/i, "Supplement supplier"],
  [/abdur rasheed/i, "Abdur Rasheed"],
  [/fay+az/i, "Fayyaz Khan"],
  [/m\. ?hussain/i, "M. Hussain"],
  [/s(a)?ilage (purchase|payment|amount)|silage purchased|sailage supplier/i, "Silage supplier"],
  [/\b(tori|turi)\b.*purchase|purchase.*\b(tori|turi)\b|wheat straw purchase/i, "Wheat straw supplier"],
  [/dr\.? ammar (salary|\d+ visit|visit)/i, "Dr Ammar"],
  [/masood khan/i, "Masood Khan"],
  [/\bmaaz\b.*solar|solar.*\bmaaz\b/i, "Maaz (solar pump)"],
  [/(to )?landlord|land lease/i, "Agri land landlord"],
];

export function supplierFromRemark(remark: string | null | undefined, category: string): string | null {
  const text = (remark ?? "").replace(/\s+/g, " ").trim();
  if (!text || NOT_A_SUPPLIER.test(text)) return null;
  const name = RULES.find(([pattern]) => pattern.test(text))?.[1] ?? null;
  // an employee's pay belongs to the salary ledger; the vet is paid as "salary" but is not on the staff list
  if (/salary/i.test(category) && name !== "Dr Ammar") return null;
  if (/^(loan|investment|correction|cash sale)/i.test(category)) return null;
  if (name === null && /^agri land lease$/i.test(category)) return "Agri land landlord";
  return name;
}
