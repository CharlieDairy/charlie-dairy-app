import Link from "next/link";
import { selectionQuery, ytdMonth, type PnlSelection } from "@/lib/reports/pnlPeriod";

// The one period selector of the finance reports (Profit and Loss, Cash Flow, Expense Breakdown): a year, or all years,
// then the whole year, year to date, or one month. The choice is in the address (?year=&month=&range=), so the report
// tabs carry it from one report to the next.

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Pill({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to}
      className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs ${active ? "bg-primary text-white border-primary" : "border-border text-text-muted hover:bg-primary-light"}`}
    >
      {children}
    </Link>
  );
}

export default function YearMonthBar({
  selection,
  years,
  haveData,
  today,
}: {
  selection: PnlSelection;
  years: number[];
  /** "YYYY-MM" months that have something recorded; the others are shown faded. */
  haveData: ReadonlySet<string>;
  today: string;
}) {
  const { year } = selection;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-white p-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <span className="hidden md:inline text-xs font-semibold text-text-muted w-12 shrink-0">YEAR</span>
        <Pill to={selectionQuery({ range: "all", year: null, month: null })} active={selection.range === "all"}>All years</Pill>
        {years.map((y) => (
          <Pill key={y} to={selectionQuery({ range: "whole", year: y, month: null })} active={year === y}>{y}</Pill>
        ))}
      </div>
      {year !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden md:inline text-xs font-semibold text-text-muted w-12 shrink-0">WITHIN</span>
          <Pill to={selectionQuery({ range: "whole", year, month: null })} active={selection.range === "whole"}>Whole year</Pill>
          <Pill to={selectionQuery({ range: "ytd", year, month: null })} active={selection.range === "ytd"}>Year to date (Jan–{MONTH_SHORT[ytdMonth(today) - 1]})</Pill>
          {MONTH_SHORT.map((m, i) => (
            <Pill key={m} to={selectionQuery({ range: "month", year, month: i + 1 })} active={selection.range === "month" && selection.month === i + 1}>
              <span className={haveData.has(`${year}-${String(i + 1).padStart(2, "0")}`) ? "" : "opacity-40"}>{m}</span>
            </Pill>
          ))}
        </div>
      )}
    </div>
  );
}
