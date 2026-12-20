// Works out what a Daily Record Sheet save should do, judging every entry on its own: an entry with a problem is
// reported by name and left out, and everything else is still saved. No entry can block the rest of the day.
import type { Prisma } from "@prisma/client";
import type { prisma as appPrisma } from "@/lib/prisma";
import { ValidationError } from "@/lib/errors";
import { optNum, optText } from "@/lib/validate";
import { planNumbers, type Saved } from "@/lib/dailySheet";
import type { StockTx } from "@/lib/feedStock";

export type SheetDb = Pick<typeof appPrisma, "cow" | "milkingRecord" | "customer" | "milkSale" | "milkUsageRecord" | "feedItem" | "feedTransaction" | "dailyNote">;

/** An entry that was not saved: the boxes to mark, what it was, and why. */
export type SheetIssue = { fields: string[]; label: string; reason: string };

/** Changes that must be saved together (one milk box, or one feed's issue and receipt). */
export type SheetWrite = {
  fields: string[];
  label: string;
  ops: () => Prisma.PrismaPromise<unknown>[];
  created: number;
  changed: number;
  feed?: string;
};

export type SheetPlan = {
  writes: SheetWrite[];
  issues: SheetIssue[];
  /** entries already saved with the same figure */
  same: number;
  /** left alone because the day already has more than one saved row for them */
  ambiguous: string[];
};

type NumOpts = NonNullable<Parameters<typeof optNum>[3]>;

type Context = {
  date: Date;
  userName: string;
  isAdmin: boolean;
  canFeed: boolean;
  db: SheetDb;
  /** throws a ValidationError if the change would use feed that was never received */
  checkStock: (feedName: string, change: (before: StockTx[]) => StockTx[]) => Promise<void>;
};

// Field names on the sheet:  m_<cowId>_<M|A|E>  sale_<customerId>  use_<TYPE>  out_<feedItemId>  in_<feedItemId>  note
const SHIFT_BY_CODE = { M: "MORNING", A: "AFTERNOON", E: "EVENING" } as const;
const SHIFT_LABEL = { M: "morning", A: "noon", E: "evening" } as const;
type ShiftCode = keyof typeof SHIFT_BY_CODE;
const USE_TYPES = ["CALF_USE", "EMPLOYEE_USE", "FARM_USE"] as const;
type UseType = (typeof USE_TYPES)[number];
const USE_LABEL: Record<UseType, string> = { CALF_USE: "Calf milk", EMPLOYEE_USE: "Employee milk", FARM_USE: "Farm milk" };
const ID = /^[A-Za-z0-9_-]{1,64}$/;

const round2 = (n: number) => Math.round(n * 100) / 100;
const typed = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const lockedReason = (saved: number, value: number) =>
  `already saved as ${saved}, so your ${value} was not saved. To correct it use Edit in the register.`;

