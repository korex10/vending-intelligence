/**
 * Extra tables: missing-stock check, aisle layout, restock calendar, daily product sales and restock rhythm.
 * The live sync code (platform sign-in, API calls, triggers) is private and is not part of this repo.
 */
const ENG = require('./engine.js');
let ORDERS = [];                                    // tech-machine orders, for the failed-vend check
const readObjs_ = (ss, tab) => (tab === 'tech_orders' ? ORDERS : []);
const techDate_ = (s) => s, etStr_ = (s) => s;

/** Tech aisles Tech thinks are stocked but that probably can't sell: failed vends since the last load, a fault flag with no sales, or a long quiet spell. */
function techPhantom_(ss, invRaw, loads, lines, now) {
  const ts = (s) => new Date(String(s).slice(0, 19).replace(' ', 'T') + 'Z').getTime(), nowT = ts(now), day = 864e5;
  const lastLoad = {}; loads.forEach((r) => { const t = ts(r.time); if (!lastLoad[r.aisle] || t > lastLoad[r.aisle]) lastLoad[r.aisle] = t; });
  const seen = new Set(), orders = readObjs_(ss, 'tech_orders').concat(readObjs_(ss, 'tech_orders_archive')).filter((o) => !seen.has(o.orderNumber) && seen.add(o.orderNumber));
  const et = (o) => { const d = techDate_(o.buyTime); return d ? ts(etStr_(d)) : 0; };
  const vn = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const sold = {}; lines.forEach((l) => { if (l.sys !== 'Tech') return; const k = vn(l.product), t = ts(l.dt); (sold[k] = sold[k] || []).push(t); });
  const rows = invRaw.map((a) => {
    const aisle = String(a.aisleNo), stock = Math.floor(Number(a.stock) || 0), cost = Number(a.costPrice) || 0;
    let faulted = false; try { faulted = JSON.parse(a.raw || '{}').faulted === true; } catch (e) {}
    const since = lastLoad[aisle] || nowT - 30 * day;
    const fails = orders.filter((o) => String(o.aisleNo) === aisle && ['pending_refund', 'refunded'].includes(String(o.payStatus)) && et(o) >= since && String(o.productName).trim() === String(a.productName).trim());
    const s = (sold[vn(a.productName)] || []).sort((x, y) => x - y), last = s.length ? s[s.length - 1] : null;
    const perDay = s.filter((t) => t >= nowT - 60 * day).length / 60, quiet = last ? Math.floor((nowT - last) / day) : null;
    let status = 'OK', why = '';
    if (stock > 0 && fails.length) { status = 'Likely empty'; why = fails.length + ' failed vend' + (fails.length > 1 ? 's' : '') + ' (paid, nothing dropped) since it was last loaded'; }
    else if (stock > 0 && faulted && (nowT - since) >= 2 * day && !(last && last >= since)) { status = 'Check'; why = 'The platform marks this aisle faulted, it still shows stock, and nothing has sold since it was loaded'; }
    else if (stock > 0 && quiet !== null && perDay > 0 && quiet >= Math.max(4, 3 / perDay)) { status = 'Check'; why = 'shows stock but no sale in ' + quiet + ' days (usually every ' + Math.round(1 / perDay) + ' days)'; }
    const risk = status === 'OK' ? 0 : stock;
    return { aisle: aisle, product: a.productName, tech_stock: stock, status: status, why: why, units_at_risk: risk, cost_at_risk: ENG.r2(risk * cost), checked_at: now };
  });
  const rank = { 'Likely empty': 0, Check: 1, OK: 2 };
  rows.sort((x, y) => rank[x.status] - rank[y.status] || Number(x.aisle) - Number(y.aisle));
  return { cols: ['aisle', 'product', 'tech_stock', 'status', 'why', 'units_at_risk', 'cost_at_risk', 'checked_at'], rows: rows };
}

