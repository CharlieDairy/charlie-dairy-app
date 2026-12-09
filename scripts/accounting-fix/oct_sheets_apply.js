// Fills in what the October 2026 paper Daily Record Sheets (E:\Charlie\Oct, 29 sheets) show and the app is missing.
//   node scripts/accounting-fix/oct_sheets_apply.js            preview: the plan and a stock check, nothing is written
//   node scripts/accounting-fix/oct_sheets_apply.js --apply    write it (take a full backup first; then re-cost feed with
//                                                              npx tsx scripts/repost-feed-costs.ts --apply)
// Never deletes anything. Every row it adds is marked enteredBy "Sheet catch-up (October, 9 Dec 2026)". Safe to re-run.
// There are no sheets for 24 and 28 Oct in the folder: only 28 Oct feed is added, from the stock figures on the 29 Oct sheet.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const apply = process.argv.includes('--apply');
const WHO = 'Sheet catch-up (October, 9 Dec 2026)';
const sheets = fs.readFileSync('E:/Charlie/Oct/_transcription/sheets.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l)).sort((a, b) => a.date.localeCompare(b.date));
const day = (s) => new Date(s + 'T00:00:00.000Z');
const dk = (d) => d.toISOString().slice(0, 10);
const FEEDS = { wenda: 'Wenda', silage: 'Silage', fodder: 'Fodder', turi: 'Turi' };
const BUYER = { city: 'City Sale', farm: 'Farm Sale', nawaz: 'Nawaz Khan', hafiz: 'Hafiz Muneeb', mehtab: 'Mehtab', abdur: 'Abdur Rasheed' };
const USE = { calves: 'CALF_USE', labor: 'EMPLOYEE_USE', misc: 'FARM_USE' };

function usedOf(expr, key) {
  if (expr === null || expr === undefined) return 0; // the sheet left the line blank
  if (key === 'fodder') return Number(expr);
  for (const seg of String(expr).split('=').slice(0, -1)) for (const o of (seg.trim().match(/[+-]?[\d.]+/g) || []).slice(1)) if (Number(o) < 0) return -Number(o);
  return 0;
}

// Notes on the sheets that are health or breeding events: [date, animal tag, semen as written on the sheet]
const AI_NOTES = [
  ['2026-10-10', '59', 'Coman (S)'], ['2026-10-10', '47', 'Keeper (C)'], ['2026-10-11', '50', 'Keeper (C)'],
  ['2026-10-19', '110', 'Florous (C)'], ['2026-10-22', '108', '(S)'], ['2026-10-26', '55', 'Flours (C)'], ['2026-10-30', '54', 'Sensation (S)'],
];
// 28 Oct has no sheet. The 27 Oct sheet ends and the 29 Oct sheet starts with these stocks, so 28 Oct's use is the difference.
const DERIVED_28 = [
  { feedType: 'Silage', quantity: 350, why: '56,400 left on 27 Oct, 56,050 at the start of 29 Oct' },
  { feedType: 'Turi', quantity: 100, why: '7,870 left on 27 Oct, 7,770 at the start of 29 Oct' },
  { feedType: 'Wenda', quantity: 1.5, why: '13 bags left on 27 Oct, 11.5 at the start of 29 Oct' },
];

(async () => {
  const p = new PrismaClient();
  const cows = await p.cow.findMany({ select: { id: true, tag: true } });
  const cowOf = new Map(cows.map((c) => [c.tag, c]));
  const need = (t) => { const c = cowOf.get(t); if (!c) throw new Error('animal ' + t + ' not found'); return c; };
  const from = day('2026-10-01'), to = day('2026-11-01');
  const plan = { milk: [], sales: [], use: [], feedOut: [], notes: [], ai: [] };

  // ---- milk: cow 59 on 29 Oct is on the sheet and missing in the app
  const s29 = sheets.find((s) => s.date === '2026-10-29');
  const c59 = need('59');
  for (const [i, sh] of ['MORNING', 'AFTERNOON', 'EVENING'].entries()) {
    const cur = await p.milkingRecord.findUnique({ where: { cowId_date_shift: { cowId: c59.id, date: day('2026-10-29'), shift: sh } } });
    if (!cur && s29.cows['59'][i] != null) plan.milk.push({ cowId: c59.id, date: '2026-10-29', shift: sh, litres: s29.cows['59'][i] });
  }

  // ---- milk sales and milk use for the days the app has none (30 and 31 Oct)
  const dbSales = await p.milkSale.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, buyer: true, rate: true }, orderBy: { date: 'asc' } });
  const rateOf = new Map(); for (const r of dbSales) if (r.rate) rateOf.set(r.buyer, r.rate); // latest October rate per buyer
  const saleDays = new Set(dbSales.map((r) => dk(r.date)));
  const dbUse = await p.milkUsageRecord.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true } });
  const useDays = new Set(dbUse.map((r) => dk(r.date)));
  for (const s of sheets) {
    if (!saleDays.has(s.date)) for (const [k, buyer] of Object.entries(BUYER)) {
      let l = s.sales[k]; if (!l) continue;
      if (s.date === '2026-10-31' && k === 'city') l = 87 + 107; // "87 + 107": 107 L of leftover milk of an earlier day was sold with this day
      const rate = rateOf.get(buyer); if (!rate) throw new Error('no October rate known for ' + buyer);
      plan.sales.push({ date: s.date, buyer, litres: l, rate, amount: Math.round(l * rate * 100) / 100 });
    }
    if (!useDays.has(s.date)) for (const [k, type] of Object.entries(USE)) if (s.sales[k]) plan.use.push({ date: s.date, type, litres: s.sales[k] });
  }

  // ---- City on 29 Oct: the sheet says 122 L, the app has 110. City's payment of Rs 207,860 for 21-31 Oct is 1,341 L at Rs 155;
  // the sheets' other City days add to 1,109 L, which leaves exactly 232 L (two ordinary days) for the two days with no sheet only if 29 Oct is 122.
  plan.saleFix = [];
  for (const f of [{ date: '2026-10-29', buyer: 'City Sale', was: 110, now: 122 }]) {
    const rows = await p.milkSale.findMany({ where: { date: day(f.date), buyer: f.buyer } });
    if (rows.length === 1 && Math.abs(rows[0].litres - f.was) < 0.001) plan.saleFix.push({ ...f, id: rows[0].id, rate: rows[0].rate ?? 155 });
  }

  // ---- feed used: every sheet day without an issue in the app, plus 28 Oct from the stock figures
  const feed = await p.feedTransaction.findMany({ where: { feedType: { in: Object.values(FEEDS) } }, select: { date: true, feedType: true, direction: true, quantity: true } });
  const has = new Set(feed.map((r) => `${dk(r.date)}|${r.feedType}|${r.direction}`));
  for (const s of sheets) for (const [k, name] of Object.entries(FEEDS)) {
    const used = usedOf(s.feed[k], k);
    if (used > 0 && !has.has(`${s.date}|${name}|OUT`)) plan.feedOut.push({ date: s.date, feedType: name, quantity: used, notes: 'From the Daily Record Sheet' });
  }
  for (const d of DERIVED_28) if (!has.has(`2026-10-28|${d.feedType}|OUT`)) plan.feedOut.push({ date: '2026-10-28', feedType: d.feedType, quantity: d.quantity, notes: 'No sheet for this day: worked out from the stock on the 27 and 29 Oct sheets (' + d.why + ')' });

  // ---- stock check for the planned feed
  const moves = [...feed.map((e) => ({ ...e })), ...plan.feedOut.map((o) => ({ ...o, direction: 'OUT', date: day(o.date) }))];
  console.log('stock check (lowest stock from 1 Oct on, after the plan):');
  for (const name of Object.values(FEEDS)) {
    const list = moves.filter((m) => m.feedType === name).sort((a, b) => a.date - b.date || (a.direction === 'IN' ? -1 : 1));
    let bal = 0, min = Infinity, minDay = '';
    for (const m of list) { bal += (m.direction === 'IN' ? 1 : -1) * m.quantity; if (m.date >= from && bal < min) { min = bal; minDay = dk(m.date); } }
    console.log(`  ${name.padEnd(8)} lowest ${Math.round(min * 100) / 100} on ${minDay}, at the end ${Math.round(bal * 100) / 100}`);
  }

  // ---- notes
  const noteRows = await p.dailyNote.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true } });
  const haveNote = new Set(noteRows.map((n) => dk(n.date)));
  for (const s of sheets) if (s.note && !haveNote.has(s.date)) plan.notes.push({ date: s.date, text: s.note.slice(0, 1000) });

  // ---- inseminations written on the sheets
  for (const [date, tag, semen] of AI_NOTES) {
    const c = need(tag);
    const there = await p.insemination.findFirst({ where: { cowId: c.id, date: day(date) } });
    if (!there) plan.ai.push({ cowId: c.id, tag, date, semen });
  }

  console.log('PLAN:');
  console.log(`  milk records to add:   ${plan.milk.length}`, plan.milk.map((m) => `${m.date} tag 59 ${m.shift} ${m.litres}`).join('; '));
  console.log(`  milk sales to add:     ${plan.sales.length} rows, ${plan.sales.reduce((n, s) => n + s.litres, 0)} L, Rs ${Math.round(plan.sales.reduce((n, s) => n + s.amount, 0)).toLocaleString()}`);
  for (const s of plan.sales) console.log(`     ${s.date} ${s.buyer.padEnd(14)} ${String(s.litres).padStart(6)} L @ ${s.rate} = Rs ${s.amount}`);
  console.log(`  milk sale to correct:  ${plan.saleFix.length} ${plan.saleFix.map((f) => `${f.date} ${f.buyer} ${f.was} -> ${f.now} L`).join('; ')}`);
  console.log(`  milk use to add:      ${plan.use.length} rows (${plan.use.map((u) => `${u.date.slice(8)} ${u.type} ${u.litres}`).join(', ')})`);
  console.log(`  feed used rows to add: ${plan.feedOut.length} (${[...new Set(plan.feedOut.map((o) => o.date.slice(8)))].join(', ')} Oct)`);
  console.log(`  daily notes to add:    ${plan.notes.length} (${plan.notes.map((n) => n.date.slice(8)).join(', ')} Oct)`);
  console.log(`  inseminations to add:  ${plan.ai.length} ${plan.ai.map((a) => `${a.date.slice(5)} cow ${a.tag}`).join('; ')}`);
  if (!apply) { console.log('Preview only. Take a backup, then add --apply.'); await p.$disconnect(); return; }

  // ---- write
  const ops = [];
  for (const m of plan.milk) ops.push(p.milkingRecord.create({ data: { cowId: m.cowId, date: day(m.date), shift: m.shift, litres: m.litres, enteredBy: WHO } }));
  for (const s of plan.sales) ops.push(p.milkSale.create({ data: { date: day(s.date), buyer: s.buyer, litres: s.litres, rate: s.rate, amount: s.amount, enteredBy: WHO } }));
  for (const f of plan.saleFix) ops.push(p.milkSale.update({ where: { id: f.id }, data: { litres: f.now, amount: Math.round(f.now * f.rate * 100) / 100 } }));
  for (const u of plan.use) ops.push(p.milkUsageRecord.create({ data: { date: day(u.date), type: u.type, litres: u.litres, notes: 'From the Daily Record Sheet', enteredBy: WHO } }));
  for (const o of plan.feedOut) ops.push(p.feedTransaction.create({ data: { date: day(o.date), feedType: o.feedType, direction: 'OUT', quantity: o.quantity, notes: o.notes, enteredBy: WHO } }));
  for (const n of plan.notes) ops.push(p.dailyNote.create({ data: { date: day(n.date), text: n.text, enteredBy: WHO } }));
  for (const a of plan.ai) {
    const last = await p.calving.findFirst({ where: { damId: a.cowId, date: { lt: day(a.date) } }, orderBy: { date: 'desc' }, select: { date: true } });
    const prior = await p.insemination.count({ where: { cowId: a.cowId, date: last ? { gte: last.date, lt: day(a.date) } : { lt: day(a.date) } } });
    ops.push(p.insemination.create({ data: { cowId: a.cowId, date: day(a.date), method: 'AI', bullTag: a.semen, serviceNumber: prior + 1, notes: 'From the Daily Record Sheet note of ' + a.date, enteredBy: WHO } }));
  }
  ops.push(p.auditLog.create({ data: { userName: WHO, action: 'DATA_FIX', entity: 'DailyRecordSheets', newValue: `29 October sheets: ${plan.milk.length} milk, ${plan.sales.length} sales rows, ${plan.use.length} milk use, ${plan.feedOut.length} feed used, ${plan.notes.length} notes, ${plan.ai.length} inseminations` } }));
  for (let i = 0; i < ops.length; i += 100) await p.$transaction(ops.slice(i, i + 100));
  console.log(`written: ${ops.length} operations`);
  await p.$disconnect();
})().catch((e) => { console.error('STOPPED:', e.message); process.exit(1); });
