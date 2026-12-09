// Fills in what the paper Daily Record Sheets (E:\Charlie\NOv, 1 Nov - 8 Dec 2026) show and the app is missing.
//   node scripts/accounting-fix/nov_sheets_apply.js            preview: the plan and a stock check, nothing is written
//   node scripts/accounting-fix/nov_sheets_apply.js --apply    write it (take a full backup first; then re-cost feed with
//                                                              npx tsx scripts/repost-feed-costs.ts --apply)
// Never deletes anything. Every row it adds is marked enteredBy "Sheet catch-up (9 Dec 2026)". Safe to re-run: it skips what exists.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const apply = process.argv.includes('--apply');
const WHO = 'Sheet catch-up (9 Dec 2026)';
const sheets = fs.readFileSync('E:/Charlie/NOv/_transcription/sheets.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l)).sort((a, b) => a.date.localeCompare(b.date));
const day = (s) => new Date(s + 'T00:00:00.000Z');
const dk = (d) => d.toISOString().slice(0, 10);
const FEEDS = { wenda: 'Wenda', silage: 'Silage', fodder: 'Fodder', turi: 'Turi' };

// "11.5-2.5=9+18=27": the first "-" is the feed used; "+" is stock received (listed separately below).
function usedOf(expr, key) {
  if (key === 'fodder') return Number(expr);
  for (const seg of String(expr).split('=').slice(0, -1)) for (const o of (seg.trim().match(/[+-]?[\d.]+/g) || []).slice(1)) if (Number(o) < 0) return -Number(o);
  return 0;
}

// Wenda received, from the sheet notes. Rates come from the cash book payments; where a delivery is not paid yet the supplier's usual rate is used.
// The 6 bags "added on 15 Nov by mistake" and taken off again on 6 Dec cancel out, so neither is entered.
const WENDA_IN = [
  { date: '2026-10-30', qty: 15, rate: 4134, note: 'Suncrop delivery 30-10-26, paid Rs 62,010 on 7 Nov (cash book). Missing from stock until the sheets were checked; the sheet stock of 1 Nov needs it.' },
  { date: '2026-11-04', qty: 18, rate: 4085, note: 'Adam Wanda 18 bags (sheet). Paid Rs 73,530 on 28 Nov.' },
  { date: '2026-11-08', qty: 10, rate: 4030, note: 'Suncrop Wanda 10 bags (sheet). Paid Rs 40,300 on 28 Nov.' },
  { date: '2026-11-22', qty: 18, rate: 4155, note: 'Adam Wanda 18 bags (sheet). Paid Rs 74,790 on 9 Dec.' },
  { date: '2026-11-22', qty: 10, rate: 4030, note: 'Suncrop Wanda 10 bags (sheet). Paid with the 28 Nov delivery, Rs 60,450 for 15 bags.' },
  { date: '2026-11-28', qty: 5, rate: 4030, note: 'Suncrop Wanda 5 bags (sheet). Paid Rs 60,450 on 2 Dec with the 22 Nov delivery.' },
  { date: '2026-12-02', qty: 12, rate: 4030, note: 'Suncrop Wanda 12 bags (sheet). Not paid yet: usual Suncrop rate used.' },
  { date: '2026-12-07', qty: 18, rate: 4155, note: 'Adam Wanda 18 bags (sheet). Not paid yet: last Adam rate used.' },
  { date: '2026-12-07', qty: 8, rate: 4030, note: 'Suncrop Wanda 8 bags (sheet). Not paid yet: usual Suncrop rate used.' },
];

// Milk figures where the sheet is clear and the app is wrong (the app value we expect to find is checked first).
const MILK_FIX = [
  { date: '2026-11-04', tag: '54', shift: 'MORNING', was: 3.6, now: 3.3 },
  { date: '2026-11-04', tag: '54', shift: 'AFTERNOON', was: 3.1, now: 3.6 },
  { date: '2026-11-04', tag: '54', shift: 'EVENING', was: 3.3, now: 2.4 },
  { date: '2026-11-14', tag: '61', shift: 'MORNING', was: 4.2, now: 3.2 }, // the 1.0 L of tag 60 was entered on tag 61
  { date: '2026-11-14', tag: '60', shift: 'MORNING', was: null, now: 1.0 },
];

const TAGS_HS = ['47', '48', '53', '107', '108', '110', '113', '115', '116', '119', '121', '124', '134', '135'];

(async () => {
  const p = new PrismaClient();
  const cows = await p.cow.findMany({ select: { id: true, tag: true, gender: true, status: true, lactationNumber: true } });
  const cowOf = new Map(cows.map((c) => [c.tag, c]));
  const need = (t) => { const c = cowOf.get(t); if (!c) throw new Error('animal ' + t + ' not found'); return c; };
  const plan = { milk: [], feedOut: [], feedIn: [], notes: [], ai: null, vacc: [], calving: null };

  // ---- milk
  for (const f of MILK_FIX) {
    const cow = need(f.tag);
    const cur = await p.milkingRecord.findUnique({ where: { cowId_date_shift: { cowId: cow.id, date: day(f.date), shift: f.shift } } });
    if (f.was === null) { if (!cur) plan.milk.push({ ...f, create: true, cowId: cow.id }); else if (Math.abs(cur.litres - f.now) > 0.001) console.log(`SKIP milk ${f.date} tag ${f.tag} ${f.shift}: exists with ${cur.litres}`); }
    else if (cur && Math.abs(cur.litres - f.was) < 0.001) plan.milk.push({ ...f, id: cur.id });
    else if (cur && Math.abs(cur.litres - f.now) < 0.001) { /* already fixed */ }
    else console.log(`SKIP milk ${f.date} tag ${f.tag} ${f.shift}: app has ${cur ? cur.litres : 'nothing'}, expected ${f.was}`);
  }

  // ---- feed used, per day per feed, where the app has no issue that day
  const existing = await p.feedTransaction.findMany({ where: { feedType: { in: Object.values(FEEDS) } }, select: { date: true, feedType: true, direction: true, quantity: true } });
  const has = new Set(existing.map((r) => `${dk(r.date)}|${r.feedType}|${r.direction}`));
  for (const s of sheets) for (const [key, name] of Object.entries(FEEDS)) {
    const used = usedOf(s.feed[key], key);
    if (used > 0 && !has.has(`${s.date}|${name}|OUT`)) plan.feedOut.push({ date: s.date, feedType: name, quantity: used });
  }
  for (const r of WENDA_IN) if (!existing.some((e) => e.feedType === 'Wenda' && e.direction === 'IN' && dk(e.date) === r.date && Math.abs(e.quantity - r.qty) < 0.001)) plan.feedIn.push({ date: r.date, feedType: 'Wenda', quantity: r.qty, rate: r.rate, notes: r.note });

  // ---- stock check: every feed, day by day, received before issued on the same day
  const moves = [...existing.map((e) => ({ ...e })), ...plan.feedOut.map((o) => ({ ...o, direction: 'OUT', date: day(o.date) })), ...plan.feedIn.map((i) => ({ ...i, direction: 'IN', date: day(i.date) }))];
  console.log('stock check (lowest stock from 30 Oct on, after the plan):');
  for (const name of Object.values(FEEDS)) {
    const list = moves.filter((m) => m.feedType === name).sort((a, b) => a.date - b.date || (a.direction === 'IN' ? -1 : 1));
    let bal = 0, min = Infinity, minDay = '';
    for (const m of list) { bal += (m.direction === 'IN' ? 1 : -1) * m.quantity; if (m.date >= day('2026-10-30') && bal < min) { min = bal; minDay = dk(m.date); } }
    console.log(`  ${name.padEnd(12)} lowest ${Math.round(min * 100) / 100} on ${minDay}, at the end ${Math.round(bal * 100) / 100}`);
  }

  // ---- notes
  const noteRows = await p.dailyNote.findMany({ select: { date: true } });
  const haveNote = new Set(noteRows.map((n) => dk(n.date)));
  for (const s of sheets) if (s.note && !haveNote.has(s.date)) plan.notes.push({ date: s.date, text: s.note.slice(0, 1000) });

  // ---- insemination of tag 53 on 5 Nov (the sheet and the cash book of 12 Nov both record it)
  const c53 = need('53');
  const ai5 = await p.insemination.findFirst({ where: { cowId: c53.id, date: day('2026-11-05') } });
  if (!ai5) plan.ai = { cowId: c53.id };

  // ---- H.S vaccination of 14 animals on 24 Nov
  const hs = await p.vaccineDef.findFirst({ where: { name: { startsWith: 'HS' } } });
  if (!hs) throw new Error('HS vaccine not found in the vaccine list');
  for (const t of TAGS_HS) {
    const c = need(t);
    const done = await p.vaccinationRecord.findFirst({ where: { cowId: c.id, date: day('2026-11-24'), vaccineName: hs.name } });
    if (!done) plan.vacc.push({ cowId: c.id, tag: t });
  }

  // ---- calving of tag 57 on 3 Dec (female calf, no tag given on the sheet)
  const c57 = need('57');
  const cal = await p.calving.findFirst({ where: { damId: c57.id, date: day('2026-12-03') } });
  if (!cal) plan.calving = { cowId: c57.id };

  console.log('PLAN:');
  console.log(`  milk records to fix/add: ${plan.milk.length}`, plan.milk.map((m) => `${m.date} tag ${m.tag} ${m.shift} ${m.was ?? 'none'} -> ${m.now}`).join('; '));
  console.log(`  feed used rows to add:   ${plan.feedOut.length} (${[...new Set(plan.feedOut.map((o) => o.date))].length} days)`);
  console.log(`  feed received rows:      ${plan.feedIn.length} (${plan.feedIn.reduce((n, i) => n + i.quantity, 0)} bags of Wenda)`);
  console.log(`  daily notes to add:      ${plan.notes.length} (${plan.notes.map((n) => n.date.slice(5)).join(', ')})`);
  console.log(`  insemination, tag 53:    ${plan.ai ? 'add 2026-11-05' : 'already there'}`);
  console.log(`  H.S vaccinations:        ${plan.vacc.length} of ${TAGS_HS.length} to add`);
  console.log(`  calving, tag 57:         ${plan.calving ? 'add 2026-12-03 (female calf, no tag yet)' : 'already there'}`);
  if (!apply) { console.log('Preview only. Take a backup, then add --apply.'); await p.$disconnect(); return; }

  // ---- write
  const ops = [];
  for (const m of plan.milk) ops.push(m.create ? p.milkingRecord.create({ data: { cowId: m.cowId, date: day(m.date), shift: m.shift, litres: m.now, enteredBy: WHO } }) : p.milkingRecord.update({ where: { id: m.id }, data: { litres: m.now } }));
  for (const o of plan.feedOut) ops.push(p.feedTransaction.create({ data: { date: day(o.date), feedType: o.feedType, direction: 'OUT', quantity: o.quantity, notes: 'From the Daily Record Sheet', enteredBy: WHO } }));
  for (const i of plan.feedIn) ops.push(p.feedTransaction.create({ data: { date: day(i.date), feedType: i.feedType, direction: 'IN', quantity: i.quantity, rate: i.rate, notes: i.notes, enteredBy: WHO } }));
  for (const n of plan.notes) ops.push(p.dailyNote.create({ data: { date: day(n.date), text: n.text, enteredBy: WHO } }));
  if (plan.ai) {
    const prior = await p.insemination.count({ where: { cowId: c53.id, date: { lt: day('2026-11-05') } } }); // service number as the app counts it
    ops.push(p.insemination.create({ data: { cowId: c53.id, date: day('2026-11-05'), method: 'AI', bullTag: 'Puget sound (S)', serviceNumber: prior + 1, notes: 'From the 5 Nov sheet. Semen Rs 8,000 + doctor fee Rs 1,000 are in the cash book (12 Nov).', enteredBy: WHO } }));
    const later = await p.insemination.findFirst({ where: { cowId: c53.id, date: day('2026-11-19') } });
    if (later && later.serviceNumber === prior + 1) ops.push(p.insemination.update({ where: { id: later.id }, data: { serviceNumber: prior + 2 } }));
  }
  for (const v of plan.vacc) {
    const nextDue = new Date(day('2026-11-24').getTime() + (hs.repeatIntervalDays ?? 365) * 86_400_000);
    ops.push(p.vaccinationRecord.create({ data: { cowId: v.cowId, vaccineDefId: hs.id, vaccineName: hs.name, date: day('2026-11-24'), nextDueDate: nextDue, notes: 'H.S vaccine of 14 animals (24 Nov sheet)', enteredBy: WHO } }));
  }
  if (plan.calving) {
    const lastAi = await p.insemination.findFirst({ where: { cowId: c57.id, date: { lte: day('2026-12-03') } }, orderBy: { date: 'desc' } });
    const calving = await p.calving.create({ data: { damId: c57.id, inseminationId: lastAi?.id ?? null, date: day('2026-12-03'), gestationDays: lastAi ? Math.round((day('2026-12-03') - lastAi.date) / 86_400_000) : null, difficulty: 'UNASSISTED', calfCount: 1, notes: 'Female calf (3 Dec sheet). The calf has no tag yet.', enteredBy: WHO } });
    ops.push(p.calf.create({ data: { calvingId: calving.id, sex: 'FEMALE', outcome: 'ALIVE' } }));
    ops.push(p.cow.update({ where: { id: c57.id }, data: { lastCalvingDate: day('2026-12-03'), expectedCalving: null, dryDate: null, status: 'MILKING', lactationNumber: { increment: 1 } } }));
  }
  ops.push(p.auditLog.create({ data: { userName: WHO, action: 'DATA_FIX', entity: 'DailyRecordSheets', newValue: `38 sheets 1 Nov - 8 Dec: ${plan.milk.length} milk, ${plan.feedOut.length} feed used, ${plan.feedIn.length} feed received, ${plan.notes.length} notes, ${plan.vacc.length} vaccinations${plan.ai ? ', 1 insemination' : ''}${plan.calving ? ', 1 calving' : ''}` } }));
  for (let i = 0; i < ops.length; i += 100) await p.$transaction(ops.slice(i, i + 100));
  console.log(`written: ${ops.length} operations`);
  await p.$disconnect();
})().catch((e) => { console.error('STOPPED:', e.message); process.exit(1); });
