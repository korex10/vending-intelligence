/**
 * Invents a small vending business, then runs it through the same engine the live app uses.
 * Every machine, product mix, price, sale and restock here is made up from a random seed. No client data is used.
 *   node build_demo.js   ->   docs/app/data.json
 */
const fs = require('fs'), path = require('path');
const ENG = require('./engine.js'), FEED = require('./feeds.js'), CAT = require('./catalog.js');
let seed = 20261; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pois = (m) => { let L = Math.exp(-m), k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };
const pick = (items, w) => { let t = 0; const ws = items.map((x) => { const v = Math.max(0, w(x)); t += v; return v; }); let r = rnd() * t; for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; };
const pad = (x) => String(x).padStart(2, '0'), r2 = (x) => Math.round(x * 100) / 100;

const NOW = '2026-12-30 13:40:00', START = '2025-12-01', LAST = NOW.slice(0, 10);
const dayN = Math.round((ENG.ts(LAST) - ENG.ts(START)) / 864e5) + 1, dstr = (i) => ENG.str(ENG.ts(START) + i * 864e5).slice(0, 10);
const LUNCH = { 7: 2, 8: 4, 9: 5, 10: 6, 11: 9, 12: 12, 13: 10, 14: 7, 15: 7, 16: 5, 17: 3, 18: 2 }, EVE = { 8: 1, 10: 3, 11: 5, 12: 8, 13: 8, 14: 7, 15: 8, 16: 10, 17: 12, 18: 13, 19: 11, 20: 8, 21: 3 };
const GYM = { 5: 5, 6: 9, 7: 9, 8: 6, 9: 4, 10: 3, 11: 3, 12: 5, 13: 3, 15: 4, 16: 7, 17: 12, 18: 13, 19: 10, 20: 6, 21: 3 }, HOME = { 7: 3, 8: 3, 12: 4, 15: 5, 16: 6, 17: 8, 18: 9, 19: 10, 20: 11, 21: 11, 22: 8, 23: 4 }, SHIFT = { 0: 3, 2: 5, 5: 5, 6: 6, 9: 7, 11: 6, 12: 8, 14: 7, 15: 5, 18: 7, 20: 6, 22: 6, 23: 4 };
// name, orders a day, weekday weights (Sun..Sat), hours, taste by category, number of products, monthly seasonality (Jan..Dec), growth over the year
const M = [
  ['Mall Food Court', 31, [1.1, .8, .8, .85, .95, 1.35, 1.5], EVE, { Soda: 1.4, 'Candy & chocolate': 1.2 }, 34, [.85, .9, .95, .95, 1, 1, 1.05, 1.05, .95, 1, 1.15, 1.3], .22],
  ['Mall Entrance', 15, [1.1, .8, .8, .85, .95, 1.3, 1.45], EVE, { 'Sports, water & tea': 1.4 }, 26, [.85, .9, .95, .95, 1, 1.05, 1.1, 1.1, .95, 1, 1.1, 1.25], .15],
  ['Mall Staff Room', 9, [.9, 1, 1, 1, 1, 1.1, 1.1], LUNCH, { 'Energy drinks': 1.8, 'Coffee & protein drinks': 1.5 }, 20, [.9, .9, 1, 1, 1, 1, 1, 1, 1, 1, 1.1, 1.2], .1],
  ['Lakeview College', 20, [.35, 1.2, 1.25, 1.25, 1.15, .8, .35], LUNCH, { 'Energy drinks': 1.6, 'Chips & salty': 1.2 }, 26, [.8, 1.15, 1.1, 1.2, .8, .3, .28, .55, 1.25, 1.3, 1.2, .55], .12],
  ['Riverside Office Park', 17, [.1, 1.2, 1.25, 1.25, 1.2, 1, .1], LUNCH, { 'Coffee & protein drinks': 1.7, 'Bars & meals': 1.4 }, 24, [1, 1, 1.05, 1, 1, .95, .9, .9, 1.05, 1.05, 1, .85], .05],
  ['Northgate Fitness', 18, [.8, 1.25, 1.15, 1.15, 1, .85, .8], GYM, { 'Sports, water & tea': 2.2, 'Coffee & protein drinks': 1.8, 'Candy & chocolate': .4, Soda: .4 }, 22, [1.25, 1.15, 1.05, 1, .95, .9, .9, .9, 1, 1, .95, .9], .2],
  ['Pine Ridge Warehouse', 20, [.6, 1.1, 1.1, 1.1, 1.1, 1.05, .8], SHIFT, { 'Energy drinks': 1.9, 'Bars & meals': 1.3 }, 26, [.95, .95, 1, 1, 1, 1, 1, 1, 1, 1.05, 1.2, 1.2], .1],
  ['Maple Street Apartments', 4, [1.15, .9, .9, .9, .95, 1.1, 1.2], HOME, { 'Pastries & cookies': 1.4 }, 18, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], -.12],
];
const TAXABLE = { Soda: 1, 'Energy drinks': 1, 'Sports, water & tea': 1, 'Coffee & protein drinks': 1, 'Candy & chocolate': 0 }, TAX = 0.075;
// Price tests: machine, product, date, old price -> new price, and how demand answered
const TESTS = [['Mall Food Court', 'Cola 12oz', '2026-10-05', 1.5, 1.75, .95], ['Mall Food Court', 'Energy Drink Original', '2026-09-14', 3.25, 3.5, .96], ['Lakeview College', 'Nacho Tortilla Chips', '2026-10-12', 1.5, 1.75, .97],
  ['Northgate Fitness', 'Sports Drink Lemon-Lime', '2026-11-02', 2.25, 2.5, .94], ['Mall Entrance', 'Peanut Butter Cups', '2026-11-16', 2, 2.5, .42], ['Pine Ridge Warehouse', 'Beef Stick', '2026-11-09', 2.25, 2.75, .4],
  ['Riverside Office Park', 'Vanilla Latte Can', '2026-10-19', 3.5, 3.75, .97], ['Mall Food Court', 'Classic Potato Chips', '2026-08-17', 1.5, 1.75, .93]];
