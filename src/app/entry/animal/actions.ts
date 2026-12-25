"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission, runAction } from "@/lib/access";
import { ValidationError } from "@/lib/errors";
import { optText, reqDate, reqEnum, reqId } from "@/lib/validate";

export type FormState = { success: boolean; message: string } | undefined;

const OUTCOMES = ["SOLD", "DEAD"] as const;

/** Takes an animal off the farm: its status, and a movement line saying when and why. Money is entered in Cash Entry. */
export async function recordExit(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAction(async () => {
    const user = await requirePermission("herd", "EDIT");
    const cowId = reqId(formData, "cowId", "Animal");
    const outcome = reqEnum(formData, "outcome", "What happened", OUTCOMES);
    const date = reqDate(formData, "date", "Date");
    const notes = optText(formData, "notes", "Notes", { max: 500 });
    if (formData.get("confirm") !== "on") throw new ValidationError("Tick the box to confirm.");

    const cow = await prisma.cow.findUnique({ where: { id: cowId }, select: { tag: true } });
    if (!cow) throw new ValidationError("That animal no longer exists. Refresh the page.");

    // only an animal still on the farm changes, so a second press can't record it twice
    const changed = await prisma.cow.updateMany({
      where: { id: cowId, status: { notIn: [...OUTCOMES] } },
      data: { status: outcome, expectedCalving: null, dryDate: null },
    });
    if (changed.count === 0) throw new ValidationError(`Tag ${cow.tag} is already recorded as sold or dead.`);
    await prisma.cowMovement.create({
      data: { cowId, date, location: outcome === "SOLD" ? "Sold" : "Died", notes, enteredBy: user.name },
    });

    revalidatePath("/entry/animal");
    revalidatePath("/admin/cows");
    revalidatePath(`/admin/cows/${cowId}`);
    revalidatePath("/admin");
    return { success: true, message: `Tag ${cow.tag} recorded as ${outcome === "SOLD" ? "sold" : "died"}.` };
  });
}
