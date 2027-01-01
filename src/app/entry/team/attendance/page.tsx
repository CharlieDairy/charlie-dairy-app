import { prisma } from "@/lib/prisma";
import { farmDateKey } from "@/lib/reports/dashboardMetrics";
import AttendanceForm from "./AttendanceForm";

export default async function AttendanceEntryPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const asked = (await searchParams).date;
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : farmDateKey();
  const [employees, todayRecords] = await Promise.all([
    prisma.employee.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.attendanceRecord.findMany({ where: { date: new Date(`${date}T00:00:00.000Z`) } }),
  ]);
  const existing = new Map(todayRecords.map((r) => [r.employeeId, r.status]));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Attendance</h1>
      <p className="text-sm text-neutral-500">Choose the day, then mark who was present or absent.</p>
      <AttendanceForm key={date} date={date} employees={employees} existing={existing} />
    </div>
  );
}
