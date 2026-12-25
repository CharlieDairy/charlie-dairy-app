"use client";

import { useRef, useState } from "react";
import EventDate from "@/components/EventDate";
import { useKeptForm } from "@/components/useKeptForm";
import { EXPENSE_KINDS, EXPENSE_LABEL, PAID, RECEIVED, VET_KINDS, VET_LABEL, type MoneyPurpose } from "@/lib/money";
import { submitMoney, type FormState } from "./actions";

type Props = {
  customers: string[];
  employees: { id: string; name: string; monthlySalary: number | null }[];
  feeds: { name: string; unit: string }[];
  bills: { id: string; supplier: string; date: string; description: string | null; left: number }[];
  deliveries: { id: string; date: string; feedType: string; quantity: number; rate: number | null }[];
  medicines: { id: string; name: string; unit: string | null }[];
  suppliers: string[];
  tags: string[];
  /** a bill chosen on the Bills to Pay page */
  startBill?: string;
  /** only the Admin records money from or to a partner */
  partners?: boolean;
};

const BOX = "border border-neutral-300 rounded-md px-3 py-2 text-base w-full";
const chip = (on: boolean) =>
  `rounded-md border px-3 py-2 text-sm font-medium ${on ? "border-green-700 bg-green-700 text-white" : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100"}`;
const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-neutral-700">{label}</label>
      {children}
    </div>
  );
}