const TREND = { 'Sour Gummy Worms': (d) => (d >= '2026-11-26' ? .4 : 1), 'Mocha Cold Brew': (d) => (d >= '2026-11-20' ? 1.7 : 1), 'Spicy Noodle Cup': (d) => (d >= '2026-11-10' ? 1.5 : 1), 'Beef Stick': (d) => (d >= '2026-12-08' ? .75 : 1) };

const lines = [], daily = {}; let ono = 100000;
const addDay = (d, sys, m, o) => { const k = d + '|' + m + '|' + sys, a = daily[k] || (daily[k] = { date: d, system: sys, location: m, machine: m, restricted: 0, orders: 0, units: 0, collected: 0, net_ex_tax: 0, tax: 0, cogs: 0, costed_net: 0, refunds: 0, card_fee: 0, ai_fee: 0, est_cost_net: 0 });
  a.orders++; a.units += o.u; a.collected += o.paid; a.net_ex_tax += o.net; a.tax += o.paid - o.net; a.cogs += o.cogs; a.costed_net += o.net; a.card_fee += sys === 'Tech' ? o.paid * .03 + .10 : o.paid * .05; if (sys !== 'Tech') a.ai_fee += .04; };
const lineup = {};
M.forEach((m) => { const pool = CAT.snacks.slice(), chosen = []; while (chosen.length < m[5]) { const p = pick(pool, (x) => x.w * (m[4][x.cat] || 1)); chosen.push(p); pool.splice(pool.indexOf(p), 1); }
  TESTS.filter((t) => t[0] === m[0]).forEach((t) => { const p = CAT.byName[t[1]]; if (chosen.indexOf(p) < 0) chosen.push(p); }); lineup[m[0]] = chosen; });