/** Hands the tech machine's aisles to categories in proportion to items sold (last 90 days), biggest aisles first, at least one each. */
function techLayout_(T) {
  const mix = (T.tech_mix_periods ? T.tech_mix_periods.rows : []).filter((r) => String(r.period) === '90'), slots = T.tech_slots ? T.tech_slots.rows : [];
  if (!mix.length || !slots.length) return { cols: [], rows: [] };
  const caps = slots.map((s) => Number(s.slot_max) || 0).sort((a, b) => b - a), total = caps.reduce((a, b) => a + b, 0);
  const st = mix.map((r) => ({ category: r.category, share: Number(r.share_units_pct) || 0, target: total * (Number(r.share_units_pct) || 0) / 100, got: 0, sizes: [] }));
  caps.forEach((c) => { let b = st[0]; st.forEach((v) => { if (v.target - v.got > b.target - b.got) b = v; }); b.got += c; b.sizes.push(c); });
  st.forEach((v) => { if (v.sizes.length) return; const d = st.filter((x) => x.sizes.length > 1).sort((a, b) => (b.got - b.target) - (a.got - a.target))[0];
    if (d) { const c = d.sizes.pop(); d.got -= c; v.got += c; v.sizes.push(c); } });
  const rows = st.map((v) => { const now = slots.filter((s) => s.category === v.category);
    return { category: v.category, sales_share_pct: v.share, now_aisles: now.length, now_spaces: now.reduce((a, s) => a + (Number(s.slot_max) || 0), 0),
      rec_aisles: v.sizes.length, rec_aisles_10: v.sizes.filter((c) => c >= 10).length, rec_aisles_small: v.sizes.filter((c) => c < 10).length, rec_spaces: v.got, change: v.sizes.length - now.length }; });
  return { cols: ['category', 'sales_share_pct', 'now_aisles', 'now_spaces', 'rec_aisles', 'rec_aisles_10', 'rec_aisles_small', 'rec_spaces', 'change'], rows: rows.sort((a, b) => b.rec_spaces - a.rec_spaces) };
}

/** Every snack restock (Cooler record + the app) and tech load, newest first, for the restock calendar. */
function restockEvents_(restock, loads) {
  const rows = restock.map((r) => ({ date: String(r.time).slice(0, 10), time: String(r.time).slice(11, 16), system: 'Cooler', machine: r.machine,
    type: r.type === 'Restock' ? 'Restock' : 'Stock adjusted', who: r.operator || '', units: '', detail: r.source === 'the app' ? 'logged in the app' : '' }));
  const byT = {}; loads.forEach((l) => { const k = String(l.time).slice(0, 16); const o = byT[k] || (byT[k] = { u: 0, items: [] }); o.u += Number(l.units) || 0; o.items.push(l.product + ' ' + l.units); });
  Object.keys(byT).forEach((k) => rows.push({ date: k.slice(0, 10), time: k.slice(11, 16), system: 'Tech', machine: 'Harbor Point Mall (tech)', type: 'Tech load', who: '', units: byT[k].u, detail: byT[k].items.join(', ') }));
  rows.sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
  return { cols: ['date', 'time', 'system', 'machine', 'type', 'who', 'units', 'detail'], rows: rows };
}

/** Daily sales per product for the last 182 days, so the app can filter any date range. Products are listed once in plist. */
function productDays_(lines) {
  const last = lines.reduce((m, l) => (l.dt > m ? l.dt : m), '').slice(0, 10), cut = ENG.str(ENG.ts(last) - 181 * 864e5).slice(0, 10);
  const idx = {}, plist = [], agg = {}, lastPrice = {};
  lines.forEach((l) => { const d = l.dt.slice(0, 10); if (d < cut || !l.qty) return;
    const s = l.sys === 'Tech' ? 'V' : 'S', key = s + '|' + l.product;
    if (idx[key] === undefined) { idx[key] = plist.length; plist.push({ k: plist.length, product: l.product, sys: s, category: s === 'V' ? ENG.techCat(l.product) : ENG.snackCat(l.product), price: '' }); }
    const k = idx[key]; if (!lastPrice[k] || l.dt > lastPrice[k][0]) lastPrice[k] = [l.dt, l.price];
    const a = agg[d + '|' + k] || (agg[d + '|' + k] = { d: d, k: k, u: 0, s: 0, c: 0, nc: 0 });
    a.u += l.qty; const net = l.net === null ? l.paid : l.net; a.s += net; if (l.cogs !== null) a.c += l.cogs; else a.nc += net; });
  plist.forEach((p) => { p.price = lastPrice[p.k] ? lastPrice[p.k][1] : ''; });
  const r2 = ENG.r2, rows = Object.keys(agg).sort().map((x) => { const a = agg[x]; return { d: a.d, k: a.k, u: r2(a.u), s: r2(a.s), c: r2(a.c), nc: r2(a.nc) }; });
  return { plist: { cols: ['k', 'product', 'sys', 'category', 'price'], rows: plist }, pdays: { cols: ['d', 'k', 'u', 's', 'c', 'nc'], rows: rows } };
}

