"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission, runAction } from "@/lib/access";
import { ValidationError } from "@/lib/errors";
import { optText, reqDate, reqId, reqNum, reqText } from "@/lib/validate";
import { deleteOrRequest } from "@/lib/deletionApproval";

export type FormState = { success: boolean; message: string } | undefined;

export async function updateBill(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    await requirePermission("financial", "EDIT");
    const id = reqId(formData, "id", "Bill");
    const supplier = reqText(formData, "supplier", "Supplier", { max: 100 });
    const date = reqDate(formData, "date", "Date");
    const amount = reqNum(formData, "amount", "Amount", { positive: true });
    const description = optText(formData, "description", "Description", { max: 500 });

    const bill = await prisma.pendingBill.findUnique({ where: { id }, include: { payments: { select: { amountOut: true } } } });
    if (!bill) throw new ValidationError("That bill no longer exists. Refresh the page.");
    const paid = bill.payments.reduce((n, p) => n + p.amountOut, 0);
    if (amount < paid - 0.5) throw new ValidationError(`Rs ${Math.round(paid).toLocaleString("en-PK")} has already been paid, so the bill can't be less than that.`);

    await prisma.pendingBill.update({ where: { id }, data: { supplier, date, amount, description } });
    revalidatePath("/entry/bills");
    revalidatePath("/admin/reports/cash-register");
    revalidatePath("/admin/reports/balance-sheet");
    return { success: true, message: "Bill updated." };
  });
}

export async function deleteBill(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    const user = await requirePermission("financial", "DELETE");
    const id = reqId(formData, "id", "Bill");
    // The Admin deletes now; the farm manager sends a request the Admin must approve (lib/deletionApproval.ts).
    return deleteOrRequest(user, "BILL", id);
  });
}
