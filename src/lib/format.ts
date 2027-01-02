export function formatRs(amount: number): string {
  return `Rs ${Math.round(amount).toLocaleString("en-PK")}`;
}

export function formatPct(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})/;

/** Dates are shown DD/MM/YYYY everywhere. A Date here is a calendar day (stored at UTC midnight); a string is YYYY-MM-DD. */
export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const key = value instanceof Date ? value.toISOString() : value;
  const m = DATE_KEY.exec(key);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : key;
}

/** A moment rather than a calendar day, on the farm's clock: DD/MM/YYYY HH:mm. */
export function formatDateTime(value: Date | string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const p = (type: string) => parts.find((x) => x.type === type)?.value ?? "";
  return `${p("day")}/${p("month")}/${p("year")} ${p("hour")}:${p("minute")}`;
}

/** For text already written with YYYY-MM-DD in it: stored findings and summaries, generated sentences. */
export const datesAsDMY = (text: string): string => text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");

/** "2027-01" as "January 2027". */
export const formatMonth = (month: string): string => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
