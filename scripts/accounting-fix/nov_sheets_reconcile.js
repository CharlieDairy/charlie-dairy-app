// Compares the transcribed Daily Record Sheets (E:\Charlie\NOv, 1 Nov - 8 Dec 2026) with the app. Read-only.
//   node scripts/accounting-fix/nov_sheets_reconcile.js              summary of every difference
//   node scripts/accounting-fix/nov_sheets_reconcile.js --detail     every difference, line by line
// Also writes E:\Charlie\NOv\_transcription\feed_plan.json: what each sheet says was used and received, per feed per day.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const FILE = 'E:/Charlie/NOv/_transcription/sheets.jsonl';
const detail = process.argv.includes('--detail');
const sheets = fs.readFileSync(FILE, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).sort((a, b) => a.date.localeCompare(b.date));
const day = (s) => new Date(s + 'T00:00:00Z');
const SHIFT = ['MORNING', 'AFTERNOON', 'EVENING']; // sheet order [M, N, E]
const BUYER = { city: 'City Sale', farm: 'Farm Sale', nawaz: 'Nawaz Khan', hafiz: 'Hafiz Muneeb', mehtab: 'Mehtab', abdur: 'Abdur Rasheed', company: 'Engro' };
const USE = { calves: 'CALF_USE', labor: 'EMPLOYEE_USE', misc: 'FARM_USE' };
const FEEDS = { wenda: 'Wenda', silage: 'Silage', fodder: 'Fodder', turi: 'Turi' };

// "11.5-2.5=9+18=27": the first "-" is the feed used, a "+" is stock received, a later "-" is a correction of an earlier wrong entry.
function parseFeed(expr, key) {
  if (key === 'fodder') return { used: Number(expr), in: 0, corr: 0 };
  let used = 0, inn = 0, corr = 0, seenUse = false;
  for (const seg of String(expr).split('=').slice(0, -1)) {
    for (const o of (seg.trim().match(/[+-]?[\d.]+/g) || []).slice(1)) {
      const v = Number(o);
      if (v > 0) inn += v;
      else if (!seenUse) { used = -v; seenUse = true; } else corr += -v;
    }
  }
  return { used, in: inn, corr };
}