export async function planDailySheet(fd: FormData, ctx: Context): Promise<SheetPlan> {
  const { db, date, userName, isAdmin } = ctx;
  const plan: SheetPlan = { writes: [], issues: [], same: 0, ambiguous: [] };
  const filled = [...fd.keys()].filter((k) => typed(fd, k) !== "");
  const issue = (fields: string[], label: string, reason: string) => plan.issues.push({ fields, label, reason });

  /** Reads one box. A bad value is reported against that box only and the rest of the sheet carries on. */
  const read = (key: string, label: string, what: string, opts: NumOpts, alsoMark: string[] = []): number | null => {
    try {
      return optNum(fd, key, what, opts);
    } catch (e) {
      if (!(e instanceof ValidationError)) throw e;
      issue([key, ...alsoMark], label, `${e.message} You typed "${typed(fd, key).slice(0, 20)}".`);
      return null;
    }
  };

  // ---- milk by cow and shift -------------------------------------------------------------------------------
  const milkBoxes = filled.flatMap((k) => {
    const m = /^m_(.+)_([MAE])$/.exec(k);
    return m && ID.test(m[1]) ? [{ field: k, cowId: m[1], code: m[2] as ShiftCode }] : [];
  });
  if (milkBoxes.length > 0) {
    const cowIds = [...new Set(milkBoxes.map((b) => b.cowId))];
    const [cows, rows, groupRows] = await Promise.all([
      db.cow.findMany({ where: { id: { in: cowIds } }, select: { id: true, tag: true, status: true } }),
      db.milkingRecord.findMany({ where: { date, cowId: { in: cowIds } }, select: { id: true, cowId: true, shift: true, litres: true } }),
      db.milkingRecord.findMany({ where: { cowId: null, date }, select: { shift: true } }),
    ]);
    const cowById = new Map(cows.map((c) => [c.id, c] as const));
    const covered = new Set(groupRows.map((r) => r.shift));
    const saved = new Map<string, Saved[]>();
    for (const r of rows) {
      const key = `${r.cowId}|${r.shift}`;
      saved.set(key, [...(saved.get(key) ?? []), { id: r.id, value: r.litres }]);
    }

    for (const box of milkBoxes) {
      const cow = cowById.get(box.cowId);
      const shift = SHIFT_BY_CODE[box.code];
      const label = `Tag ${cow?.tag ?? "?"} ${SHIFT_LABEL[box.code]}`;
      const litres = read(box.field, label, "Milk litres", { min: 0, max: 200, decimalComma: true });
      if (litres === null) continue;
      const key = `${box.cowId}|${shift}`;
      const one = planNumbers(saved, new Map([[key, litres]]));
      plan.same += one.unchanged;
      if (one.ambiguous.length > 0) plan.ambiguous.push(`${label} milk`);
      if (one.create.length > 0) {
        if (!cow) issue([box.field], label, "this animal was not found. Refresh the page.");
        else if (cow.status === "SOLD" || cow.status === "DEAD") issue([box.field], label, `the animal is marked ${cow.status} and can't be milked.`);
        else if (covered.has(shift)) issue([box.field], label, "a herd/group total already covers this shift.");
        else {
          plan.writes.push({
            fields: [box.field],
            label,
            created: 1,
            changed: 0,
            ops: () => [db.milkingRecord.create({ data: { cowId: box.cowId, date, shift, litres, enteredBy: userName } })],
          });
        }
      }
      for (const u of one.update) {
        if (!isAdmin) issue([box.field], label, lockedReason(saved.get(key)![0].value, litres));
        else plan.writes.push({ fields: [box.field], label, created: 0, changed: 1, ops: () => [db.milkingRecord.update({ where: { id: u.id }, data: { litres } })] });
      }
    }
  }

  // ---- milk sold, by customer -------------------------------------------------------------------------------
  const saleBoxes = filled.flatMap((k) => {
    const m = /^sale_(.+)$/.exec(k);
    return m && ID.test(m[1]) ? [{ field: k, id: m[1] }] : [];
  });
  if (saleBoxes.length > 0) {
    const customers = await db.customer.findMany({ where: { id: { in: saleBoxes.map((b) => b.id) } }, select: { id: true, name: true, agreedRate: true, active: true } });
    const byId = new Map(customers.map((c) => [c.id, c] as const));
    const rows = await db.milkSale.findMany({ where: { date, buyer: { in: customers.map((c) => c.name) } } });
    const idByName = new Map(customers.map((c) => [c.name.toLowerCase(), c.id] as const));
    const saved = new Map<string, Saved[]>();
    for (const r of rows) {
      const key = idByName.get(r.buyer.toLowerCase()) ?? r.buyer;
      saved.set(key, [...(saved.get(key) ?? []), { id: r.id, value: r.litres }]);
    }

    for (const box of saleBoxes) {
      const customer = byId.get(box.id);
      const label = `${customer?.name ?? "A customer"} sale`;
      const litres = read(box.field, label, "Milk sold", { min: 0, max: 100_000, decimalComma: true });
      if (litres === null || litres <= 0) continue;
      if (!customer || !customer.active) {
        issue([box.field], label, "this customer is no longer active. Refresh the page.");
        continue;
      }
      if (customer.agreedRate === null) {
        issue([box.field], label, "no agreed rate is set. Set it on the Customers page first.");
        continue;
      }
      const agreed = customer.agreedRate;
      const one = planNumbers(saved, new Map([[box.id, litres]]));
      plan.same += one.unchanged;
      if (one.ambiguous.length > 0) plan.ambiguous.push(label);
      if (one.create.length > 0) {
        plan.writes.push({
          fields: [box.field],
          label,
          created: 1,
          changed: 0,
          ops: () => [db.milkSale.create({ data: { date, buyer: customer.name, litres, rate: agreed, amount: round2(agreed * litres), enteredBy: userName } })],
        });
      }
      for (const u of one.update) {
        if (!isAdmin) {
          issue([box.field], label, lockedReason(saved.get(box.id)![0].value, litres));
          continue;
        }
        const rate = rows.find((r) => r.id === u.id)?.rate ?? agreed; // keep the rate the sale was made at
        plan.writes.push({ fields: [box.field], label, created: 0, changed: 1, ops: () => [db.milkSale.update({ where: { id: u.id }, data: { litres, amount: round2(rate * litres) } })] });
      }
    }
  }

  // ---- milk used on the farm ---------------------------------------------------------------------------------
  const useBoxes = USE_TYPES.filter((t) => typed(fd, `use_${t}`) !== "");
  if (useBoxes.length > 0) {
    const rows = await db.milkUsageRecord.findMany({ where: { date, type: { in: [...useBoxes] } } });
    const saved = new Map<string, Saved[]>();
    for (const r of rows) saved.set(r.type, [...(saved.get(r.type) ?? []), { id: r.id, value: r.litres }]);
    for (const type of useBoxes) {
      const field = `use_${type}`;
      const label = USE_LABEL[type];
      const litres = read(field, label, "Milk used", { min: 0, max: 100_000, decimalComma: true });
      if (litres === null || litres <= 0) continue;
      const one = planNumbers(saved, new Map([[type, litres]]));
      plan.same += one.unchanged;
      if (one.ambiguous.length > 0) plan.ambiguous.push(label);
      if (one.create.length > 0) {
        plan.writes.push({ fields: [field], label, created: 1, changed: 0, ops: () => [db.milkUsageRecord.create({ data: { date, type, litres, enteredBy: userName } })] });
      }
      for (const u of one.update) {
        if (!isAdmin) issue([field], label, lockedReason(saved.get(type)![0].value, litres));
        else plan.writes.push({ fields: [field], label, created: 0, changed: 1, ops: () => [db.milkUsageRecord.update({ where: { id: u.id }, data: { litres } })] });
      }
    }
  }

  // ---- feed issued and received ------------------------------------------------------------------------------
  const feedBoxes = filled.flatMap((k) => {
    const m = /^(out|in)_(.+)$/.exec(k);
    return m && ID.test(m[2]) ? [{ field: k, id: m[2], direction: m[1].toUpperCase() as "IN" | "OUT" }] : [];
  });
  if (feedBoxes.length > 0 && !ctx.canFeed) {
    issue(feedBoxes.map((b) => b.field), "Feed", "your account can't record feed. Clear the feed boxes or ask the Admin.");
  } else if (feedBoxes.length > 0) {
    const itemIds = [...new Set(feedBoxes.map((b) => b.id))];
    const items = await db.feedItem.findMany({ where: { id: { in: itemIds }, active: true }, select: { id: true, name: true, unit: true } });
    const rows = await db.feedTransaction.findMany({ where: { date, feedType: { in: items.map((i) => i.name) } } });

    for (const id of itemIds) {
      const item = items.find((i) => i.id === id);
      const boxes = feedBoxes.filter((b) => b.id === id);
      if (!item) {
        issue(boxes.map((b) => b.field), "A feed", "this feed is no longer active. Refresh the page.");
        continue;
      }
      type Part = { fields: string[]; label: string; direction: "IN" | "OUT"; quantity: number; rate?: number; updateId?: string };
      const parts: Part[] = [];
      for (const box of boxes) {
        const label = `${item.name} ${box.direction === "OUT" ? "used" : "received"}`;
        const quantity = read(box.field, label, "Feed quantity", { min: 0, max: 10_000_000 });
        if (quantity === null || quantity <= 0) continue;
        const existing = rows.filter((r) => r.feedType === item.name && r.direction === box.direction).map((r) => ({ id: r.id, value: r.quantity }));
        const one = planNumbers(new Map([[box.field, existing]]), new Map([[box.field, quantity]]));
        plan.same += one.unchanged;
        if (one.ambiguous.length > 0) plan.ambiguous.push(`${item.name} ${box.direction === "OUT" ? "issue" : "receipt"}`);
        for (const u of one.update) {
          if (!isAdmin) issue([box.field], label, lockedReason(existing[0].value, quantity));
          else parts.push({ fields: [box.field], label, direction: box.direction, quantity, updateId: u.id });
        }
        if (one.create.length === 0) continue;
        if (box.direction === "OUT") {
          // an issue gets no typed rate: its cost is taken from the oldest stock still on hand when the feed is re-costed
          parts.push({ fields: [box.field], label, direction: "OUT", quantity });
          continue;
        }
        // feed is costed first-in, first-out: a purchase is a layer of stock and needs its own rate
        const rateField = `inrate_${id}`;
        if (typed(fd, rateField) === "") {
          issue([box.field, rateField], label, `enter the rate you paid per ${item.unit}. Each purchase needs its rate.`);
          continue;
        }
        const rate = read(rateField, label, `${item.name} purchase rate`, { min: 0, max: 1_000_000 }, [box.field]);
        if (rate === null) continue;
        if (rate <= 0) issue([box.field, rateField], label, `enter the rate you paid per ${item.unit}. Each purchase needs its rate.`);
        else parts.push({ fields: [box.field, rateField], label, direction: "IN", quantity, rate });
      }
      if (parts.length === 0) continue;

      // No issue without stock. If both cannot be saved, keep whichever of the receipt or the issue is fine by itself.
      const stockProblem = async (chosen: Part[]): Promise<string | null> => {
        const edits = new Map(chosen.filter((p) => p.updateId).map((p) => [p.updateId!, p.quantity] as const));
        const adds: StockTx[] = chosen.filter((p) => !p.updateId).map((p) => ({ id: `new-${p.direction}`, date, direction: p.direction, quantity: p.quantity }));
        try {
          await ctx.checkStock(item.name, (was) => [...was.map((t) => (edits.has(t.id) ? { ...t, quantity: edits.get(t.id)! } : t)), ...adds]);
          return null;
        } catch (e) {
          if (!(e instanceof ValidationError)) throw e;
          return e.message.replace(/\s*Nothing was (saved|changed)\./, "");
        }
      };
      let good = parts;
      const problem = await stockProblem(parts);
      if (problem) {
        good = [];
        for (const direction of ["IN", "OUT"] as const) {
          const alone = parts.filter((p) => p.direction === direction);
          if (alone.length > 0 && alone.length < parts.length && !(await stockProblem(alone))) {
            good = alone;
            break;
          }
        }
        for (const p of parts.filter((p) => !good.includes(p))) issue(p.fields, p.label, problem);
      }
      if (good.length === 0) continue;
      plan.writes.push({
        fields: good.flatMap((p) => p.fields),
        label: good.map((p) => p.label).join(", "),
        feed: item.name,
        created: good.filter((p) => !p.updateId).length,
        changed: good.filter((p) => p.updateId).length,
        ops: () =>
          good.map((p) =>
            p.updateId
              ? db.feedTransaction.update({ where: { id: p.updateId }, data: { quantity: p.quantity } })
              : db.feedTransaction.create({ data: { date, feedType: item.name, direction: p.direction, quantity: p.quantity, rate: p.rate, enteredBy: userName } }),
          ),
      });
    }
  }

  // ---- the day's note ------------------------------------------------------------------------------------------
  if (typed(fd, "note") !== "") {
    try {
      const note = optText(fd, "note", "Note", { max: 1000 });
      if (note) {
        const savedNote = await db.dailyNote.findUnique({ where: { date }, select: { text: true } });
        if (savedNote?.text === note) {
          // already saved exactly like this: nothing to do
        } else if (savedNote && !isAdmin) {
          issue(["note"], "Note", "a note is already saved for this day, and only the Admin can change it.");
        } else {
          plan.writes.push({
            fields: ["note"],
            label: "Note",
            created: savedNote ? 0 : 1,
            changed: savedNote ? 1 : 0,
            ops: () => [db.dailyNote.upsert({ where: { date }, create: { date, text: note, enteredBy: userName }, update: { text: note } })],
          });
        }
      }
    } catch (e) {
      if (!(e instanceof ValidationError)) throw e;
      issue(["note"], "Note", e.message);
    }
  }

  return plan;
}

/**
 * Saves the planned changes: all at once, and if the database refuses that, one entry at a time so a single refused
 * entry does not take the others with it.
 */
export async function runSheetWrites(
  writes: SheetWrite[],
  transaction: (ops: Prisma.PrismaPromise<unknown>[]) => Promise<unknown>,
): Promise<{ saved: SheetWrite[]; failed: SheetIssue[] }> {
  if (writes.length === 0) return { saved: [], failed: [] };
  try {
    await transaction(writes.flatMap((w) => w.ops()));
    return { saved: writes, failed: [] };
  } catch (e) {
    console.error("[daily sheet] saving together failed, saving entry by entry", e);
  }
  const saved: SheetWrite[] = [];
  const failed: SheetIssue[] = [];
  for (const w of writes) {
    try {
      await transaction(w.ops());
      saved.push(w);
    } catch (e) {
      console.error(`[daily sheet] could not save ${w.label}`, e);
      failed.push({ fields: w.fields, label: w.label, reason: "the database did not accept it. Press Save again." });
    }
  }
  return { saved, failed };
}