const priceOf = (m, p, d) => { const t = TESTS.find((x) => x[0] === m && x[1] === p.name); return t ? (d >= t[2] ? t[4] : t[3]) : p.price; };
const demand = (m, p, d) => { const t = TESTS.find((x) => x[0] === m && x[1] === p.name); return (t && d >= t[2] ? t[5] : 1) * (TREND[p.name] ? TREND[p.name](d) : 1); };
const OFFLINE = { machine: 'Pine Ridge Warehouse', from: '2026-12-29 21:00:00' };   // one machine goes quiet, to show the alert
for (let i = 0; i < dayN; i++) { const d = dstr(i), wd = new Date(ENG.ts(d)).getUTCDay(), mo = +d.slice(5, 7) - 1, holiday = ['2025-12-25', '2026-01-01', '2026-07-04', '2026-11-26', '2026-12-25'].indexOf(d) >= 0;
  M.forEach((m) => { const mean = m[1] * m[2][wd] * m[6][mo] * (1 + m[7] * (i / dayN - .5)) * (holiday ? .3 : 1) * (.88 + rnd() * .24), n = pois(mean), hrs = Object.keys(m[3]).map(Number);
    for (let j = 0; j < n; j++) { const h = pick(hrs, (x) => m[3][x]), dt = d + ' ' + pad(h) + ':' + pad(Math.floor(rnd() * 60)) + ':' + pad(Math.floor(rnd() * 60)); const items = 1 + (rnd() < .3 ? 1 : 0) + (rnd() < .07 ? 1 : 0);
      const chosen = []; for (let k = 0; k < items; k++) chosen.push(pick(lineup[m[0]], (p) => p.w * (m[4][p.cat] || 1) * demand(m[0], p, d)));
      if (dt > NOW || (m[0] === OFFLINE.machine && dt > OFFLINE.from)) continue;
      const o = { u: 0, paid: 0, net: 0, cogs: 0 }, id = String(++ono);
      chosen.forEach((p) => { const net = priceOf(m[0], p, d), paid = r2(net * (1 + (TAXABLE[p.cat] ? TAX : 0))), cost = d < '2026-06-01' ? r2(p.cost * .97) : p.cost;
        lines.push({ dt, sys: 'Cooler', machine: m[0], product: p.name, qty: 1, price: net, net, paid, cogs: cost, est: 0, order: id }); o.u++; o.paid += paid; o.net += net; o.cogs += cost; });
      addDay(d, 'Cooler', m[0], o); } }); }
// ---- tech machine: power banks were tested at three prices
const TM = 'Harbor Point Mall', tw = { 'Power banks': 1, Audio: 1.05, 'Cables & chargers': 1.75, 'Travel & care': .55 }, ORDERS = [];
const pbPrice = (d) => (d < '2026-04-13' ? 24.99 : (d < '2026-08-31' ? 29.99 : 26.99)), pbDemand = (d) => (d < '2026-04-13' ? 1.12 : (d < '2026-08-31' ? .72 : 1.05));
const emptySince = { 'Pocket Power Bank Coral': '2026-12-21', 'Phone Cable 6ft': '2026-12-24' }, jam = { 'Wireless Earbuds': '2026-12-22' };
for (let i = 0; i < dayN; i++) { const d = dstr(i), wd = new Date(ENG.ts(d)).getUTCDay(), n = pois(4.4 * [1.1, .8, .8, .85, .95, 1.3, 1.5][wd] * (d.slice(5, 7) === '12' ? 1.35 : 1));
  for (let j = 0; j < n; j++) { const h = pick(Object.keys(EVE).map(Number), (x) => EVE[x]), dt = d + ' ' + pad(h) + ':' + pad(Math.floor(rnd() * 60)) + ':' + pad(Math.floor(rnd() * 60));
    const p = pick(CAT.tech, (x) => tw[x.cat] * (x.cat === 'Power banks' ? pbDemand(d) : 1)); if (dt > NOW || (emptySince[p.name] && d >= emptySince[p.name]) || (jam[p.name] && d >= jam[p.name])) continue;
    const net = p.cat === 'Power banks' ? pbPrice(d) : p.price, paid = r2(net * (1 + TAX)), id = 'T' + (++ono);
    lines.push({ dt, sys: 'Tech', machine: TM, product: p.name, qty: 1, price: net, net, paid, cogs: p.cost, est: 0, order: id }); addDay(d, 'Tech', TM, { u: 1, paid, net, cogs: p.cost }); } }