/**
 * Restock rhythm per stop (a trip): how often you go, what each trip refills, how often you SHOULD go.
 * Should-go gap = as long as possible without best sellers running out (fewer trips = less fuel and time),
 * but never so short that a trip refills less than 4x its cost. Best time = the quietest daytime hour on the day before the busiest days.
 */
function restockRhythm_(lines, restock, loads, T, settings, now) {
  const trip = Number(settings.trip_cost) || 15, groups = { 'Harbor Point Mall': ['Mall Food Court', 'Mall Entrance', 'Mall Staff Room'] };
  const stopOf = (m) => Object.keys(groups).filter((g) => groups[g].indexOf(m) >= 0)[0] || m;
  const ts = ENG.ts, today = now.slice(0, 10), from60 = ENG.str(ts(today) - 59 * 864e5).slice(0, 10), from90 = ENG.str(ts(today) - 89 * 864e5).slice(0, 10);
  const techMachine = (T.machines.rows.filter((m) => m.system === 'Tech')[0] || {}).machine;
  const visits = {}, hours = {};
  restock.filter((r) => r.type === 'Restock' && String(r.time) >= from60).forEach((r) => { const st = stopOf(r.machine), d = String(r.time).slice(0, 10);
    (visits[st] = visits[st] || {})[d] = 1; (hours[st] = hours[st] || []).push(+String(r.time).slice(11, 13)); });
  if (techMachine) { const vs = {}; (loads || []).forEach((r) => { const d = String(r.time).slice(0, 10); if (d >= from60) vs[d] = 1; }); if (Object.keys(vs).length) visits[techMachine] = Object.assign({}, visits[techMachine], vs); /* the same site can also have cooler visits */ }
  // profit by stop: last 60 days, plus weekday x hour profit (90 days) for timing
  const prof = {}, grid = {};
  lines.forEach((l) => { const d = l.dt.slice(0, 10); if (d < from90) return; const st = stopOf(l.machine), g = (l.net === null ? l.paid : l.net) - (l.cogs === null ? 0 : l.cogs);
    if (d >= from60) prof[st] = (prof[st] || 0) + g;
    const wd = new Date(ts(d)).getUTCDay(), h = +l.dt.slice(11, 13), G = grid[st] || (grid[st] = {}); G[wd + '_' + h] = (G[wd + '_' + h] || 0) + g; });
  // days until products run out after a full fill, weighted by the profit they make
  const unitProfit = {}; T.snack_products_90d.rows.forEach((p) => { unitProfit[ENG.norm(p.product).toLowerCase()] = Number(p.profit_per_item) || 0; });
  const outBy = {}; T.refill_lines.rows.forEach((r) => { const rate = Number(r.sold_per_week) / 7, par = Number(r.par); if (!(rate > 0) || !(par > 0)) return;
    const st = stopOf(r.machine), up = unitProfit[ENG.norm(r.product).toLowerCase()] || 0.6; (outBy[st] = outBy[st] || []).push({ p: r.product, m: r.machine, days: par / rate, perDay: rate * up }); });
  const W = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], r1 = (x) => Math.round(x * 10) / 10, r0 = Math.round;
  const fmtH = (h) => (h % 12 || 12) + (h < 12 ? 'am' : 'pm');
  const out = [];
  Object.keys(prof).forEach((st) => {
    const vd = Object.keys(visits[st] || {}).sort(), n = vd.length, perDay = (prof[st] || 0) / 60;
    if (perDay <= 0.5) return;
    const span = n >= 2 ? (ts(today) - ts(vd[0])) / 864e5 : 60, gap = n ? Math.max(1, span / n) : null;
    const perTrip = gap ? perDay * gap : null;
    const econ = Math.max(1, Math.ceil(4 * trip / perDay));
    const prods = (outBy[st] || []).sort((a, b) => a.days - b.days), totPD = prods.reduce((s, x) => s + x.perDay, 0);
    let acc = 0, stockout = null; for (const x of prods) { acc += x.perDay; if (acc >= 0.2 * totPD) { stockout = x.days; break; } }   // when 20% of the profit stream would be empty
    if (stockout === null) stockout = 14;
    let rec = Math.max(1, Math.min(14, Math.floor(stockout)));
    if (rec < econ) rec = Math.min(econ, Math.max(rec, Math.ceil(stockout))); // stockouts cost more than the trip; keep near the stockout point
    rec = Math.max(1, Math.min(14, rec));
    const tripsNow = gap ? 30 / gap : null, tripsRec = 30 / rec;
    const lostNow = gap ? prods.reduce((s, x) => s + Math.max(0, gap - x.days) * x.perDay, 0) * (30 / gap) : 0;
    const lostRec = prods.reduce((s, x) => s + Math.max(0, rec - x.days) * x.perDay, 0) * (30 / rec);
    const tripSave = tripsNow !== null ? (tripsNow - tripsRec) * trip : 0, gain = r0(tripSave + (lostNow - lostRec));
    const fast = prods.filter((x) => x.days < rec).slice(0, 3).map((x) => x.p + ' (' + r1(x.days) + 'd)');
    // timing: busiest weekdays and the quietest daytime hour the day before
    const G = grid[st] || {}, dayP = [0, 0, 0, 0, 0, 0, 0]; Object.keys(G).forEach((k) => { dayP[+k.split('_')[0]] += G[k]; });
    const busy = dayP.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]), bd = busy[0][1], before = (bd + 6) % 7;
    let qh = 9, qv = Infinity; for (let h = 8; h <= 17; h++) { const v = G[before + '_' + h] || 0; if (v < qv) { qv = v; qh = h; } }
    const hs = (hours[st] || []).sort((a, b) => a - b), usual = hs.length ? hs[Math.floor(hs.length / 2)] : null;
    let peakH = 12, pv = -1; for (let h = 6; h <= 22; h++) { let v = 0; for (let w = 0; w < 7; w++) v += G[w + '_' + h] || 0; if (v > pv) { pv = v; peakH = h; } }
    let verdict, action;
    if (perDay * 14 < 2 * trip) { verdict = 'Low value'; action = 'This machine makes about $' + r0(perDay * 7) + ' profit a week, less than its trips are worth. Restock only when you are already nearby (or every ' + rec + ' days at most), and look for a busier spot for it.'; }
    else if (gap === null) { verdict = 'No visits logged'; action = 'Tap "Mark stop done" after each fill so the app can plan this stop.'; }
    else if (gap < rec * 0.75) { verdict = 'Too often'; action = 'Go every ' + rec + ' days instead of every ' + r1(gap) + '. Each trip now refills only about $' + r0(perTrip) + ' profit; going less often saves about $' + r0(Math.max(0, tripSave)) + '/month in fuel and time without running out.'; }
    else if (gap > rec * 1.3) { verdict = 'Too rare'; action = 'Go every ' + rec + ' days instead of every ' + r1(gap) + '. ' + (fast.length ? 'These run out first: ' + fast.join(', ') + '. ' : '') + 'About $' + r0(Math.max(0, lostNow - lostRec)) + '/month of sales are lost to empty spots.'; }
    else { verdict = 'On rhythm'; action = 'Keep going about every ' + rec + ' days.'; }
    if (fast.length && verdict !== 'Too rare' && rec > 2) action += ' To stretch trips further, add facings or raise the par for ' + fast[0].replace(/ \(.*/, '') + '.';
    const timing = 'Best time: ' + W[before] + ' around ' + fmtH(qh) + ' (quiet hour, shelves full before ' + W[bd] + ', your busiest day).' +
      (usual !== null && Math.abs(usual - peakH) <= 1 ? ' You usually restock around ' + fmtH(usual) + ', which is the busiest hour; move it earlier.' : '');
    out.push({ stop: st, visits_60d: n, gap_now: gap === null ? '' : r1(gap), rec_gap: rec, profit_per_day: r0(perDay * 10) / 10, profit_per_trip: perTrip === null ? '' : r0(perTrip),
      trip_cost: trip, trips_month_now: tripsNow === null ? '' : r1(tripsNow), trips_month_rec: r1(tripsRec), runs_out_days: r1(stockout), gain_month: Math.max(0, gain),
      verdict: verdict, action: action, timing: timing, busiest_day: W[bd], usual_hour: usual === null ? '' : usual });
  });
  out.sort((a, b) => b.gain_month - a.gain_month);
  return { cols: ['stop', 'visits_60d', 'gap_now', 'rec_gap', 'profit_per_day', 'profit_per_trip', 'trip_cost', 'trips_month_now', 'trips_month_rec', 'runs_out_days', 'gain_month', 'verdict', 'action', 'timing', 'busiest_day', 'usual_hour'], rows: out };
}

module.exports = { techPhantom_, techLayout_, restockEvents_, productDays_, restockRhythm_, setOrders: (o) => { ORDERS = o; } };
