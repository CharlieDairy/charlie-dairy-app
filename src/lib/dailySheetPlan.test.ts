import { test } from "node:test";
import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import { ValidationError } from "@/lib/errors";
import { findStockBreach, type StockTx } from "@/lib/feedStock";
import { planDailySheet, runSheetWrites, type SheetDb, type SheetWrite } from "@/lib/dailySheetPlan";

const date = new Date("2026-12-20T00:00:00.000Z");

type Saved = {
  milking?: { id: string; cowId: string; shift: string; litres: number }[];
  stock?: StockTx[];
};

// A stand-in database: reads return what each test sets up, writes just describe themselves.
function fakeDb(saved: Saved = {}): SheetDb {
  const op = (model: string, kind: string) => (args: unknown) => ({ model, kind, args }) as never;
  const table = (model: string, rows: unknown[]) => ({
    findMany: async () => rows,
    findUnique: async () => null,
    create: op(model, "create"),
    update: op(model, "update"),
    upsert: op(model, "upsert"),
  });
  return {
    cow: table("cow", [
      { id: "c1", tag: "55", status: "LACTATING" },
      { id: "c2", tag: "57", status: "SOLD" },
    ]),
    milkingRecord: {
      ...table("milkingRecord", []),
      findMany: async (a: { where: { cowId: unknown } }) => (a.where.cowId === null ? [] : (saved.milking ?? [])),
    },
    customer: table("customer", [
      { id: "s1", name: "Shop", agreedRate: 200, active: true },
      { id: "s2", name: "New buyer", agreedRate: null, active: true },
    ]),
    milkSale: table("milkSale", []),
    milkUsageRecord: table("milkUsageRecord", []),
    feedItem: table("feedItem", [{ id: "f1", name: "Silage", unit: "maund" }]),
    feedTransaction: table("feedTransaction", []),
    dailyNote: table("dailyNote", []),
  } as unknown as SheetDb;
}

function plan(fields: Record<string, string>, opts: { saved?: Saved; isAdmin?: boolean } = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return planDailySheet(fd, {
    date,
    userName: "Manager",
    isAdmin: opts.isAdmin ?? false,
    canFeed: true,
    db: fakeDb(opts.saved),
    checkStock: async (_name, change) => {
      const before = opts.saved?.stock ?? [];
      if (findStockBreach(before, change(before))) throw new ValidationError("Not enough Silage in stock. Nothing was saved.");
    },
  });
}

const savedFields = (writes: SheetWrite[]) => writes.flatMap((w) => w.fields).sort();
const refused = (issues: { fields: string[] }[]) => issues.flatMap((i) => i.fields).sort();

test("a wrong figure is reported by name and the rest of the sheet is still saved", async () => {
  const p = await plan({ m_c1_M: "12..5", m_c1_A: "250", m_c1_E: "4,5", sale_s1: "10", use_CALF_USE: "2", note: "AI of tag 55" });
  assert.deepEqual(savedFields(p.writes), ["m_c1_E", "note", "sale_s1", "use_CALF_USE"]);
  assert.deepEqual(refused(p.issues), ["m_c1_A", "m_c1_M"]);
  assert.match(p.issues[0].label, /Tag 55/);
});

test("a sold animal and a customer without a rate do not block the others", async () => {
  const p = await plan({ m_c1_M: "6", m_c2_M: "5", sale_s1: "10", sale_s2: "3" });
  assert.deepEqual(savedFields(p.writes), ["m_c1_M", "sale_s1"]);
  assert.deepEqual(refused(p.issues), ["m_c2_M", "sale_s2"]);
});

test("a manager cannot change a saved figure, but the empty boxes are filled", async () => {
  const saved = { milking: [{ id: "r1", cowId: "c1", shift: "MORNING", litres: 6 }] };
  const p = await plan({ m_c1_M: "7", m_c1_E: "4" }, { saved });
  assert.deepEqual(savedFields(p.writes), ["m_c1_E"]);
  assert.match(p.issues[0].reason, /already saved as 6/);

  const admin = await plan({ m_c1_M: "7", m_c1_E: "4" }, { saved, isAdmin: true });
  assert.equal(admin.issues.length, 0);
  assert.equal(admin.writes.reduce((n, w) => n + w.changed, 0), 1);
});

test("feed received without its rate is held back on its own", async () => {
  const p = await plan({ m_c1_M: "6", in_f1: "100" });
  assert.deepEqual(savedFields(p.writes), ["m_c1_M"]);
  assert.deepEqual(refused(p.issues), ["in_f1", "inrate_f1"]);
});

test("feed used beyond the stock is held back while the receipt is saved", async () => {
  const p = await plan({ in_f1: "10", inrate_f1: "500", out_f1: "40" });
  assert.deepEqual(savedFields(p.writes), ["in_f1", "inrate_f1"]);
  assert.deepEqual(refused(p.issues), ["out_f1"]);
  assert.doesNotMatch(p.issues[0].reason, /Nothing was saved/);
});

test("feed used and received together is saved when the stock covers it", async () => {
  const p = await plan({ in_f1: "100", inrate_f1: "500", out_f1: "40" });
  assert.equal(p.issues.length, 0);
  assert.equal(p.writes.length, 1);
  assert.equal(p.writes[0].created, 2);
});

test("an empty sheet plans nothing", async () => {
  const p = await plan({ m_c1_M: "", sale_s1: "", note: "  " });
  assert.equal(p.writes.length + p.issues.length + p.same, 0);
});

test("if the database refuses the batch, each entry is saved on its own", async () => {
  const write = (label: string): SheetWrite => ({ fields: [label], label, created: 1, changed: 0, ops: () => [label as unknown as Prisma.PrismaPromise<unknown>] });
  const calls: number[] = [];
  const { saved, failed } = await runSheetWrites([write("a"), write("b"), write("c")], async (ops) => {
    calls.push(ops.length);
    if ((ops as unknown as string[]).includes("b")) throw new Error("duplicate");
  });
  assert.deepEqual(saved.map((w) => w.label), ["a", "c"]);
  assert.deepEqual(failed.map((f) => f.label), ["b"]);
  assert.deepEqual(calls, [3, 1, 1, 1]);
});