(async () => {
  const p = new PrismaClient();
  const cows = await p.cow.findMany({ select: { id: true, tag: true } });
  const tagOf = new Map(cows.map((c) => [c.id, c.tag]));
  const from = day('2026-11-01'), to = day('2026-12-09');
  const [mk, sales, usage, feed, notes] = await Promise.all([
    p.milkingRecord.findMany({ where: { date: { gte: from, lt: to } }, select: { cowId: true, date: true, shift: true, litres: true } }),
    p.milkSale.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, buyer: true, litres: true } }),
    p.milkUsageRecord.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, type: true, litres: true } }),
    p.feedTransaction.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, feedType: true, direction: true, quantity: true } }),
    p.dailyNote.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, text: true } }),
  ]);
  const dk = (d) => d.toISOString().slice(0, 10);
  const out = { milk: [], sale: [], use: [], feedOut: [], feedIn: [] };

  // ---- milk per animal per milking
  const dbMilk = new Map();
  for (const r of mk) dbMilk.set(`${dk(r.date)}|${r.cowId ? tagOf.get(r.cowId) : 'GROUP'}|${r.shift}`, r.litres);
  const seen = new Set();
  for (const s of sheets) {
    for (const [tag, v] of Object.entries(s.cows)) {
      SHIFT.forEach((sh, i) => {
        const key = `${s.date}|${tag}|${sh}`; seen.add(key);
        const sv = v[i], dv = dbMilk.get(key);
        if (sv == null && dv == null) return;
        if (sv == null) out.milk.push(`${s.date} tag ${tag} ${sh}: app has ${dv}, sheet blank`);
        else if (dv == null) out.milk.push(`${s.date} tag ${tag} ${sh}: sheet ${sv}, MISSING in app`);
        else if (Math.abs(sv - dv) > 0.05) out.milk.push(`${s.date} tag ${tag} ${sh}: sheet ${sv}, app ${dv}`);
      });
    }
  }
  for (const [key, val] of dbMilk) if (!seen.has(key)) out.milk.push(`${key.split('|').join(' ')}: app has ${val}, nothing on the sheet`);

  // ---- sales and milk use
  const dbSale = new Map();
  for (const r of sales) { const k = `${dk(r.date)}|${r.buyer}`; dbSale.set(k, (dbSale.get(k) ?? 0) + r.litres); }
  const dbUse = new Map();
  for (const r of usage) { const k = `${dk(r.date)}|${r.type}`; dbUse.set(k, (dbUse.get(k) ?? 0) + r.litres); }
  for (const s of sheets) {
    for (const [key, buyer] of Object.entries(BUYER)) {
      const sv = s.sales[key] ?? 0, dv = dbSale.get(`${s.date}|${buyer}`) ?? 0;
      if (Math.abs(sv - dv) > 0.05) out.sale.push(`${s.date} ${buyer}: sheet ${sv} L, app ${dv} L`);
    }
    for (const [key, type] of Object.entries(USE)) {
      const sv = s.sales[key], dv = dbUse.get(`${s.date}|${type}`) ?? 0;
      if (sv == null) { if (dv) out.use.push(`${s.date} ${type}: sheet blank, app ${dv} L`); }
      else if (Math.abs(sv - dv) > 0.05) out.use.push(`${s.date} ${type}: sheet ${sv} L, app ${dv} L`);
    }
  }

  // ---- feed used and received
  const dbFeed = new Map();
  for (const r of feed) { const k = `${dk(r.date)}|${r.feedType}|${r.direction}`; dbFeed.set(k, (dbFeed.get(k) ?? 0) + r.quantity); }
  const feedPlan = [];
  for (const s of sheets) {
    for (const [key, name] of Object.entries(FEEDS)) {
      const f = parseFeed(s.feed[key], key);
      // the 64,440 kg of silage that arrived is in the app on 31 Oct (the cash book date); the sheet adds it on 1 Nov
      if (name === 'Silage' && s.date === '2026-11-01') f.in = 0;
      feedPlan.push({ date: s.date, feed: name, ...f });
      const dOut = dbFeed.get(`${s.date}|${name}|OUT`) ?? 0;
      if (Math.abs(f.used - dOut) > 0.001) out.feedOut.push(`${s.date} ${name}: sheet used ${f.used}, app ${dOut}`);
      const dIn = dbFeed.get(`${s.date}|${name}|IN`) ?? 0;
      if (f.in && Math.abs(f.in - dIn) > 0.001) out.feedIn.push(`${s.date} ${name}: sheet received ${f.in}, app ${dIn}`);
      if (f.corr) out.feedIn.push(`${s.date} ${name}: sheet CORRECTION of -${f.corr} (added by mistake earlier)`);
    }
  }

  console.log(`sheets: ${sheets.length} days (${sheets[0].date} to ${sheets[sheets.length - 1].date})`);
  console.log(`milk per animal per milking:   ${out.milk.length} differences`);
  console.log(`milk sales per buyer:          ${out.sale.length} differences`);
  console.log(`milk use (calves/labour/misc): ${out.use.length} differences`);
  console.log(`feed used:                     ${out.feedOut.length} differences (of ${sheets.length * 4} feed-days)`);
  console.log(`feed received / corrections:   ${out.feedIn.length} lines`);
  const show = (title, a, n) => {
    if (!a.length) return;
    console.log(`--- ${title}`);
    for (const l of detail ? a : a.slice(0, n)) console.log('  ' + l);
    if (!detail && a.length > n) console.log(`  ... ${a.length - n} more (use --detail)`);
  };
  show('milk', out.milk, 40); show('sales', out.sale, 40); show('milk use', out.use, 40); show('feed received', out.feedIn, 40);
  if (detail) show('feed used', out.feedOut, 0);
  else { const by = {}; for (const l of out.feedOut) { const f = l.split(' ')[1]; by[f] = (by[f] ?? 0) + 1; } console.log('--- feed used differences by feed:', JSON.stringify(by)); }
  fs.writeFileSync('E:/Charlie/NOv/_transcription/feed_plan.json', JSON.stringify(feedPlan, null, 1));

  const noteDates = new Set(notes.map((n) => dk(n.date)));
  console.log('--- sheet notes with no app note that day:', sheets.filter((s) => s.note && !noteDates.has(s.date)).map((s) => s.date).join(', ') || 'none');
  await p.$disconnect();
})().catch((e) => { console.error('STOPPED:', e.message); process.exit(1); });