lines.sort((a, b) => (a.dt < b.dt ? -1 : 1));
// ---- restocks
const restock = [], WHO = ['Driver A', 'Driver B'];
const addR = (m, d, h, who) => restock.push({ machine_id: '', machine: m, type: 'Restock', operator: WHO[who], time: d + ' ' + pad(h) + ':' + pad(5 + Math.floor(rnd() * 50)) + ':00', source: 'platform' });
for (let i = 0; i < dayN - 1; i++) { const d = dstr(i), wd = new Date(ENG.ts(d)).getUTCDay(); if ([1, 3, 5].indexOf(wd) >= 0) ['Mall Food Court', 'Mall Entrance', 'Mall Staff Room'].forEach((m, q) => { if (q < 2 || wd !== 3) addR(m, d, 9 + q, 0); }); }
[['Lakeview College', 4, 2], ['Riverside Office Park', 8, 5], ['Northgate Fitness', 12, 9], ['Pine Ridge Warehouse', 7, 3], ['Maple Street Apartments', 9, 6]].forEach((x) => { for (let i = dayN - 1 - x[2]; i >= 0; i -= x[1]) addR(x[0], dstr(i), 11 + Math.floor(rnd() * 5), 1); });
restock.push({ machine: 'Mall Food Court', type: 'Stock adjusted', operator: 'Driver A', time: '2026-12-18 09:40:00', source: 'platform' });
restock.sort((a, b) => (a.time < b.time ? 1 : -1));
// ---- tech machine stock now, and its loads
const stock = { 'Pocket Power Bank Black': [3, 10], 'Pocket Power Bank White': [2, 10], 'Pocket Power Bank Blue': [5, 6], 'Pocket Power Bank Coral': [0, 6], 'Wireless Earbuds': [4, 6], 'Wired Earbuds USB-C': [6, 10], 'USB-C Cable 6ft': [4, 10], 'Phone Cable 6ft': [0, 10], 'Wall Charger 20W': [3, 6], 'Travel Care Kit': [5, 6], 'Phone Grip Stand': [4, 6], 'Screen Wipes': [6, 6] };
const inv = CAT.tech.map((p, i) => ({ aisleNo: i + 1, productName: p.name, stock: stock[p.name][0], capacity: stock[p.name][1], costPrice: p.cost, pulled_at: NOW, raw: '{}' }));
const loads = []; ['2026-11-20', '2026-12-04', '2026-12-19'].forEach((d) => inv.filter((a, i) => (i + d.charCodeAt(9)) % 3 !== 0).forEach((a) => loads.push({ time: d + ' 10:12', aisle: String(a.aisleNo), product: a.productName, units: 2 + Math.floor(rnd() * 4) })));
['2026-12-23 18:22:10', '2026-12-26 19:05:41', '2026-12-27 16:47:03'].forEach((t, i) => ORDERS.push({ orderNumber: 'F' + i, aisleNo: '5', payStatus: 'refunded', buyTime: t, productName: 'Wireless Earbuds', paidPrice: 24.71 }));
FEED.setOrders(ORDERS);

// ---- engine
const machines = M.map((m) => ({ machine_name: m[0], system: 'Cooler', location: m[0].indexOf('Mall') === 0 ? 'Harbor Point Mall' : m[0] })).concat([{ machine_name: TM, system: 'Tech', location: TM }]);
const fixedCosts = []; for (let i = 0; i < 13; i++) { const m = new Date(Date.UTC(2025, 11 + i, 1)).toISOString().slice(0, 7); fixedCosts.push({ month: m, system: 'Cooler', amount: 232, item: 'Platform service' }, { month: m, system: 'Tech', amount: 35, item: 'Platform service' }); }
// Shelf space the owner typed in for two machines (overrides the estimate)
const pars = [];
[['Northgate Fitness', 10, 14], ['Pine Ridge Warehouse', 9, 12], ['Riverside Office Park', 9, 12]].forEach((c) => lineup[c[0]].forEach((p) => pars.push({ machine: c[0], product: p.name, your_par: p.drink ? c[2] : c[1] })));
const base = { lines, restock, pars, lineup: [], inv, machines, fixedCosts, now: NOW, machineStatus: {} }, S = { trip_cost: 18, max_skip_days: 14 };
let T = ENG.build(Object.assign({}, base, { settings: S }));
const rhythm = FEED.restockRhythm_(lines, restock, loads, T, S, NOW), sd = {};
rhythm.rows.forEach((r) => { if (r.stop !== 'Harbor Point Mall' && r.verdict !== 'No visits logged' && Number(r.rec_gap) !== 7) sd[r.stop] = Number(r.rec_gap); });
T = ENG.build(Object.assign({}, base, { settings: Object.assign({}, S, { stop_days: sd }) }));
T.restock_rhythm = rhythm;
T.tech_phantom = FEED.techPhantom_(null, inv, loads, lines, NOW); T.tech_layout = FEED.techLayout_(T); T.restock_events = FEED.restockEvents_(restock, loads);
const pd = FEED.productDays_(lines); T.plist = pd.plist; T.pdays = pd.pdays;
T.tech_phantom.rows.filter((r) => r.status === 'Likely empty').forEach((r) => T.alerts.rows.push({ severity: 'high', kind: 'Tech slot may be empty', machine: 'Harbor Point Mall (tech)', message: 'Aisle ' + r.aisle + ' ' + r.product + ': the platform says ' + r.tech_stock + ' left but ' + r.why + '. Open it and count.', since: '', value: r.cost_at_risk }));
T.exceptions = { cols: ['issue', 'count', 'amount', 'note'], rows: [{ issue: 'New partially paid orders', count: 3, amount: 11.5, note: 'Card charged less than the items taken' }] };
// ---- stores, orders, billing
T.store_prices = { rows: [] }; CAT.snacks.forEach((p) => p.offers.forEach((o) => T.store_prices.rows.push({ product: p.name, store: o[0], pack_size: o[1], pack_price: o[2], unit_cost: Math.round(o[2] / o[1] * 1e4) / 1e4, buy_as: '' })));
T.store_fees = { rows: [{ store: CAT.stores.C, delivery: 18, pct_fee: 0, note: '' }, { store: CAT.stores.B, delivery: 12, pct_fee: 5, note: '' }, { store: CAT.stores.M, delivery: 0, pct_fee: 0, note: '' }] };
T.home_stock = { cols: ['product', 'on_hand', 'note'], rows: [{ product: 'Trail Mix', on_hand: 14, note: '' }, { product: 'Oat & Honey Bar', on_hand: 22, note: '' }] };
T.purchases = { rows: [{ date: '2026-12-21', store: CAT.stores.C, item: 'Spring Water 16.9oz', packs: 5, units: 200, total: 32 }, { date: '2026-12-21', store: CAT.stores.C, item: 'Classic Potato Chips', packs: 3, units: 150, total: 76.5 }] };
T.club_orders = { rows: ['2026-11-09', '2026-11-19', '2026-11-30', '2026-12-10', '2026-12-21'].map((d, i) => ({ date: d, delivery_type: i % 2 ? 'Standard delivery' : 'Same-day delivery', items_subtotal: [612, 548, 701, 655, 724][i], delivery_fee: i % 2 ? 0 : 8, tip: [15, 10, 15, 12, 15][i], tax: 0, fee_and_tip: 0 })) };
T.price_check = { rows: CAT.snacks.filter((p) => p.offers.length > 1).slice(0, 12).map((p) => { const u = {}; p.offers.forEach((o) => { u[o[0]] = o[2] / o[1]; }); const lab = { [CAT.stores.C]: 'Club', [CAT.stores.B]: 'Depot', [CAT.stores.M]: 'Mart' }; const best = Object.keys(u).sort((a, b) => u[a] - u[b])[0];
  const f = (s) => (u[s] === undefined ? '' : u[s].toFixed(3)); return { product: p.name, club_per_unit: f(CAT.stores.C), depot_per_unit: f(CAT.stores.B), mart_per_unit: f(CAT.stores.M), cheapest: lab[best] }; }) };
