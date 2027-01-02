import Link from "next/link";
import { getTeamOverview } from "@/lib/reports/team";
import { formatRs, formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getLiveUser, hasPermission } from "@/lib/access";
import { salaryOwed } from "@/lib/salaries";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import RecordActions from "@/components/RecordActions";
import { updateEmployee } from "./recordActions";
import StatCard from "@/components/StatCard";
import TrendStat from "@/components/TrendStat";
import EmployeeActiveToggle from "./EmployeeActiveToggle";
import SalaryLedger from "./SalaryLedger";

const CELL = "px-3 py-2 text-center";

export default async function TeamPage() {
  const [overview, employees, user] = await Promise.all([
    getTeamOverview(),
    prisma.employee.findMany({ orderBy: { name: "asc" }, include: { salaryPayments: { select: { amount: true, forMonth: true, date: true }, orderBy: { date: "asc" } } } }),
    getLiveUser(),
  ]);
  const canEdit = !!user && hasPermission(user, "team", "EDIT");
  const canAdd = !!user && hasPermission(user, "team", "CREATE");
  const today = farmDateKey();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Team</h1>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Total Employees" value={overview.totalEmployees.toString()} />
        <StatCard label="Active" value={overview.activeEmployees.toString()} />
        <TrendStat label="Salary Paid This Month" value={formatRs(overview.salaryPaidThisMonth.current)} comparison={overview.salaryPaidThisMonth} />
        <StatCard
          label="Attendance Rate (Month)"
          value={overview.attendanceRateThisMonth !== null ? `${overview.attendanceRateThisMonth.toFixed(0)}%` : "—"}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-neutral-900">Employees</h2>
          {canAdd && <Link href="/admin/team/add" className="link-btn link-btn-primary">+ Add Employee</Link>}
        </div>
        <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg">
          <table className="min-w-full text-sm">
            <thead className="bg-neutral-100">
              <tr>
                <th className={CELL}></th>
                {["Name", "Position", "Phone", "Joined", "Monthly salary", "Paid this year", "Unpaid", "Status", "Actions"].map((h) => <th key={h} className={CELL}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => {
                const paidThisYear = e.salaryPayments.filter((p) => p.date.toISOString().startsWith(today.slice(0, 4))).reduce((n, p) => n + p.amount, 0);
                const owed = e.active ? salaryOwed(e.monthlySalary ?? 0, e.salaryPayments, today.slice(0, 7)) : 0;
                return (
                  <tr key={e.id} className="border-t border-neutral-100">
                    <td className={CELL}>
                      {e.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={e.photoUrl} alt={e.name} className="w-8 h-8 object-cover rounded-full border border-neutral-200" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-neutral-100 border border-neutral-200" />
                      )}
                    </td>
                    <td className={`${CELL} font-medium`}>
                      <Link href={`/admin/team/${e.id}`} className="text-primary hover:underline">{e.name}</Link>
                    </td>
                    <td className={CELL}>{e.position ?? "—"}</td>
                    <td className={CELL}>{e.phone ?? "—"}</td>
                    <td className={`${CELL} whitespace-nowrap`}>{formatDate(e.joinDate)}</td>
                    <td className={`${CELL} whitespace-nowrap`}>{e.monthlySalary != null ? formatRs(e.monthlySalary) : "—"}</td>
                    <td className={`${CELL} whitespace-nowrap`}>{formatRs(paidThisYear)}</td>
                    <td className={`${CELL} whitespace-nowrap font-semibold ${owed ? "text-red-700" : ""}`}>{owed ? formatRs(owed) : "—"}</td>
                    <td className={CELL}>{e.active ? "Active" : "Inactive"}</td>
                    <td className={CELL}>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link href={`/admin/team/${e.id}`} className="link-btn whitespace-nowrap">Salary details</Link>
                        <RecordActions
                          id={e.id}
                          title={e.name}
                          canEdit={canEdit}
                          updateAction={updateEmployee}
                          fields={[
                            { name: "name", label: "Name", value: e.name, required: true },
                            { name: "position", label: "Position", value: e.position ?? "" },
                            { name: "phone", label: "Phone", value: e.phone ?? "" },
                            { name: "monthlySalary", label: "Monthly salary", type: "number", step: "1", value: e.monthlySalary == null ? "" : String(e.monthlySalary) },
                            { name: "joinDate", label: "Join date", type: "date", value: e.joinDate ? e.joinDate.toISOString().slice(0, 10) : "" },
                            { name: "notes", label: "Notes", type: "textarea", value: e.notes ?? "" },
                          ]}
                        />
                        <EmployeeActiveToggle id={e.id} active={e.active} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {employees.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-neutral-500">No employees added yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SalaryLedger />
    </div>
  );
}
