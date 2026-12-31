/**
 * Vending Intelligence engine: every calculation behind the app, as plain functions.
 * The live version runs on Google Apps Script every 10 minutes; this copy runs in Node on sample data.
 *
 * Input lines: {dt:'YYYY-MM-DD HH:MM:SS', sys:'Cooler'|'Tech', machine, product, qty, price, net, paid, cogs, est, order}
 */
var ENG = (function () {
  var CATALOG = require('./catalog.js');
  var DRINK = { test: function (p) { return !!(CATALOG.byName[p] || {}).drink; } };
  // Python-style rounding (halves go to the even number), so repeated runs match exactly.
  function pyr(x, nd) {
    if (nd === 0) { var f = Math.floor(x); return (x - f === 0.5) ? (f % 2 === 0 ? f : f + 1) : Math.round(x); }
    var m = Math.pow(10, nd), v = x * m, fl = Math.floor(v);
    if (v - fl === 0.5 && (2 * fl + 1) % Math.pow(5, nd) === 0 && (fl + 0.5) / m === x) return (fl % 2 === 0 ? fl : fl + 1) / m; // exact tie: round to even
    return Number(x.toFixed(nd));   // otherwise round the exact binary value
  }
  function r2(x) { return pyr(x, 2); }
  function r1(x) { return pyr(x, 1); }
  function num(x) { return (x === '' || x === null || x === undefined || isNaN(Number(x))) ? 0 : Number(x); }
  function norm(s) { return String(s || '').trim().split(/\s+/).join(' '); }
  function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }); var n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; }
  // Eastern date-time strings are handled as plain calendar times (minute accuracy is plenty here).
  function ts(s) { s = String(s); return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0), +(s.slice(17, 19) || 0)); }
  function str(t) { return new Date(t).toISOString().slice(0, 19).replace('T', ' '); }
  function addDays(dateStr, d) { return str(ts(dateStr) + d * 864e5).slice(0, 10); }
  function daysBetween(a, b) { return (ts(b) - ts(a)) / 864e5; }
  function isoWeekday(dateStr) { var d = new Date(ts(dateStr)).getUTCDay(); return d === 0 ? 7 : d; }
  function weekStart(dateStr) { return addDays(dateStr, -(isoWeekday(dateStr) - 1)); }
  function maxOf(a, f) { var m = ''; a.forEach(function (x) { var v = f(x); if (v > m) m = v; }); return m; }
  function sortBy(a, f) { return a.slice().sort(function (x, y) { var p = f(x), q = f(y); for (var i = 0; i < p.length; i++) { if (p[i] < q[i]) return -1; if (p[i] > q[i]) return 1; } return 0; }); }

  function snackCat(n) { return (CATALOG.byName[norm(n)] || {}).cat || 'Bars & meals'; }
  function techCat(n) { return (CATALOG.byName[norm(n)] || {}).cat || 'Travel & care'; }
  function techLine(n) { return techCat(n) === 'Power banks' ? 'Pocket Power Bank (all colors)' : n.trim(); }
  var CAT_COLS = ['category', 'units', 'sales_ex_tax', 'product_cost', 'gross_profit', 'margin_pct', 'profit_per_item', 'profit_per_dollar_of_stock', 'share_units_pct', 'share_sales_pct', 'share_profit_pct', 'share_stock_budget_pct'];
  var PROD_COLS = ['rank', 'product', 'category', 'units', 'avg_price', 'unit_cost', 'profit_per_item', 'margin_pct', 'profit_per_dollar_of_stock', 'gross_profit'];

  function mix(rows, catfn, keyfn) {
    var cat = {}, prod = {}, catOrder = [], prodOrder = [];
    rows.forEach(function (r) {
      var name = r[0], q = r[1], net = r[2], cogs = r[3];
      var ck = catfn(name); if (!cat[ck]) { cat[ck] = [0, 0, 0, 0]; catOrder.push(ck); }
      var c = cat[ck]; c[0] += q; c[1] += net; if (cogs !== null) { c[2] += net; c[3] += cogs; }
      var pk = keyfn(name); if (!prod[pk]) { prod[pk] = [0, 0, 0, 0]; prodOrder.push(pk); }
      var p = prod[pk]; p[0] += q; p[1] += net; if (cogs !== null) { p[2] += net; p[3] += cogs; }
    });
    var T = [0, 0, 0, 0], GP = 0;
    catOrder.forEach(function (k) { for (var i = 0; i < 4; i++) T[i] += cat[k][i]; GP += cat[k][2] - cat[k][3]; });
    var out = catOrder.map(function (k) {
      var v = cat[k], gp = v[2] - v[3];
      return { category: k, units: Math.floor(v[0]), sales_ex_tax: r2(v[1]), product_cost: r2(v[3]), gross_profit: r2(gp),
        margin_pct: v[2] ? r1(gp / v[2] * 100) : '', profit_per_item: v[0] ? r2(gp / v[0]) : '', profit_per_dollar_of_stock: v[3] ? r2(gp / v[3]) : '',
        share_units_pct: r1(v[0] / T[0] * 100), share_sales_pct: r1(v[1] / T[1] * 100), share_profit_pct: GP ? r1(gp / GP * 100) : '',
        share_stock_budget_pct: T[3] ? r1(v[3] / T[3] * 100) : '' };
    });
    out = sortBy(out, function (r) { return [-r.gross_profit]; });
    var plist = [];
    prodOrder.forEach(function (k) {
      var v = prod[k]; if (!v[3]) return; var gp = v[2] - v[3];
      plist.push({ product: k, category: catfn(k), units: Math.floor(v[0]), avg_price: r2(v[1] / v[0]), unit_cost: r2(v[3] / v[0]),
        profit_per_item: r2(gp / v[0]), margin_pct: r1(gp / v[2] * 100), profit_per_dollar_of_stock: r2(gp / v[3]), gross_profit: r2(gp) });
    });
    plist = sortBy(plist, function (r) { return [-r.gross_profit]; });
    plist.forEach(function (p, i) { p.rank = i + 1; });
    return [out, plist];
  }

  /** Builds every table. inp: {lines, restock, pars, lineup, inv, machines, fixedCosts, now, orders} */
  function build(inp) {
    var T = {};
    var put = function (name, rows, cols) { T[name] = { cols: cols || (rows.length ? Object.keys(rows[0]) : []), rows: rows }; };
    var lines = inp.lines;
    var H = lines.filter(function (l) { return l.sys === 'Cooler'; }), V = lines.filter(function (l) { return l.sys === 'Tech'; });
    var last = maxOf(H, function (l) { return l.dt; }).slice(0, 10);
    var lastAll = maxOf(lines, function (l) { return l.dt; }).slice(0, 10);
    var cut90 = addDays(last, -89), cut90all = addDays(lastAll, -89);

    // ---------- Cooler busy hours (90 days) and top products
    var hrs = {}, ord = {};
    H.forEach(function (l) { if (l.dt.slice(0, 10) < cut90all) return; var k = l.order; if (!ord[k]) ord[k] = { dt: l.dt, paid: 0 }; ord[k].paid += l.paid; });
    Object.keys(ord).forEach(function (k) { var o = ord[k]; var wd = isoWeekday(o.dt), h = +o.dt.slice(11, 13); var key = wd * 100 + h; if (!hrs[key]) hrs[key] = [0, 0]; hrs[key][0]++; hrs[key][1] += o.paid; });
    var names = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat', 7: 'Sun' };
    put('cooler_hours_90d', Object.keys(hrs).map(Number).sort(function (a, b) { return a - b; }).map(function (k) {
      return { weekday_num: Math.floor(k / 100), weekday: names[Math.floor(k / 100)], hour: k % 100, orders: hrs[k][0], collected: r2(hrs[k][1]) }; }),
      ['weekday_num', 'weekday', 'hour', 'orders', 'collected']);
    var tp = {}, lastPrice = {};
    H.forEach(function (l) { if (!lastPrice[l.product] || l.dt > lastPrice[l.product][0]) lastPrice[l.product] = [l.dt, l.price];
      if (l.dt.slice(0, 10) < cut90all) return; var p = tp[l.product] || (tp[l.product] = [0, 0, {}]); p[0] += l.qty; p[1] += l.paid; p[2][l.order] = 1; });
    var tpr = Object.keys(tp).map(function (k) { return { product: k, units: r2(tp[k][0]), collected: r2(tp[k][1]), orders: Object.keys(tp[k][2]).length, current_price: lastPrice[k][1] }; });
    tpr = sortBy(tpr, function (r) { return [-r.collected]; }).slice(0, 25); tpr.forEach(function (r, i) { r.rank = i + 1; });
    put('cooler_top_products_90d', tpr, ['rank', 'product', 'units', 'collected', 'orders', 'current_price']);

    // ---------- machines
    var lastSale = {}; lines.forEach(function (l) { if (!lastSale[l.machine] || l.dt > lastSale[l.machine]) lastSale[l.machine] = l.dt; });
    put('machines', inp.machines.map(function (m) { return { machine: m.machine_name, system: m.system, location: m.location, restricted: m.system === 'Tech' ? 1 : 0,
      online_status: ((inp.machineStatus || {})[m.machine_name] || {}).status || 'not reported', subscription_expires: ((inp.machineStatus || {})[m.machine_name] || {}).expires || '', last_sale: lastSale[m.machine_name] || '' }; }));

    // ---------- category mix and product profit (90 days)
    var srows = H.filter(function (l) { return l.dt.slice(0, 10) >= cut90 && l.net !== null; }).map(function (l) { return [l.product, l.qty, l.net, l.cogs]; });
    var sm = mix(srows, snackCat, function (n) { return n.trim(); });
    put('snack_categories_90d', sm[0], CAT_COLS); put('snack_products_90d', sm[1].slice(0, 40), PROD_COLS);
    var vrows = V.filter(function (l) { return l.dt.slice(0, 10) >= cut90; }).map(function (l) { return [l.product, l.qty, num(l.net), num(l.cogs)]; });
    var vm = mix(vrows, techCat, techLine);
    put('tech_categories_90d', vm[0], CAT_COLS); put('tech_products_90d', vm[1].slice(0, 15), PROD_COLS);

    // ---------- monthly units (last 12 months)
    var mon = {}, months = {};
    lines.forEach(function (l) { var m = l.dt.slice(0, 7), s = l.sys === 'Cooler' ? 'Snacks & drinks' : 'Tech machine'; months[m] = 1; var k = m + '|' + s; mon[k] = mon[k] || [0, 0]; mon[k][0] += l.qty; mon[k][1] += l.paid; });
    var mlist = Object.keys(months).sort().slice(-12), mu = [];
    mlist.forEach(function (m) { ['Snacks & drinks', 'Tech machine'].forEach(function (s) { var v = mon[m + '|' + s] || [0, 0]; mu.push({ month: m, system: s, units: Math.floor(v[0]), collected: r2(v[1]) }); }); });
    put('monthly_units', mu, ['month', 'system', 'units', 'collected']);

    // ---------- tech slots (latest Tech stock) and lost sales
    var vnorm = function (n) { return String(n).toLowerCase().replace(/[^a-z0-9]/g, ''); };
    var cut60 = addDays(last, -59), sold60 = {};
    V.forEach(function (l) { if (l.dt.slice(0, 10) >= cut60) { var k = vnorm(l.product); sold60[k] = (sold60[k] || 0) + l.qty; } });
    var slots = (inp.inv || []).map(function (a) {
      var cur = Math.floor(num(a.stock)), mx = Math.floor(num(a.capacity)), wk = (sold60[vnorm(a.productName)] || 0) / 60 * 7;
      return { slot: Math.floor(num(a.aisleNo)), product: String(a.productName).trim(), category: techCat(a.productName), in_machine: cur, slot_max: mx, to_fill: Math.max(0, mx - cur),
        unit_cost: r2(num(a.costPrice)), cost_to_fill: r2(Math.max(0, mx - cur) * num(a.costPrice)), sold_per_week: r1(wk),
        status: cur === 0 ? 'Empty' : (cur < wk * 2 ? 'Low' : 'OK'), snapshot: a.pulled_at };
    });
    slots = sortBy(slots, function (r) { return [r.slot]; });
    put('tech_slots', slots, ['slot', 'product', 'category', 'in_machine', 'slot_max', 'to_fill', 'unit_cost', 'cost_to_fill', 'sold_per_week', 'status', 'snapshot']);
    var LASTD = lastAll, cu = {}, cs = {}, cc = {};
    V.forEach(function (l) { if (daysBetween(l.dt.slice(0, 10), LASTD) >= 180) return; var c = techCat(l.product); cu[c] = (cu[c] || 0) + l.qty; cs[c] = (cs[c] || 0) + num(l.net); cc[c] = (cc[c] || 0) + num(l.cogs); });
    var cats = {}; slots.forEach(function (s) { cats[s.category] = 1; });
    put('tech_lost_sales', Object.keys(cats).sort().map(function (c) {
      var mine = slots.filter(function (s) { return s.category === c; }), empty = mine.filter(function (s) { return s.in_machine === 0; }).length;
      var low = mine.filter(function (s) { return s.status === 'Low'; }).length, perWk = (cu[c] || 0) / (180 / 7), perAisle = mine.length ? perWk / mine.length : 0;
      var price = cu[c] ? cs[c] / cu[c] : 0, pi = cu[c] ? (cs[c] - cc[c]) / cu[c] : 0, lu = perAisle * empty;
      return { category: c, aisles: mine.length, empty_aisles: empty, low_aisles: low, normal_units_per_week: r1(perWk), lost_units_per_week: r1(lu),
        lost_sales_per_week: r2(lu * price), lost_profit_per_week: r2(lu * pi) };
    }), ['category', 'aisles', 'empty_aisles', 'low_aisles', 'normal_units_per_week', 'lost_units_per_week', 'lost_sales_per_week', 'lost_profit_per_week']);

    // ---------- tech mix by period
    var vmix = [];
    [['30', 30], ['90', 90], ['all', null]].forEach(function (pp) {
      var c0 = pp[1] ? addDays(last, -(pp[1] - 1)) : '0000', a = {};
      V.forEach(function (l) { if (l.dt.slice(0, 10) >= c0) { var k = techCat(l.product); a[k] = a[k] || [0, 0]; a[k][0] += l.qty; a[k][1] += num(l.cogs); } });
      var TU = 0, TC = 0; Object.keys(a).forEach(function (k) { TU += a[k][0]; TC += a[k][1]; });
      sortBy(Object.keys(a), function (k) { return [-a[k][1]]; }).forEach(function (k) { var v = a[k];
        vmix.push({ period: pp[0], category: k, units: Math.floor(v[0]), product_cost: r2(v[1]), unit_cost: v[0] ? r2(v[1] / v[0]) : '',
          share_units_pct: TU ? r1(v[0] / TU * 100) : 0, share_budget_pct: TC ? r1(v[1] / TC * 100) : 0 }); });
    });
    put('tech_mix_periods', vmix, ['period', 'category', 'units', 'product_cost', 'unit_cost', 'share_units_pct', 'share_budget_pct']);

    // ---------- tech price weeks and periods
    var wk = {};
    V.forEach(function (l) { var ws = weekStart(l.dt.slice(0, 10)); var x = wk[ws] || (wk[ws] = { units: 0, sales: 0, cost: 0, other: 0, prices: {} });
      if (techCat(l.product) === 'Power banks') { x.units += l.qty; x.sales += num(l.net); x.cost += num(l.cogs); var p = r2(l.price); x.prices[p] = (x.prices[p] || 0) + l.qty; } else x.other += l.qty; });
    var weeks = Object.keys(wk).sort().map(function (ws) { var x = wk[ws], best = '', bq = -1;
      Object.keys(x.prices).forEach(function (p) { if (x.prices[p] > bq) { bq = x.prices[p]; best = Number(p); } });
      return { week_start: ws, tech_price: best, techs_sold: Math.floor(x.units), sales_ex_tax: r2(x.sales), cost: r2(x.cost), profit: r2(x.sales - x.cost),
        cost_per_tech: x.units ? r2(x.cost / x.units) : '', other_items_sold: Math.floor(x.other), price_period: '' }; });
    var runs = [];
    weeks.forEach(function (w) { if (w.tech_price === '') return; if (runs.length && runs[runs.length - 1].price === w.tech_price) runs[runs.length - 1].w.push(w); else runs.push({ price: w.tech_price, w: [w] }); });
    var merged = [];
    runs.forEach(function (r) { var m = merged[merged.length - 1];
      if (m && r.w.length === 1 && m.w.length > 1) { m.w = m.w.concat(r.w); return; }
      if (m && m.price === r.price) { m.w = m.w.concat(r.w); return; } merged.push(r); });
    var eras = merged.map(function (r) { var W = r.w, n = W.length, u = 0, s = 0, c = 0, o = 0;
      W.forEach(function (x) { u += x.techs_sold; s += x.sales_ex_tax; c += x.cost; o += x.other_items_sold; x.price_period = '$' + Number(r.price).toFixed(2); });
      return { price: r.price, from_week: W[0].week_start, to_week: W[n - 1].week_start, weeks: n, techs_per_week: r1(u / n), avg_price: u ? r2(s / u) : '',
        cost_per_tech: u ? r2(c / u) : '', profit_per_tech: u ? r2((s - c) / u) : '', profit_per_week: r2((s - c) / n), sales_per_week: r2(s / n), other_items_per_week: r1(o / n) }; });
    put('tech_price_weeks', weeks); put('tech_price_periods', eras);

    // ---------- snack movers (28 days vs the 56 before)
    var mv = {};
    H.forEach(function (l) { var d = daysBetween(l.dt.slice(0, 10), LASTD); if (d > 84) return; var x = mv[l.product] || (mv[l.product] = { un: 0, up: 0, sn: 0, cn: 0, sp: 0, cp: 0, last: '' });
      if (l.dt.slice(0, 10) > x.last) x.last = l.dt.slice(0, 10);
      if (d < 28) { x.un += l.qty; x.sn += num(l.net); x.cn += num(l.cogs); } else { x.up += l.qty / 2; x.sp += num(l.net) / 2; x.cp += num(l.cogs) / 2; } });
    var TN = 0, TP = 0; Object.keys(mv).forEach(function (k) { TN += mv[k].un; TP += mv[k].up; }); var base = TP ? TN / TP : 1;
    var movers = [];
    Object.keys(mv).forEach(function (n) { var x = mv[n]; if (x.un + x.up < 6) return;
      var ch = x.up > 0 ? r1((x.un / x.up - 1) * 100) : null, rel = (x.up > 0 && base > 0) ? r1((x.un / x.up / base - 1) * 100) : null;
      var gn = x.sn - x.cn, gpv = x.sp - x.cp, tag;
      if (rel !== null && rel <= -35 && x.up >= 8) tag = 'Falling'; else if (rel !== null && rel >= 35 && x.un >= 8) tag = 'Rising'; else if (x.un <= 4) tag = 'Slow seller'; else tag = 'Steady';
      movers.push({ product: n, category: snackCat(n), units_28d: Math.floor(x.un), units_prev_28d: r1(x.up), change_pct: ch === null ? '' : ch, vs_overall_pct: rel === null ? '' : rel,
        profit_28d: r2(gn), profit_prev_28d: r2(gpv), profit_change: r2(gn - gpv), last_sold: x.last, trend: tag }); });
    put('snack_movers', sortBy(movers, function (r) { return [r.profit_change]; }));

    // ---------- snack price changes (per machine and product)
    var pw = {};
    H.forEach(function (l) { if (daysBetween(l.dt.slice(0, 10), LASTD) > 400) return; var ws = weekStart(l.dt.slice(0, 10)), k = l.machine + '\u0001' + l.product;
      var W = pw[k] || (pw[k] = {}); var x = W[ws] || (W[ws] = { u: 0, s: 0, c: 0, p: {} }); x.u += l.qty; x.s += num(l.net); x.c += num(l.cogs); var p = r2(l.price); x.p[p] = (x.p[p] || 0) + l.qty; });
    var mode = function (o) { var best = null, bq = -1; Object.keys(o).forEach(function (p) { if (o[p] > bq) { bq = o[p]; best = Number(p); } }); return best; };
    var pchg = [];
    Object.keys(pw).forEach(function (key) { var W = pw[key], mc = key.split('\u0001')[0], n = key.split('\u0001')[1];
      var prices = Object.keys(W).sort().filter(function (k) { return Object.keys(W[k].p).length; }).map(function (k) { return [k, mode(W[k].p)]; });
      for (var i = 2; i < prices.length; i++) { var k = prices[i][0], p = prices[i][1], pp = prices[i - 1][1];
        if (p === pp || p <= 0 || pp <= 0 || prices[i - 2][1] !== pp) continue;
        var same = prices.slice(i, i + 3).filter(function (x) { return x[1] === p; }).length; if (same < Math.min(2, prices.length - i)) continue;
        var allw = []; for (var j = -4; j < 4; j++) allw.push(addDays(k, 7 * j));
        var bef = allw.slice(0, 4).map(function (kk) { return W[kk] || { u: 0, s: 0, c: 0 }; }), aft = allw.slice(4).filter(function (kk) { return kk <= LASTD; }).map(function (kk) { return W[kk] || { u: 0, s: 0, c: 0 }; });
        var na = Math.max(1, aft.length), sum = function (a, f) { return a.reduce(function (t, x) { return t + f(x); }, 0); };
        var ub = sum(bef, function (x) { return x.u; }) / 4, ua = sum(aft, function (x) { return x.u; }) / na, gb = sum(bef, function (x) { return x.s - x.c; }) / 4, ga = sum(aft, function (x) { return x.s - x.c; }) / na;
        if (ub + ua < 3) continue;
        pchg.push({ machine: mc, product: n, changed_week: k, old_price: pp, new_price: p, units_per_week_before: r1(ub), units_per_week_after: r1(ua), profit_per_week_before: r2(gb), profit_per_week_after: r2(ga),
          weeks_after: na, result: ga > gb * 1.05 ? 'More profit' : (ga < gb * 0.95 ? 'Less profit' : 'About the same') }); } });
    put('snack_price_changes', pchg.map(function (r, i) { return [r, i]; }).sort(function (a, b) { return a[0].changed_week < b[0].changed_week ? 1 : (a[0].changed_week > b[0].changed_week ? -1 : a[1] - b[1]); }).map(function (x) { return x[0]; }));

    // ---------- restock visits and snack machine refill status
    var log = (inp.restock || []).filter(function (r) { return r.type === 'Restock'; });
    var vis = [];
    if (log.length) {
      var byDays = {}, morder = [];
      log.forEach(function (r) { if (!byDays[r.machine]) { byDays[r.machine] = {}; morder.push(r.machine); } byDays[r.machine][String(r.time).slice(0, 10)] = 1; });
      var end = maxOf(log, function (r) { return String(r.time).slice(0, 10); }), start = addDays(end, -29);
      vis = morder.map(function (m) { var d = Object.keys(byDays[m]), c = d.filter(function (x) { return x >= start; }).length;
        return { machine: m, last_restock: d.sort().slice(-1)[0], visits_last_30_days: c, days_between_visits: r1(30 / Math.max(1, c)) }; });
      vis = sortBy(vis, function (r) { return [-r.visits_last_30_days]; });
    }
    put('restock_visits', vis, ['machine', 'last_restock', 'visits_last_30_days', 'days_between_visits']);
    var lastR = {}; log.forEach(function (r) { if (!lastR[r.machine] || r.time > lastR[r.machine]) lastR[r.machine] = String(r.time); });
    var gapOf = {}; vis.forEach(function (v) { gapOf[v.machine] = v.days_between_visits; });
    var nowH = maxOf(H, function (l) { return l.dt; });
    var since = {}; H.forEach(function (l) { var lr = lastR[l.machine]; if (!lr || l.dt <= lr) return; var a = since[l.machine] || (since[l.machine] = [0, 0, 0]); a[0] += l.qty; a[1] += num(l.cogs); a[2] += num(l.net); });
    var sref = Object.keys(lastR).map(function (mn) { var d = daysBetween(lastR[mn], nowH), gap = Math.min(gapOf[mn] !== undefined ? gapOf[mn] : 7, 7), a = since[mn] || [0, 0, 0];
      var st = (d >= gap && a[0] >= 10) ? 'Restock now' : ((d >= 0.75 * gap && a[0] >= 8) ? 'Restock soon' : 'OK');
      return { machine: mn, last_restock: lastR[mn], days_since: r1(d), usual_gap_days: gap, items_sold_since: Math.floor(a[0]), cost_to_refill: r2(a[1]), sales_since: r2(a[2]), status: st, as_of: nowH }; });
    var so = { 'Restock now': 0, 'Restock soon': 1, 'OK': 2 };
    put('snack_refill', sortBy(sref, function (r) { return [so[r.status], -r.cost_to_refill]; }));

    // ---------- product-by-product refill lines (owner rules) + next restock + packing list
    var refill = refillLines(H, inp.restock || [], inp.pars || [], inp.lineup || []);
    put('refill_lines', refill.rows, ['machine', 'product', 'type', 'par', 'par_source', 'left_est', 'pct_full', 'due', 'qty', 'sold_per_week', 'as_of']);
    put('par_estimates', refill.parRows, ['machine', 'product', 'type', 'estimated_par', 'your_par', 'sold_per_week']);
    var plan = nextRestock(refill, lastR, gapOf, H, inp.now, inp.settings);
    put('next_restock', plan.machines); put('pack_list', plan.pack);

    // ---------- alerts: quiet machines, empty tech slots
    put('alerts', alerts(lines, inp.now, slots, plan.machines), ['severity', 'kind', 'machine', 'message', 'since', 'value']);

    // ---------- fixed costs
    var fc = {}, fi = {}, fo = [];
    (inp.fixedCosts || []).forEach(function (r) { var k = r.month + '|' + r.system; if (!(k in fc)) { fc[k] = 0; fi[k] = []; fo.push(k); } fc[k] += num(r.amount); fi[k].push(r.item); });
    put('fixed_costs', fo.sort().map(function (k) { return { month: k.split('|')[0], system: k.split('|')[1], amount: r2(fc[k]), items: fi[k].join(' + ') }; }), ['month', 'system', 'amount', 'items']);
    return T;
  }

  function refillLines(H, restock, pars, lineupRows) {
    var rest = {};
    restock.forEach(function (r) { if (r.type === 'Restock') { (rest[r.machine] = rest[r.machine] || {})[String(r.time)] = 1; } });
    Object.keys(rest).forEach(function (k) { rest[k] = Object.keys(rest[k]).sort(); });
    var sales = {}, lastSale = '';
    H.forEach(function (l) { var k = l.machine + '\u0001' + norm(l.product); (sales[k] = sales[k] || []).push([l.dt, l.qty]); if (l.dt > lastSale) lastSale = l.dt; });
    var nowT = ts(lastSale), since60 = str(nowT - 60 * 864e5), since30 = str(nowT - 30 * 864e5);
    var lineup = {};
    Object.keys(sales).forEach(function (k) { if (sales[k].some(function (e) { return e[0] >= since30; })) { var p = k.split('\u0001'); (lineup[p[0]] = lineup[p[0]] || {})[p[1]] = 1; } });
    lineupRows.forEach(function (r) { (lineup[r.machine] = lineup[r.machine] || {})[norm(r.product)] = 1; });
    var yours = {};
    pars.forEach(function (r) { var v = String(r.your_par || '').trim(); if (v && !isNaN(Number(v))) yours[r.machine + '\u0001' + norm(r.product)] = Math.floor(Number(v)); });
    var rows = [], parRows = [];
    Object.keys(lineup).sort().forEach(function (m) {
      var R = rest[m] || [], gaps = [];
      for (var i = 1; i < R.length; i++) gaps.push(daysBetween(R[i - 1], R[i]));
      var gap = gaps.length ? median(gaps) : 7.0;
      Object.keys(lineup[m]).sort().forEach(function (p) {
        var ev = sales[m + '\u0001' + p] || [], drink = DRINK.test(p);
        var wk = ev.filter(function (e) { return e[0] >= since60; }).reduce(function (t, e) { return t + e[1]; }, 0) / (60 / 7);
        var between = [];
        for (var i = 1; i < R.length; i++) { if (R[i - 1] >= since60) { var a = R[i - 1], b = R[i]; between.push(ev.filter(function (e) { return a <= e[0] && e[0] < b; }).reduce(function (t, e) { return t + e[1]; }, 0)); } }
        var perGap = wk / 7 * gap;
        var est = Math.floor(Math.max(between.length ? Math.max.apply(null, between) : 0, Math.ceil(perGap * 2), drink ? 6 : 4));
        var key = m + '\u0001' + p, par = (key in yours) ? yours[key] : est, src = (key in yours) ? 'yours' : 'estimate';
        parRows.push({ machine: m, product: p, type: drink ? 'drink' : 'snack', estimated_par: est, your_par: (key in yours) ? yours[key] : '', sold_per_week: r1(wk) });
        var level = par, start = R.length ? R[0] : lastSale, marks = R.slice(1).concat([null]);
        for (var j = 0; j < marks.length; j++) { var nxt = marks[j];
          var sold = ev.filter(function (e) { return e[0] >= start && (nxt === null || e[0] < nxt); }).reduce(function (t, e) { return t + e[1]; }, 0);
          level = Math.max(0, level - sold); if (nxt === null) break;
          if ((drink && level < 0.85 * par) || (!drink && level < 0.5 * par)) level = par; start = nxt; }
        var due = drink ? level < 0.85 * par : level < 0.5 * par;
        rows.push({ machine: m, product: p, type: drink ? 'drink' : 'snack', par: par, par_source: src, left_est: Math.floor(level), pct_full: par ? pyr(level / par * 100, 0) : '',
          due: due ? 'yes' : 'no', qty: due ? Math.floor(par - level) : 0, sold_per_week: r1(wk), as_of: lastSale.slice(0, 16), _level: level, _rate: wk / 7, _drink: drink });
      });
    });
    return { rows: rows, parRows: parRows, lastSale: lastSale };
  }

  /**
   * Restock plan by STOP (a site, or a group of machines filled on the same trip).
   * Rules: grouped sites follow their fixed days (Harbor Point Mall: Mon/Wed/Fri); other machines are due a week after
   * their last restock. A trip is moved earlier only when the profit lost to empty products before the due day would be
   * more than the trip costs, and a due trip is pushed a week when what it would refill earns less than two trips' cost.
   */
  var DEFAULT_SETTINGS = { trip_cost: 15, groups: { 'Harbor Point Mall': ['Mall Food Court', 'Mall Entrance', 'Mall Staff Room'] }, group_days: { 'Harbor Point Mall': [1, 3, 5] }, weekly_days: 7, max_skip_days: 14 };
  function nextRestock(refill, lastR, gapOf, H, nowStr, settings) {
    var S = {}; Object.keys(DEFAULT_SETTINGS).forEach(function (k) { S[k] = DEFAULT_SETTINGS[k]; }); Object.keys(settings || {}).forEach(function (k) { S[k] = settings[k]; });
    var dataNow = refill.lastSale, now = nowStr && nowStr > dataNow ? nowStr : dataNow, today = now.slice(0, 10);
    var sinceData = Math.max(0, daysBetween(dataNow, now));
    // profit per item by machine+product (last 90 days), falling back to the product, then $1
    var cut = str(ts(dataNow) - 90 * 864e5), pm = {}, pp = {};
    H.forEach(function (l) { if (l.dt < cut || l.net === null || l.cogs === null || !l.qty) return; var g = l.net - l.cogs;
      var k = l.machine + '\u0001' + norm(l.product); pm[k] = pm[k] || [0, 0]; pm[k][0] += g; pm[k][1] += l.qty;
      var q = norm(l.product); pp[q] = pp[q] || [0, 0]; pp[q][0] += g; pp[q][1] += l.qty; });
    var unitProfit = function (m, p) { var a = pm[m + '\u0001' + p] || pp[p]; return a && a[1] ? Math.max(0, a[0] / a[1]) : 1; };
    var costOf = {}; H.forEach(function (l) { if (l.cogs !== null && l.qty > 0) costOf[norm(l.product)] = l.cogs / l.qty; });
    var stopOf = function (m) { var g = Object.keys(S.groups).filter(function (k) { return S.groups[k].indexOf(m) >= 0; })[0]; return g || m; };
    var byStop = {}; refill.rows.forEach(function (r) { (byStop[stopOf(r.machine)] = byStop[stopOf(r.machine)] || []).push(r); });
    var stops = [], pack = [];
    var lostBy = function (items, d) { return items.reduce(function (t, r) { return t + Math.max(0, r._rate * (d + sinceData) - r._level) * unitProfit(r.machine, r.product); }, 0); };
    var refillValue = function (items, d) { var v = 0, q = 0, c = 0, list = [];
      items.forEach(function (r) { var proj = Math.max(0, r._level - r._rate * (d + sinceData)), th = (r._drink ? 0.85 : 0.5) * r.par;
        if (proj < th) { var n = Math.ceil(r.par - proj); if (n <= 0) return; q += n; v += n * unitProfit(r.machine, r.product); var uc = costOf[norm(r.product)]; c += uc ? uc * n : 0; list.push([r, n, proj, uc]); } });
      return { profit: v, units: q, cost: c, list: list }; };
    var dayOf = function (k) { return addDays(today, k); };
    Object.keys(byStop).sort().forEach(function (stop) {
      var items = byStop[stop], machines = {}; items.forEach(function (r) { machines[r.machine] = 1; });
      var ms = Object.keys(machines), last = ms.map(function (m) { return lastR[m] || ''; }).sort().slice(-1)[0];
      var isGroup = !!S.groups[stop], due, why;
      if (isGroup) { var days = S.group_days[stop] || [1, 3, 5], k0 = 0;
        for (var k = 0; k < 8; k++) { var wd = isoWeekday(dayOf(k)); if (days.indexOf(wd) >= 0 && (k > 0 || +now.slice(11, 13) < 14)) { k0 = k; break; } }
        due = k0; why = 'regular ' + days.map(function (d) { return ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][d]; }).join('/') + ' visit'; }
      else { var gapD = (S.stop_days && S.stop_days[stop]) || S.weekly_days; due = last ? Math.max(0, Math.ceil(gapD - daysBetween(last.slice(0, 10), today))) : 0; why = gapD === 7 ? 'weekly visit' : 'every ' + gapD + ' days (best rhythm)'; }
      // bring forward if empty products would lose more profit than a trip costs
      var visit = due, reason = why;
      if (!isGroup && lostBy(items, due) >= S.trip_cost) {
        for (var e = 0; e <= due; e++) { if (lostBy(items, e) > 0.5) { visit = e; break; } }
        reason = 'products running out (about $' + Math.round(lostBy(items, due)) + ' profit lost if you wait for the weekly visit)'; }
      // skip a light trip: refill must earn at least two trips' cost
      var rv = refillValue(items, visit), skipped = false;
      if (!isGroup && reason === why && rv.profit < 2 * S.trip_cost) {
        var gone = last ? daysBetween(last.slice(0, 10), today) : 99;
        if (gone + 7 <= S.max_skip_days || rv.profit < S.trip_cost) { visit = visit + 7; skipped = true; reason = 'skip this week: refilling now only earns about $' + Math.round(rv.profit); rv = refillValue(items, visit); }
        else { reason = 'low value (about $' + Math.round(rv.profit) + '): do it when you are passing by'; skipped = 'optional'; } }
      rv.list.forEach(function (x) { var r = x[0];
        pack.push({ stop: stop, machine: r.machine, visit_date: dayOf(visit), product: r.product, type: r.type, qty_to_bring: x[1], now_est: Math.floor(Math.max(0, r._level - r._rate * sinceData)), par: r.par, unit_cost: x[3] ? r2(x[3]) : '' }); });
      stops.push({ stop: stop, machines: ms.join(', '), next_visit: dayOf(visit), days_from_now: visit, reason: reason, skipped: skipped === 'optional' ? 'optional' : (skipped ? 'yes' : ''), last_restock: last,
        products_to_bring: rv.list.length, units_to_bring: rv.units, est_cost: r2(rv.cost), refill_profit: r2(rv.profit), profit_at_risk: r2(lostBy(items, visit)), as_of: now.slice(0, 16),
        machine: ms.length === 1 ? ms[0] : stop });
    });
    stops = sortBy(stops, function (r) { return [r.next_visit, -r.refill_profit]; });
    pack = sortBy(pack, function (r) { return [r.visit_date, r.stop, r.machine, r.type, -r.qty_to_bring]; });
    return { machines: stops, pack: pack };
  }

  /** Quiet machines (no sale for much longer than usual at this time of week), empty tech slots, overdue restocks. */
  function alerts(lines, nowStr, slots, plan) {
    var out = [], now = ts(nowStr), from = now - 56 * 864e5, prof = {}, lastSale = {}, orders = {};
    lines.forEach(function (l) { var t = ts(l.dt); if (!lastSale[l.machine] || l.dt > lastSale[l.machine]) lastSale[l.machine] = l.dt;
      if (t < from) return; var k = l.machine + '|' + l.order; if (orders[k]) return; orders[k] = 1;
      var d = new Date(t), h = d.getUTCDay() * 24 + d.getUTCHours(); prof[l.machine] = prof[l.machine] || {}; prof[l.machine][h] = (prof[l.machine][h] || 0) + 1 / 8; });
    var newest = Object.keys(lastSale).reduce(function (a, m) { return lastSale[m] > a ? lastSale[m] : a; }, '');
    if (newest && now - ts(newest) < 3 * 36e5) Object.keys(lastSale).forEach(function (m) { var ls = ts(lastSale[m]); if (now - ls > 30 * 864e5) return;
      var exp = 0; for (var t = ls + 36e5; t <= now; t += 36e5) { var d = new Date(t); exp += (prof[m] || {})[d.getUTCDay() * 24 + d.getUTCHours()] || 0; }
      var hrs = (now - ls) / 36e5;
      if (exp >= 6) out.push({ severity: exp >= 12 ? 'high' : 'medium', kind: 'Quiet machine', machine: m, message: 'No sales for ' + Math.round(hrs) + ' hours; it usually makes about ' + Math.round(exp) + ' sales in that time. Check it is online and stocked.', since: lastSale[m], value: Math.round(exp) }); });
    var empty = (slots || []).filter(function (s) { return s.status === 'Empty'; });
    if (empty.length) out.push({ severity: empty.length >= 4 ? 'high' : 'medium', kind: empty.length + ' empty tech slot' + (empty.length > 1 ? 's' : ''), machine: 'Harbor Point Mall',
      message: empty.map(function (s) { return '#' + s.slot + ' ' + s.product; }).join(', '), since: empty[0].snapshot, value: empty.length });
    var due = (plan || []).filter(function (p) { return p.days_from_now === 0 && !p.skipped; });
    if (due.length) out.push({ severity: 'medium', kind: 'Restock today', machine: '', message: due.map(function (p) { return p.stop + ' (' + p.units_to_bring + ' items)'; }).join(', '), since: '', value: due.length });
    var rank = { high: 0, medium: 1, low: 2 };
    return sortBy(out, function (r) { return [rank[r.severity], r.kind, r.machine]; });
  }

  return { build: build, snackCat: snackCat, techCat: techCat, r2: r2, num: num, norm: norm, ts: ts, str: str };
})();
if (typeof module !== 'undefined') module.exports = ENG;