export default function MoneyForm({ customers, employees, feeds, bills, deliveries, medicines, suppliers, tags, startBill, partners = false }: Props) {
  const [direction, setDirection] = useState<"IN" | "OUT">(startBill ? "OUT" : "IN");
  const [purpose, setPurpose] = useState<MoneyPurpose | null>(startBill ? "bill" : null);
  const [later, setLater] = useState(false);
  const [delivery, setDelivery] = useState("");
  const [vetKind, setVetKind] = useState<(typeof VET_KINDS)[number]>("ai");
  const [state, onSubmit, isPending] = useKeptForm<FormState>(submitMoney, undefined);
  const amountRef = useRef<HTMLInputElement>(null);

  const fill = (n: number | null | undefined) => {
    if (amountRef.current && n) amountRef.current.value = String(Math.round(n));
  };
  const choose = (p: MoneyPurpose) => {
    setPurpose(p);
    setLater(false);
    setDelivery("");
    setVetKind("ai");
  };
  const canPayLater = purpose === "feed" || purpose === "vet" || purpose === "expense";
  const picked = purpose === "feed" ? deliveries.find((d) => d.id === delivery) : undefined;
  const startLeft = bills.find((b) => b.id === startBill)?.left;

  return (
    <form
      method="post"
      onSubmit={onSubmit}
      onReset={() => {
        setLater(false);
        setDelivery("");
        setVetKind("ai");
      }}
      className="flex flex-col gap-4 bg-white border border-neutral-200 rounded-lg p-4"
    >
      <input type="hidden" name="purpose" value={purpose ?? ""} />
      <div className="grid grid-cols-2 gap-2">
        {(["IN", "OUT"] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={direction === d}
            onClick={() => {
              setDirection(d);
              setPurpose(null);
              setLater(false);
            }}
            className={`rounded-md border py-3 text-base font-semibold ${direction !== d ? "border-neutral-300 text-neutral-600" : d === "IN" ? "border-green-700 bg-green-700 text-white" : "border-red-600 bg-red-600 text-white"}`}
          >
            {d === "IN" ? "Money received" : "Money paid"}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-neutral-700">What for?</span>
        <div className="flex flex-wrap gap-2">
          {(direction === "IN" ? RECEIVED : PAID).filter((p) => partners || (p.key !== "partnerIn" && p.key !== "partnerOut")).map((p) => (
            <button key={p.key} type="button" aria-pressed={purpose === p.key} onClick={() => choose(p.key)} className={chip(purpose === p.key)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {purpose && (
        <>
          {/* what differs by purpose; keyed so nothing typed for one carries into another */}
          <div key={purpose} className="flex flex-col gap-4">
            {purpose === "milk" && (
              <Field id="customer" label="Which customer?">
                <select id="customer" name="customer" required defaultValue="" className={`${BOX} bg-white`}>
                  <option value="">Select a customer…</option>
                  {customers.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            )}

            {purpose === "animal" && (
              <>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2"><input type="radio" name="animalKind" value="cow" defaultChecked /> Cow or heifer</label>
                  <label className="flex items-center gap-2"><input type="radio" name="animalKind" value="calf" /> Calf</label>
                </div>
                <Field id="tags" label="Tag numbers (e.g. 47, 50)">
                  <input id="tags" name="tags" list="tag-options" className={BOX} />
                </Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="markSold" defaultChecked /> Also mark these animals as sold</label>
                <Field id="party" label="Buyer (optional)"><input id="party" name="party" className={BOX} /></Field>
              </>
            )}

            {(purpose === "partnerIn" || purpose === "partnerOut") && (
              <Field id="party" label="Partner"><input id="party" name="party" required className={BOX} /></Field>
            )}

            {purpose === "otherIn" && <Field id="party" label="From (optional)"><input id="party" name="party" className={BOX} /></Field>}

            {purpose === "feed" && (
              <>
                <Field id="delivery" label="Which delivery?">
                  <select
                    id="delivery"
                    name="delivery"
                    required
                    value={delivery}
                    onChange={(e) => {
                      setDelivery(e.target.value);
                      const d = deliveries.find((x) => x.id === e.target.value);
                      if (d?.rate) fill(d.quantity * d.rate);
                    }}
                    className={`${BOX} bg-white`}
                  >
                    <option value="">Choose…</option>
                    <option value="new">A new delivery: add it to stock</option>
                    {deliveries.length > 0 && (
                      <optgroup label="Already in stock (do not add again)">
                        {deliveries.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.date} · {d.feedType} · {d.quantity.toLocaleString("en-PK")} {feeds.find((f) => f.name === d.feedType)?.unit}{d.rate ? ` · ${rs(d.quantity * d.rate)}` : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </Field>
                {delivery === "new" && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <Field id="feedType" label="Feed">
                        <select id="feedType" name="feedType" required defaultValue="" className={`${BOX} bg-white`}>
                          <option value="">Choose…</option>
                          {feeds.map((f) => <option key={f.name} value={f.name}>{f.name} ({f.unit})</option>)}
                        </select>
                      </Field>
                      <Field id="quantity" label="Quantity received">
                        <input id="quantity" name="quantity" type="number" step="0.01" min="0" required className={BOX} />
                      </Field>
                    </div>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="second" /> This is a second delivery of the same quantity</label>
                  </>
                )}
                {picked && !picked.rate && <p className="text-xs text-neutral-500">This delivery has no price yet: it takes it from the amount below.</p>}
                <Field id="party" label={later ? "Supplier" : "Supplier (optional)"}><input id="party" name="party" list="supplier-options" required={later} className={BOX} /></Field>
              </>
            )}

            {purpose === "salary" && (
              <>
                <Field id="employeeId" label="Employee">
                  <select
                    id="employeeId"
                    name="employeeId"
                    required
                    defaultValue=""
                    onChange={(e) => fill(employees.find((x) => x.id === e.target.value)?.monthlySalary)}
                    className={`${BOX} bg-white`}
                  >
                    <option value="">Select an employee…</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.name}{e.monthlySalary ? ` (${rs(e.monthlySalary)} a month)` : ""}</option>)}
                  </select>
                </Field>
                <Field id="forMonth" label="For month (optional)"><input id="forMonth" name="forMonth" type="month" className={BOX} /></Field>
              </>
            )}

            {purpose === "vet" && (
              <>
                <div className="flex flex-wrap gap-4">
                  {VET_KINDS.map((k) => (
                    <label key={k} className="flex items-center gap-2">
                      <input type="radio" name="vetKind" value={k} checked={vetKind === k} onChange={() => setVetKind(k)} /> {VET_LABEL[k]}
                    </label>
                  ))}
                </div>
                <Field id="tags" label="For which animal? (tag numbers, optional)"><input id="tags" name="tags" list="tag-options" className={BOX} /></Field>
                {(vetKind === "medicine" || vetKind === "vaccine") && medicines.length > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    <Field id="medicineDefId" label="Add to medicine stock">
                      <select id="medicineDefId" name="medicineDefId" defaultValue="" className={`${BOX} bg-white`}>
                        <option value="">No</option>
                        {medicines.map((m) => <option key={m.id} value={m.id}>{m.name}{m.unit ? ` (${m.unit})` : ""}</option>)}
                      </select>
                    </Field>
                    <Field id="medicineQty" label="Quantity (if added)"><input id="medicineQty" name="medicineQty" type="number" step="0.01" min="0" className={BOX} /></Field>
                  </div>
                )}
                <Field id="party" label={later ? "Who is owed?" : "Paid to (optional)"}><input id="party" name="party" list="supplier-options" required={later} className={BOX} /></Field>
              </>
            )}

            {purpose === "expense" && (
              <>
                <Field id="expenseKind" label="Kind of cost">
                  <select id="expenseKind" name="expenseKind" defaultValue="general" className={`${BOX} bg-white`}>
                    {EXPENSE_KINDS.map((k) => <option key={k} value={k}>{EXPENSE_LABEL[k]}</option>)}
                  </select>
                </Field>
                <Field id="description" label="What was it for?"><input id="description" name="description" required className={BOX} /></Field>
                <Field id="party" label={later ? "Who is owed?" : "Paid to (optional)"}><input id="party" name="party" list="supplier-options" required={later} className={BOX} /></Field>
              </>
            )}

            {purpose === "bill" &&
              (bills.length === 0 ? (
                <p className="text-sm text-neutral-600">No bill is waiting to be paid.</p>
              ) : (
                <Field id="billId" label="Which bill?">
                  <select id="billId" name="billId" required defaultValue={startBill ?? ""} onChange={(e) => fill(bills.find((b) => b.id === e.target.value)?.left)} className={`${BOX} bg-white`}>
                    <option value="">Choose…</option>
                    {bills.map((b) => <option key={b.id} value={b.id}>{b.supplier} · {rs(b.left)} · {b.date}{b.description ? ` · ${b.description}` : ""}</option>)}
                  </select>
                </Field>
              ))}
          </div>

          <EventDate />
          <Field id="amount" label="Amount (Rs)">
            <input ref={amountRef} id="amount" name="amount" type="number" step="0.01" min="0" required defaultValue={startLeft ? Math.round(startLeft) : ""} className={BOX} />
          </Field>

          {canPayLater && (
            <div className="flex gap-4">
              <label className="flex items-center gap-2"><input type="radio" name="paid" value="now" checked={!later} onChange={() => setLater(false)} /> Paid now</label>
              <label className="flex items-center gap-2"><input type="radio" name="paid" value="later" checked={later} onChange={() => setLater(true)} /> Not paid yet</label>
            </div>
          )}
          {!(canPayLater && later) && (
            <div className="flex gap-4">
              <label className="flex items-center gap-2"><input type="radio" name="mode" value="CASH" defaultChecked /> Cash</label>
              <label className="flex items-center gap-2"><input type="radio" name="mode" value="BANK" /> Bank</label>
            </div>
          )}

          <Field id="note" label={purpose === "otherIn" ? "What was it for?" : "Note (optional)"}>
            {/* salary keeps its note in the payroll record, under its own name */}
            <input id="note" name={purpose === "salary" ? "notes" : "note"} required={purpose === "otherIn"} className={BOX} />
          </Field>
        </>
      )}

      {state && (
        <p className={`text-sm ${state.success ? "text-green-700" : "text-red-600"}`} role="status">{state.message}</p>
      )}
      {purpose && (
        <button type="submit" disabled={isPending} className={`text-white rounded-md py-3 font-semibold disabled:opacity-60 ${direction === "OUT" ? "bg-red-600 hover:bg-red-700" : "bg-green-700 hover:bg-green-800"}`}>
          {isPending ? "Saving…" : canPayLater && later ? "Save as unpaid bill" : "Save"}
        </button>
      )}

      <datalist id="tag-options">{tags.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id="supplier-options">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
    </form>
  );
}
