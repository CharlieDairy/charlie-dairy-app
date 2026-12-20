import { test } from "node:test";
import assert from "node:assert/strict";
import { noteTyped, splitDraft } from "@/lib/formDraft";
import { asNumber } from "@/lib/dailySheet";

test("typed figures are remembered, emptied or unchanged boxes are not", () => {
  let d = noteTyped({}, "m_c1_M", "4.5", "");
  d = noteTyped(d, "sale_s1", "10", "10");
  assert.deepEqual(Object.keys(d), ["m_c1_M"]);
  assert.deepEqual(noteTyped(d, "m_c1_M", "", ""), {});
});

test("only figures still waiting to be saved are put back", () => {
  const draft = {
    waiting: { value: "7", saved: "" },
    nowSaved: { value: "4.5", saved: "" },
    lockedOrGone: { value: "3", saved: "" },
  };
  const savedNow = (name: string) => ({ waiting: "", nowSaved: "4.5" })[name as "waiting" | "nowSaved"] ?? null;
  const { apply, keep } = splitDraft(draft, savedNow);
  assert.deepEqual(apply, { waiting: "7" });
  assert.deepEqual(Object.keys(keep), ["waiting"]);
});

test("totals read commas the way the save does", () => {
  assert.equal(asNumber("5,25"), 5.25);
  assert.equal(asNumber("1,000"), 1000);
  assert.equal(asNumber("12..5"), 0);
});