const D = Object.keys(daily).sort().map((k) => { const a = daily[k]; Object.keys(a).forEach((c) => { if (typeof a[c] === 'number') a[c] = r2(a[c]); }); return a; });
T.cooler_billing = { rows: D.filter((r) => r.system === 'Cooler' && r.date >= '2026-10-01').map((r) => { const rate = { 'Mall Entrance': .055, 'Mall Food Court': .022, 'Lakeview College': .03 }[r.machine] || .004; return { date: r.date, machine: r.machine, gross_sales: r.collected, unpaid: rnd() < .35 ? r2(r.collected * rate / .35) : 0 }; }) };
const adj = {}; T.cooler_stock_stat = { rows: T.snack_movers.rows.map((r) => { const k = { 'Peanut Butter Cups': .16, 'Energy Drink Berry': .13, 'Beef Stick': .15, 'Mint Gum': .2 }[r.product] || .015 + rnd() * .03; return { product: r.product, sales: r.units_28d, restocked: Math.round(r.units_28d * 1.03), adjusted: Math.round(r.units_28d * k), disposed: rnd() < .15 ? 1 + Math.floor(rnd() * 3) : 0 }; }) };
T.refresh_info = { rows: [{ data_through: LAST, model_built_at: NOW }] };
T.daily = { rows: D };
const out = {};
for (const name of Object.keys(T)) { const cols = T[name].cols && T[name].cols.length ? T[name].cols : (T[name].rows.length ? Object.keys(T[name].rows[0]).filter((k) => k[0] !== '_') : []); out[name] = { cols, rows: T[name].rows.map((r) => cols.map((c) => (r[c] === null || r[c] === undefined ? '' : r[c]))) }; }
out.status = { last_sync: '2026-12-30 13:37:00', data_through: LAST, feeds_built_at: NOW }; out.now = NOW;
const dest = path.join(__dirname, process.argv[2] || '../docs/app/data.json'); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, JSON.stringify(out));
console.log('Sample lines:', lines.length, '| orders:', D.reduce((s, r) => s + r.orders, 0), '| products:', CAT.snacks.length + CAT.tech.length, '| file KB:', Math.round(fs.statSync(dest).size / 1024));
