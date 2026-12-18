/* reg.js: the regression task, Parts 1 to 4. */
const Reg = (function () {
  'use strict';
  const C = Charts.COLORS, $ = UI.$, on = UI.on;
  const VARS = [
    { key: 'sale_price', label: 'Sale price', type: 'Numeric', units: 'U.S. dollars', def: 'Price paid for the home. The output. The models work in thousands of dollars.' },
    { key: 'gross_sqft', label: 'Gross square feet', type: 'Numeric', units: 'Square feet', def: 'Total floor area of the building.' },
    { key: 'land_sqft', label: 'Land square feet', type: 'Numeric', units: 'Square feet', def: 'Area of the lot.' },
    { key: 'year_built', label: 'Year built', type: 'Numeric', units: 'Calendar year', def: 'Year the building was constructed.' },
    { key: 'borough', label: 'Borough', type: 'Categorical', units: 'None', def: 'Bronx, Brooklyn, Queens, or Staten Island.' }
  ];
  const NUM = VARS.filter(v => v.type === 'Numeric');
  const BOROUGHS = ['Queens', 'Staten Island', 'Brooklyn', 'Bronx'];
  const BCOL = { Queens: C.series[0], 'Staten Island': C.series[1], Brooklyn: C.series[2], Bronx: C.series[3] };
  const CURVE_COL = [C.series[0], C.series[1], C.series[2], C.series[3], '#191919'];
  const COEF_COL = [C.series[0], C.series[1], C.series[2], C.series[3], C.series[4], '#666666'];
  const LIN_NAMES = ['Gross sqft', 'Land sqft', 'Year built', 'Bronx', 'Brooklyn', 'Staten Island'];
  const POLY_NAMES = ['x', 'x²', 'x³', 'x⁴'];
  const D = Setup.DEFAULTS;

  let cols, data, res, tune, keyVar, polyCache = {};
  const S = { seed: D.seed, share: D.share, K: D.K, knots: D.knots, curves: [true, false, false, true, true], pva: '5' };
  const G = { model: '1', a: null, b: null, eta: 0.1, steps: 25 };
  const T = { model: 'poly', pen: 'ridge', idx: 0, deg: 0 };
  const label = k => VARS.find(v => v.key === k).label;
  const yk = () => data.y;                       // price in $ thousands

  /* ------------------------------------------------ Part 1 */
  function renderCard() {
    $('r1-card').innerHTML = UI.table(['', ''], [
      ['Source', 'New York City Department of Finance, Rolling Sales files, distributed on Kaggle as "NYC Property Sales" (CC0 public domain)'],
      ['Collected', 'Administrative record of every property sale, 1 September 2016 to 31 August 2017'],
      ['One row is', 'One sale of a one-family home'],
      ['Rows × columns', UI.int(cols.sale_price.length) + ' × ' + VARS.length + ' (a seeded random sample of the 12,338 usable one-family sales)'],
      ['Kept', 'One-family dwellings in four boroughs, sold for $100,000 to $5,000,000, with floor area, lot area, and year built recorded']
    ]);
    $('r1-vars').innerHTML = UI.table(['Variable', 'Type', 'Units', 'Definition'], VARS.map(v => [v.label, v.type, v.units, v.def]));
  }
  function renderDist() {
    const key = $('r1-var').value, bins = +$('r1-bins').value, v = cols[key];
    $('r1-bins-v').textContent = bins;
    if (key === 'borough') {
      const counts = BOROUGHS.map(b => v.filter(x => x === b).length);
      Charts.groupedBars($('r1-hist'), BOROUGHS.map((b, i) => ({ label: b, values: [counts[i]] })), [{ label: 'Number of sales', color: C.train }], { ylab: 'Number of sales', labels: true, tipfmt: UI.int, h: 330 });
      $('r1-stats').innerHTML = UI.table(['Borough', { t: 'Sales', num: 1 }, { t: 'Share', num: 1 }], BOROUGHS.map((b, i) => [b, { t: UI.int(counts[i]), num: 1 }, { t: UI.pct(counts[i] / v.length), num: 1 }]));
      return;
    }
    const d = UI.describe(v), c = Charts.binCounts(v, d.min, d.max, bins), w = (d.max - d.min) / bins;
    const f = Charts.frame({ h: 330, x: [d.min, d.max], y: [0, Math.max.apply(null, c) * 1.08], xlab: label(key), ylab: 'Number of sales' });
    c.forEach((n, i) => f.rect(d.min + i * w, d.min + (i + 1) * w, 0, n, { fill: C.train, gap: 1, tip: Charts.fmt(d.min + i * w) + ' to ' + Charts.fmt(d.min + (i + 1) * w) + ': ' + n + ' sales' }));
    f.vline(d.mean, { label: 'mean', color: C.ink }).vline(d.median, { label: 'median', dash: '5 4', color: C.ink, row: 1, left: true });
    f.render($('r1-hist'), [{ label: 'Mean', color: C.ink, shape: 'line' }, { label: 'Median', color: C.ink, shape: 'dash' }]);
    const fm = key === 'year_built' ? (x => x.toFixed(1)) : UI.int;
    $('r1-stats').innerHTML = UI.table(['Statistic', { t: label(key), num: 1 }],
      [['Mean', d.mean], ['Median', d.median], ['Standard deviation', d.sd], ['Minimum', d.min], ['Maximum', d.max]].map(r => [r[0], { t: fm(r[1]), num: 1 }]));
  }
  function renderDescScatter() {
    const key = $('r1-x').value, byB = $('r1-color').checked, x = cols[key], y = yk();
    const f = Charts.frame({ h: 400, x: [Math.min.apply(null, x), Math.max.apply(null, x)], y: [0, Math.max.apply(null, y) * 1.03], xlab: label(key), ylab: 'Sale price ($ thousands)', xfmt: key === 'year_built' ? String : null });
    f.points(x, y, { color: byB ? (i => BCOL[cols.borough[i]]) : C.train, opacity: 0.4, r: 2.8,
      tip: i => cols.borough[i] + ': ' + UI.int(x[i]) + ' → $' + UI.int(cols.sale_price[i]) });
    f.render($('r1-scatter'), byB ? BOROUGHS.map(b => ({ label: b, color: BCOL[b] })) : null);
  }
  function renderCorr() {
    const keys = NUM.map(v => v.key); let best = null;
    const m = keys.map(a => keys.map(b => Core.corr(cols[a], cols[b])));
    keys.forEach((k, i) => { if (i > 0 && (best === null || Math.abs(m[0][i]) > Math.abs(m[0][best]))) best = i; });
    keyVar = keys[best];
    const rows = keys.map((a, i) => [{ t: '<b>' + label(a) + '</b>' }].concat(keys.map((b, j) => ({
      t: m[i][j].toFixed(3), style: 'background:' + Charts.divergingColor(m[i][j]),
      cls: ((i === 0 && j === best) || (j === 0 && i === best)) ? 'key' : '' }))));
    $('r1-corr').innerHTML = UI.table([''].concat(keys.map(label)), rows, null, 'corr');
    $('r1-key').innerHTML = 'Key input: <b>' + label(keyVar).toLowerCase() + '</b>, with a correlation of ' + m[0][best].toFixed(3) + ' with sale price. No two inputs are so highly correlated that they carry the same information.';
  }

  /* ------------------------------------------------ Part 3 */
  function compute() {
    res = Core.regAnalysis(data, { seed: S.seed, share: S.share, K: S.K, knots: S.knots, k: D.k });
    tune = null; polyCache = {};
  }
  function xGrid() {
    const lo = Math.min.apply(null, data.x), hi = Math.max.apply(null, data.x), g = [];
    for (let i = 0; i <= 200; i++) g.push(lo + (hi - lo) * i / 200);
    return g;
  }
  function scatterFrame(h, fade) {
    const x = data.x, y = data.y, tr = res.part.train, ho = res.part.hold;
    const f = Charts.frame({ h: h || 420, x: [Math.min.apply(null, x), Math.max.apply(null, x)], y: [0, Math.max.apply(null, y) * 1.03], xlab: 'Gross square feet', ylab: 'Sale price ($ thousands)' });
    f.points(Core.pick(x, tr), Core.pick(y, tr), { color: C.train, opacity: fade ? 0.22 : 0.4, r: 2.6 });
    f.points(Core.pick(x, ho), Core.pick(y, ho), { color: C.hold, opacity: fade ? 0.25 : 0.5, r: 2.6, shape: 'triangle' });
    return f;
  }
  function renderBench() {
    const m = res.models, tr = res.part.train, ho = res.part.hold;
    $('rb-seed').value = S.seed; $('rb-share').value = Math.round(S.share * 100); $('rb-share-v').textContent = Math.round(S.share * 100) + '%';
    $('rb-K').value = S.K; $('rb-knots').value = S.knots; $('rb-knots-v').textContent = S.knots;
    ['rb-c1', 'rb-c2', 'rb-c3', 'rb-c4', 'rb-cs'].forEach((id, i) => { $(id).checked = S.curves[i]; });
    $('rb-pva-model').value = S.pva;
    $('rb-counts').innerHTML = '<b>' + UI.int(tr.length) + '</b> training rows + <b>' + UI.int(ho.length) + '</b> holdout rows = ' + UI.int(tr.length + ho.length) + ' rows. Seed ' + S.seed + '.';

    // partition scatter with curves
    const f = scatterFrame(430), g = xGrid(), leg = [{ label: 'Training', color: C.train }, { label: 'Holdout', color: C.hold, shape: 'triangle' }];
    for (let d = 1; d <= 4; d++) if (S.curves[d - 1]) { f.line(g, m[d - 1].pred.curve(g), { color: CURVE_COL[d - 1], width: 2.5 }); leg.push({ label: 'Degree ' + d, color: CURVE_COL[d - 1], shape: 'line' }); }
    if (S.curves[4]) {
      f.line(g, m[4].pred.curve(g), { color: CURVE_COL[4], width: 2.5 });
      m[4].pred.feat.info.interior.forEach(k => f.vline(k, { dash: '4 4', color: C.muted, width: 1 }));
      leg.push({ label: 'Spline', color: CURVE_COL[4], shape: 'line' }, { label: 'Knot', color: C.muted, shape: 'dash' });
    }
    f.render($('rb-scatter'), leg);
    UI.foldStrip($('rb-folds'), res.folds, S.K);

    // benchmark table
    let low = 0; const fin = [res.bestDeg - 1, 4, 5, 6];
    fin.forEach(i => { if (m[i].cv < m[fin[low]].cv) low = fin.indexOf(i); });
    const lowIdx = fin[low];
    $('rb-table').innerHTML = UI.table(['Candidate', { t: 'Parameters', num: 1 }, { t: 'Expected in-sample error', num: 1 }, { t: 'Cross-validated error', num: 1 }, { t: 'Holdout error', num: 1 }],
      m.map((r, i) => [r.label + (i === res.bestDeg - 1 ? '<span class="tag">optimal degree</span>' : '') + (i === lowIdx ? '<span class="tag alt">lowest cross-validated error</span>' : ''),
        { t: r.params, num: 1 }, { t: UI.f1(r.ins), num: 1 }, { t: UI.f1(r.cv), num: 1 }, { t: UI.f1(r.hold), num: 1 }]),
      i => (i === res.bestDeg - 1 || i === lowIdx ? 'selected' : ''));
    const mb = m[res.bestDeg - 1], mm = m[res.minDeg - 1];
    let txt = 'All errors are RMSE in thousands of dollars. ';
    txt += res.bestDeg === res.minDeg
      ? 'Degree ' + res.bestDeg + ' has the lowest cross-validated error of the four polynomials (' + UI.f1(mb.cv) + '), and no simpler degree is within one standard error of it, so it is the optimal polynomial. '
      : 'Degree ' + res.minDeg + ' has the lowest cross-validated error (' + UI.f1(mm.cv) + '), but degree ' + res.bestDeg + ' (' + UI.f1(mb.cv) + ') is within one standard error of it (' + UI.f1(mm.se) + '). The two are nearly tied, so the simpler one, degree ' + res.bestDeg + ', is the optimal polynomial. ';
    txt += 'Across the four segments, the lowest cross-validated error belongs to <b>' + m[lowIdx].label.toLowerCase() + '</b> (' + UI.f1(m[lowIdx].cv) + '); its holdout error, the estimate of expected out-of-sample error, is <b>' + UI.f1(m[lowIdx].hold) + '</b>. ';
    txt += 'The spline ' + (m[4].cv < mb.cv ? 'beats' : 'does not beat') + ' the optimal polynomial on cross-validated error (' + UI.f1(m[4].cv) + ' against ' + UI.f1(mb.cv) + '). ';
    txt += 'Adding the other inputs ' + (m[5].cv < mb.cv ? 'lowers' : 'does not lower') + ' it (' + UI.f1(m[5].cv) + ' for the linear multivariate model), and k-nearest neighbors ' + (m[6].cv < m[5].cv ? 'beats' : 'does not beat') + ' the linear multivariate model (' + UI.f1(m[6].cv) + ').';
    $('rb-select').innerHTML = txt;

    // error against degree
    const deg = [1, 2, 3, 4], series = [['ins', C.train, 'Expected in-sample'], ['cv', C.cv, 'Cross-validated'], ['hold', C.hold, 'Holdout']];
    let lo = Infinity, hi = 0;
    deg.forEach(d => series.forEach(s => { const v = m[d - 1][s[0]]; lo = Math.min(lo, v - (s[0] === 'cv' ? m[d - 1].se : 0)); hi = Math.max(hi, v + (s[0] === 'cv' ? m[d - 1].se : 0)); }));
    const pad = (hi - lo) * 0.12 || 1;
    const f2 = Charts.frame({ w: 520, h: 330, x: [0.7, 4.3], y: [lo - pad, hi + pad], xlab: 'Polynomial degree', ylab: 'RMSE ($ thousands)', xticks: deg.map(d => ({ v: d, label: String(d) })) });
    deg.forEach(d => f2.add('<line x1="' + f2.sx(d) + '" x2="' + f2.sx(d) + '" y1="' + f2.sy(m[d - 1].cv - m[d - 1].se) + '" y2="' + f2.sy(m[d - 1].cv + m[d - 1].se) + '" stroke="' + C.cv + '" stroke-width="1.5"/>'));
    series.forEach(s => { const ys = deg.map(d => m[d - 1][s[0]]); f2.line(deg, ys, { color: s[1] }); f2.points(deg, ys, { color: s[1], opacity: 1, r: 4.5, tip: i => 'Degree ' + deg[i] + ', ' + s[2].toLowerCase() + ': ' + UI.f1(ys[i]) }); });
    f2.vline(res.bestDeg, { dash: '3 4', color: C.muted, width: 1, label: 'optimal' });
    f2.render($('rb-degplot'), series.map(s => ({ label: s[2], color: s[1], shape: 'line' })).concat([{ label: 'Bar: ±1 standard error across folds', color: C.cv, shape: 'line' }]));

    // grouped bars across segments
    Charts.groupedBars($('rb-bars'), [['Polynomial, degree ' + res.bestDeg, res.bestDeg - 1], ['Spline', 4], ['Linear, all inputs', 5], ['k-NN, all inputs', 6]].map(r => ({ label: r[0], values: [m[r[1]].ins, m[r[1]].cv, m[r[1]].hold] })),
      [{ label: 'Expected in-sample', color: C.train }, { label: 'Cross-validated', color: C.cv }, { label: 'Holdout', color: C.hold }], { w: 520, h: 330, ylab: 'RMSE ($ thousands)', labels: true, tipfmt: UI.f1 });
    renderPVA(); renderGD();
  }
  function pvaChart(el, predTrain, predHold) {
    const tr = res.part.train, ho = res.part.hold, hi = Math.max.apply(null, data.y) * 1.03;
    const f = Charts.frame({ h: 400, x: [0, hi], y: [0, hi], xlab: 'Predicted price ($ thousands)', ylab: 'Actual price ($ thousands)' });
    f.line([0, hi], [0, hi], { color: C.muted, dash: '5 4', width: 1.5 });
    f.points(predTrain, Core.pick(data.y, tr), { color: C.train, opacity: 0.35, r: 2.6 });
    f.points(predHold, Core.pick(data.y, ho), { color: C.hold, opacity: 0.5, r: 2.6, shape: 'triangle' });
    f.render(el, [{ label: 'Training', color: C.train }, { label: 'Holdout', color: C.hold, shape: 'triangle' }, { label: 'Predicted = actual', color: C.muted, shape: 'dash' }]);
  }
  function renderPVA() { const m = res.models[+S.pva]; pvaChart($('rb-pva'), m.predTrain, m.predHold); }

  /* ---- parameter space maps ---- */
  // The cost restricted to two coefficients is a bowl: C = cmin + (b - ctr)' A (b - ctr).
  function mapFrame(el, o) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    o.fit.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    const W = 640, H = 440, aspect = (W - 78) / (H - 58);
    let hx = Math.max((x1 - x0) / 2, 1e-6) * 1.3, hy = Math.max((y1 - y0) / 2, 1e-6) * 1.3;
    if (hx / hy < aspect) hx = hy * aspect; else hy = hx / aspect;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const f = Charts.frame({ w: W, h: H, x: [cx - hx, cx + hx], y: [cy - hy, cy + hy], xlab: o.xlab, ylab: o.ylab, xgrid: true });
    const far = Math.hypot(hx + Math.abs(cx - o.ctr[0]), hy + Math.abs(cy - o.ctr[1])), avg = (o.A[0][0] + o.A[1][1]) / 2;
    for (let k = 1; k <= 12; k++) {
      const r = far * k / 12;
      f.add('<path d="' + Charts.ellipsePath(f, o.ctr[0], o.ctr[1], o.A, r * r * avg) + '" fill="none" stroke="#9bb8dc" stroke-width="1"/>');
    }
    return f;
  }
  function quad(A, ctr, b) { const u = b[0] - ctr[0], v = b[1] - ctr[1]; return A[0][0] * u * u + 2 * A[0][1] * u * v + A[1][1] * v * v; }
  // Slice of a polynomial's cost over two coefficients. deg 1: (b0, b1). deg >= 2: (b1, b2),
  // with the remaining slopes held at `held` (a full slope vector).
  function slice(fit, deg, held) {
    const Gm = fit.G, bh = fit.beta;
    if (deg === 1) return { A: [[1, 0], [0, Gm[0][0]]], ctr: [fit.b0, bh[0]], names: ['β₀ (intercept)', 'β₁ (slope on standardized x)'], sym: ['β₀', 'β₁'] };
    const A = [[Gm[0][0], Gm[0][1]], [Gm[1][0], Gm[1][1]]], r = [0, 0];
    for (let o = 2; o < deg; o++) { r[0] += Gm[0][o] * (held[o] - bh[o]); r[1] += Gm[1][o] * (held[o] - bh[o]); }
    const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    const ctr = [bh[0] - (A[1][1] * r[0] - A[0][1] * r[1]) / det, bh[1] - (A[0][0] * r[1] - A[1][0] * r[0]) / det];
    return { A: A, ctr: ctr, names: ['β₁ (coefficient on x)', 'β₂ (coefficient on x²)'], sym: ['β₁', 'β₂'] };
  }
  function renderGD() {
    const deg = G.model === '1' ? 1 : res.bestDeg, mdl = res.models[deg - 1], fit = mdl.pred.fit;
    const sl = slice(fit, deg, fit.beta), ctr = sl.ctr, cmin = mdl.ins * mdl.ins;
    const defA = Math.round((ctr[0] - 260) / 10) * 10, defB = Math.round((ctr[1] - 200) / 10) * 10;
    const a = G.a === null ? defA : G.a, b = G.b === null ? defB : G.b;
    $('gd-model').value = G.model; $('gd-a').value = a; $('gd-b').value = b;
    $('gd-eta').value = G.eta; $('gd-eta-v').textContent = G.eta.toFixed(2); $('gd-steps').value = G.steps; $('gd-steps-v').textContent = G.steps;
    $('gd-model').options[1].textContent = 'Optimal polynomial (degree ' + res.bestDeg + ')';
    // gradient descent: b <- b - eta * gradient, gradient = 2 A (b - ctr)
    const path = [[a, b]]; let diverged = false;
    for (let s = 0; s < G.steps; s++) {
      const p = path[path.length - 1], u = p[0] - ctr[0], v = p[1] - ctr[1];
      const nx = p[0] - G.eta * 2 * (sl.A[0][0] * u + sl.A[0][1] * v), ny = p[1] - G.eta * 2 * (sl.A[1][0] * u + sl.A[1][1] * v);
      if (Math.hypot(nx - ctr[0], ny - ctr[1]) > 1e5) { diverged = true; break; }
      path.push([nx, ny]);
    }
    const f = mapFrame($('gd-map'), { A: sl.A, ctr: ctr, fit: [[a, b], ctr, [2 * ctr[0] - a, 2 * ctr[1] - b]], xlab: sl.names[0], ylab: sl.names[1] });
    f.line(path.map(p => p[0]), path.map(p => p[1]), { color: C.hold, width: 1.8 });
    f.points(path.map(p => p[0]), path.map(p => p[1]), { color: C.hold, opacity: 1, r: 3, tip: i => 'Step ' + i + ': C(β) = ' + UI.sig(cmin + quad(sl.A, ctr, path[i])) });
    f.points([a], [b], { color: C.ink, opacity: 1, r: 5, tip: () => 'Starting guess' });
    f.points([ctr[0]], [ctr[1]], { color: C.train, shape: 'ring', r: 6, tip: () => 'Least-squares solution' });
    f.render($('gd-map'), [{ label: 'Level curves of C(β)', color: '#9bb8dc', shape: 'line' }, { label: 'Starting guess', color: C.ink }, { label: 'Gradient descent path', color: C.hold, shape: 'line' }, { label: 'Least-squares solution', color: C.train, shape: 'ring' }]);
    const last = path[path.length - 1], dist = Math.hypot(last[0] - ctr[0], last[1] - ctr[1]);
    $('gd-caption').innerHTML = 'The cost C(β), the mean squared error on the training partition, over two coefficients of the ' + (deg === 1 ? 'degree-1 model: the intercept and the slope' : 'degree-' + deg + ' polynomial: the coefficients on x and x², chosen because they are the first two terms that bend the line' + (deg > 2 ? '; the other coefficients are held at their least-squares estimates' : '')) + '. The input is standardized, so the bowl is nearly round instead of a narrow valley. Every point on one curve has the same cost.';
    $('gd-info').innerHTML = UI.stats([
      { label: 'Least-squares ' + sl.sym[0], value: UI.sig(ctr[0]) }, { label: 'Least-squares ' + sl.sym[1], value: UI.sig(ctr[1]) },
      { label: 'Steps taken', value: path.length - 1 }, { label: 'C(β) at the last step', value: UI.sig(cmin + quad(sl.A, ctr, last)) },
      { label: 'C(β) at the solution', value: UI.sig(cmin) }, { label: 'Distance left to the solution', value: UI.sig(dist) }]) +
      (diverged ? '<div class="note-box">The search diverged: with this learning rate each step overshoots the minimum by more than the last. Lower η.</div>' : '') +
      '<p class="caption">Each step moves against the gradient: β ← β − η∇C(β). A small η creeps; a large one overshoots and zigzags; too large and the search never arrives.</p>';
  }

  /* ------------------------------------------------ Part 4 */
  function polyPaths(deg) {
    if (deg === res.bestDeg) return tune.poly;
    if (!polyCache[deg]) { const def = res.models[deg - 1].def; polyCache[deg] = { ridge: Core.regPenaltyPath(data, res, def, 'ridge'), lasso: Core.regPenaltyPath(data, res, def, 'lasso') }; }
    return polyCache[deg];
  }
  function errChart(el, xs, tk, ins, cv, bestX, curX, xlab) {
    let lo = Infinity, hi = 0; ins.concat(cv).forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const pad = (hi - lo) * 0.1 || 1;
    const f = Charts.frame({ w: 520, h: 320, x: [Math.min.apply(null, xs) - 0.5, Math.max.apply(null, xs) + 0.5], y: [lo - pad, hi + pad], xlab: xlab, ylab: 'RMSE ($ thousands)', xticks: tk });
    f.line(xs, ins, { color: C.train }).line(xs, cv, { color: C.hold });
    f.points(xs, ins, { color: C.train, opacity: 1, r: 3, tip: i => 'In-sample: ' + UI.f1(ins[i]) }).points(xs, cv, { color: C.hold, opacity: 1, r: 3, tip: i => 'Cross-validated: ' + UI.f1(cv[i]) });
    f.vline(bestX, { color: C.ink, label: 'tuned' }).vline(curX, { color: C.ink, dash: '4 4', width: 1 });
    f.render(el, [{ label: 'Expected in-sample error', color: C.train, shape: 'line' }, { label: 'Cross-validated error', color: C.hold, shape: 'line' }]);
  }
  function lamTicks(grid) { return [0, 5, 10, 15, 20, 25].map(i => ({ v: i, label: UI.lam(grid[i]) })); }
  function pathChart(el, p, names, cur) {
    let lo = 0, hi = 0; p.coefs.forEach(c => c.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
    const pad = (hi - lo) * 0.08 || 1, xs = p.grid.map((_, i) => i);
    const f = Charts.frame({ w: 520, h: 320, x: [-0.5, 25.5], y: [lo - pad, hi + pad], xlab: 'λ (' + p.penalty + ')', ylab: 'Coefficient', xticks: lamTicks(p.grid) });
    f.hline(0, { color: C.axis });
    names.forEach((nm, j) => f.line(xs, p.coefs.map(c => c[j]), { color: COEF_COL[j % 6] }));
    f.vline(p.best, { color: C.ink, label: 'tuned' }).vline(cur, { color: C.ink, dash: '4 4', width: 1 });
    f.render(el, names.map((nm, j) => ({ label: nm, color: COEF_COL[j % 6], shape: 'line' })));
  }
  function renderTune() {
    $('rt-settings').textContent = 'Using the partition from Part 3: seed ' + S.seed + ', training share ' + Math.round(S.share * 100) + '%, K = ' + S.K + '.';
    if (!tune) { ['rt-info', 'rt-summary'].forEach(id => { $(id).innerHTML = '<p class="busy">Computing…</p>'; }); return; }
    const m = res.models, tr = res.part.train, ho = res.part.hold, isPen = T.model === 'poly' || T.model === 'linear';
    $('rt-model').value = T.model; $('rt-deg').value = T.deg;
    $('rt-model').options[0].textContent = 'Polynomial (optimal degree ' + res.bestDeg + ')';
    $('rt-pen-box').hidden = !isPen; $('rt-deg-box').hidden = T.model !== 'poly'; $('rt-paths-box').hidden = !isPen; $('rt-map-box').hidden = T.model !== 'poly';
    document.querySelectorAll('input[name=rt-pen]').forEach(r => { r.checked = r.value === T.pen; });
    const sl = $('rt-slider');
    let info, deg = T.deg || res.bestDeg;
    if (isPen) {
      const def = T.model === 'poly' ? m[deg - 1].def : m[5].def, base = T.model === 'poly' ? m[deg - 1] : m[5];
      const p = (T.model === 'poly' ? polyPaths(deg) : tune.linear)[T.pen];
      sl.min = 0; sl.max = 25; if (T.idx > 25) T.idx = 0; sl.value = T.idx;
      const lam = p.grid[T.idx];
      $('rt-slider-name').textContent = 'λ'; $('rt-slider-v').textContent = UI.lam(lam);
      info = [{ label: 'λ at the slider', value: UI.lam(lam) }, { label: 'Expected in-sample error', value: UI.f1(p.ins[T.idx]) }, { label: 'Cross-validated error', value: UI.f1(p.cv[T.idx]) }, { label: 'Holdout error', value: UI.f1(p.hold[T.idx]) },
        { label: 'Tuned λ', value: UI.lam(p.grid[p.best]) }, { label: 'Holdout error at λ = 0', value: UI.f1(base.hold) }];
      errChart($('rt-err'), p.grid.map((_, i) => i), lamTicks(p.grid), p.ins, p.cv, p.best, T.idx, 'λ (' + T.pen + ')');
      pathChart($('rt-paths'), p, T.model === 'poly' ? POLY_NAMES.slice(0, deg) : LIN_NAMES, T.idx);
      const pr = Core.regFit(def, data, tr, T.pen, lam);
      if (T.model === 'poly') {
        $('rt-fit-title').textContent = 'Fitted curve at the slider value (degree ' + deg + ')';
        const f = scatterFrame(380, true), g = xGrid();
        f.line(g, base.pred.curve(g), { color: C.muted, dash: '5 4', width: 2 }).line(g, pr.curve(g), { color: C.series[0], width: 2.8 });
        f.render($('rt-fit'), [{ label: 'Training', color: C.train }, { label: 'Holdout', color: C.hold, shape: 'triangle' }, { label: 'Unregularized (λ = 0)', color: C.muted, shape: 'dash' }, { label: 'At the slider value', color: C.series[0], shape: 'line' }]);
        renderConstraint(deg, base.pred.fit, pr.fit, p);
      } else {
        $('rt-fit-title').textContent = 'Predicted against actual at the slider value';
        pvaChart($('rt-fit'), pr(tr), pr(ho));
      }
    } else {
      const p = T.model === 'spline' ? tune.spline : tune.knn, n = p.grid.length;
      const order = T.model === 'spline' ? p.grid.map((_, i) => n - 1 - i) : p.grid.map((_, i) => i);   // display left to right, small to large
      sl.min = 0; sl.max = n - 1; if (T.idx > n - 1) T.idx = 0; sl.value = T.idx;
      const gi = order[T.idx], val = p.grid[gi], name = T.model === 'spline' ? 'Interior knots' : 'Neighbors k';
      $('rt-slider-name').textContent = name; $('rt-slider-v').textContent = val;
      const base = T.model === 'spline' ? m[4] : m[6];
      info = [{ label: name + ' at the slider', value: val }, { label: 'Expected in-sample error', value: UI.f1(p.ins[gi]) }, { label: 'Cross-validated error', value: UI.f1(p.cv[gi]) }, { label: 'Holdout error', value: UI.f1(p.hold[gi]) },
        { label: 'Tuned value', value: p.grid[p.best] }, { label: 'Holdout error at the default', value: UI.f1(base.hold) }];
      errChart($('rt-err'), order.map((_, i) => i), order.map((g, i) => ({ v: i, label: String(p.grid[g]) })), order.map(g => p.ins[g]), order.map(g => p.cv[g]), order.indexOf(p.best), T.idx, name);
      if (T.model === 'spline') {
        $('rt-fit-title').textContent = 'Fitted spline at the slider value';
        const pr = Core.regFit({ kind: 'spline', knots: val }, data, tr), f = scatterFrame(380, true), g = xGrid();
        f.line(g, pr.curve(g), { color: C.ink, width: 2.8 });
        pr.feat.info.interior.forEach(k => f.vline(k, { dash: '4 4', color: C.muted, width: 1 }));
        f.render($('rt-fit'), [{ label: 'Training', color: C.train }, { label: 'Holdout', color: C.hold, shape: 'triangle' }, { label: 'Spline', color: C.ink, shape: 'line' }, { label: 'Knot', color: C.muted, shape: 'dash' }]);
      } else {
        $('rt-fit-title').textContent = 'Predicted against actual at the slider value';
        const pr = Core.regFit({ kind: 'knn', k: val }, data, tr);
        pvaChart($('rt-fit'), pr(tr), pr(ho));
      }
    }
    $('rt-info').innerHTML = UI.stats(info);
    renderSummary();
  }
  function renderConstraint(deg, fitU, fitR, p) {
    const sl = slice(fitU, deg, fitR.beta), lam = p.grid[T.idx], ridge = T.pen === 'ridge';
    const sol = deg === 1 ? [fitR.b0, fitR.beta[0]] : [fitR.beta[0], fitR.beta[1]];
    const un = deg === 1 ? [fitU.b0, fitU.beta[0]] : [fitU.beta[0], fitU.beta[1]];
    const pts = [un, sol, sl.ctr].concat(deg === 1 ? [[un[0] - Math.abs(un[1]) * 0.8, 0], [un[0] + Math.abs(un[1]) * 0.8, 0]] : [[0, 0], [-un[0] * 0.25, -un[1] * 0.25]]);
    const f = mapFrame($('rt-map'), { A: sl.A, ctr: sl.ctr, fit: pts, xlab: sl.names[0], ylab: sl.names[1] });
    const shade = 'fill="' + C.series[1] + '" fill-opacity="0.22" stroke="' + C.series[1] + '" stroke-width="1.5"';
    if (deg === 1) {
      const t = Math.abs(sol[1]);
      f.add('<rect x="' + f.m.l + '" width="' + (f.W - f.m.l - f.m.r) + '" y="' + f.sy(t) + '" height="' + Math.max(f.sy(-t) - f.sy(t), 1) + '" ' + shade + '/>');
    } else if (ridge) {
      const t = Math.hypot(sol[0], sol[1]);
      f.add('<ellipse cx="' + f.sx(0) + '" cy="' + f.sy(0) + '" rx="' + Math.abs(f.sx(t) - f.sx(0)) + '" ry="' + Math.abs(f.sy(t) - f.sy(0)) + '" ' + shade + '/>');
    } else {
      const t = Math.abs(sol[0]) + Math.abs(sol[1]);
      f.add('<path d="M' + f.sx(t) + ' ' + f.sy(0) + 'L' + f.sx(0) + ' ' + f.sy(t) + 'L' + f.sx(-t) + ' ' + f.sy(0) + 'L' + f.sx(0) + ' ' + f.sy(-t) + 'Z" ' + shade + '/>');
    }
    const lvl = quad(sl.A, sl.ctr, sol);
    if (lvl > 1e-9) f.add('<path d="' + Charts.ellipsePath(f, sl.ctr[0], sl.ctr[1], sl.A, lvl) + '" fill="none" stroke="' + C.train + '" stroke-width="2"/>');
    const tx = deg === 1 ? p.b0 : p.coefs.map(c => c[0]), ty = deg === 1 ? p.coefs.map(c => c[0]) : p.coefs.map(c => c[1]);
    f.line(tx, ty, { color: C.ink, dash: '4 4', width: 1.3 });
    f.points([un[0]], [un[1]], { color: C.train, shape: 'ring', r: 6, tip: () => 'Unregularized solution (λ = 0)' });
    f.points([sol[0]], [sol[1]], { color: C.hold, opacity: 1, r: 6, tip: () => 'Regularized solution at λ = ' + UI.lam(lam) });
    f.render($('rt-map'), [{ label: 'Level curves of C(β)', color: '#9bb8dc', shape: 'line' }, { label: 'Level curve through the regularized solution', color: C.train, shape: 'line' },
      { label: 'Region the penalty allows', color: C.series[1], shape: 'box', opacity: 0.4 }, { label: 'Unregularized solution', color: C.train, shape: 'ring' },
      { label: 'Regularized solution', color: C.hold }, { label: 'Path as λ grows', color: C.ink, shape: 'dash' }]);
    $('rt-map-caption').innerHTML = deg === 1
      ? 'The degree-1 model has only one penalized coefficient, the slope β₁; the intercept β₀ is never penalized. So the region the penalty allows is a horizontal band, |β₁| no larger than its regularized value, instead of a circle or a diamond. The regularized solution is where the level curves of C(β) first touch the band. Raise λ and the band narrows toward β₁ = 0. Choose degree 2 or higher to see the circle and the diamond.'
      : 'The cost C(β) over the coefficients on x and x² of the degree-' + deg + ' polynomial' + (deg > 2 ? ', with the other coefficients held at their regularized values for the current λ' : '') + '. The shaded region is where the penalty confines these two coefficients at the current λ: a ' + (ridge ? 'circle for ridge' : 'diamond for lasso') + '. The regularized solution sits where the level curves of C(β) first touch that region. Raise λ and the region shrinks, dragging the solution from the unregularized one toward zero' + (ridge ? '.' : '; the diamond\'s corners sit on the axes, which is why lasso can set a coefficient exactly to zero.');
  }
  function renderSummary() {
    const rows = [];
    tune.summary.forEach(s => s.tuned.forEach((tv, i) => {
      const d = s.after[i] - s.before[i], same = Math.abs(d) < 0.05;
      const r = [{ t: (s.labels ? s.labels[i][0].toUpperCase() + s.labels[i].slice(1) + ' λ' : s.what) }, { t: typeof tv === 'number' ? UI.lam(tv) : tv, num: 1 }, { t: UI.f1(s.before[i]), num: 1 }, { t: UI.f1(s.after[i]), num: 1 },
        { t: same ? 'No change' : (d < 0 ? '<span class="yes">Yes</span> (' + UI.f1(d) + ')' : '<span class="no">No</span> (+' + UI.f1(d) + ')') }];
      if (i === 0) r.unshift({ t: s.model, span: s.tuned.length });
      rows.push(r);
    }));
    $('rt-summary').innerHTML = UI.table(['Model', 'What was tuned or regularized', { t: 'Tuned value', num: 1 }, { t: 'Holdout error before', num: 1 }, { t: 'Holdout error after', num: 1 }, 'Improved?'], rows);
    const R = ranking();
    $('rt-rank').innerHTML = 'Every model could be tuned or regularized, so no row is "not applicable". Ranked by holdout RMSE, the order before tuning is ' + R.before.join(', ') + '; after tuning it is ' + R.after.join(', ') + '. The ranking <b>' + (R.before.join() === R.after.join() ? 'did not change' : 'changed') + '</b>. For the two penalized models the "after" value uses whichever penalty had the lower cross-validated error.';
  }
  // Holdout ranking of the four models before and after tuning.
  function ranking() {
    const names = ['polynomial', 'spline', 'linear multivariate', 'k-nearest neighbors'], m = res.models;
    const before = [m[res.bestDeg - 1].hold, m[4].hold, m[5].hold, m[6].hold];
    const pen = t => (t.ridge.cv[t.ridge.best] <= t.lasso.cv[t.lasso.best] ? t.ridge : t.lasso);
    const pp = pen(tune.poly), pl = pen(tune.linear);
    const after = [pp.hold[pp.best], tune.spline.hold[tune.spline.best], pl.hold[pl.best], tune.knn.hold[tune.knn.best]];
    const cvAfter = [pp.cv[pp.best], tune.spline.cv[tune.spline.best], pl.cv[pl.best], tune.knn.cv[tune.knn.best]];
    const ord = v => names.map((n, i) => i).sort((a, b) => v[a] - v[b]).map(i => names[i]);
    return { names: names, before: ord(before), after: ord(after), afterVals: after, cvAfter: cvAfter, beforeVals: before };
  }

  /* ------------------------------------------------ wiring */
  function update() {
    compute(); renderBench(); renderTune(); Main.closing();
    setTimeout(() => { tune = Core.regTuning(data, res); renderTune(); Main.closing(); }, 20);
  }
  function init(columns) {
    cols = columns; data = Setup.regData(cols);
    renderCard();
    UI.options($('r1-var'), VARS.map(v => ({ v: v.key, t: v.label })), 'sale_price');
    UI.options($('r1-x'), NUM.slice(1).map(v => ({ v: v.key, t: v.label })), 'gross_sqft');
    ['r1-var', 'r1-bins'].forEach(id => on(id, 'input', renderDist));
    ['r1-x', 'r1-color'].forEach(id => on(id, 'input', renderDescScatter));
    UI.onRestore('r1-dist', () => { $('r1-var').value = 'sale_price'; $('r1-bins').value = 30; renderDist(); });
    UI.onRestore('r1-scatter', () => { $('r1-x').value = 'gross_sqft'; $('r1-color').checked = false; renderDescScatter(); });
    renderDist(); renderDescScatter(); renderCorr();

    on('rb-seed', 'change', e => { const v = Math.floor(+e.target.value); if (v >= 1) { S.seed = v; update(); } else e.target.value = S.seed; });
    on('rb-repart', 'click', () => { if (!$('rb-lock').checked) S.seed = UI.newSeed(); update(); });
    on('rb-share', 'input', e => { $('rb-share-v').textContent = e.target.value + '%'; });
    on('rb-share', 'change', e => { S.share = +e.target.value / 100; update(); });
    on('rb-K', 'change', e => { S.K = +e.target.value; update(); });
    on('rb-knots', 'input', e => { $('rb-knots-v').textContent = e.target.value; });
    on('rb-knots', 'change', e => { S.knots = +e.target.value; update(); });
    ['rb-c1', 'rb-c2', 'rb-c3', 'rb-c4', 'rb-cs'].forEach((id, i) => on(id, 'change', e => { S.curves[i] = e.target.checked; renderBench(); }));
    on('rb-pva-model', 'change', e => { S.pva = e.target.value; renderPVA(); });
    on('rb-dl', 'click', () => UI.download('partition_regression.csv', Setup.partitionCSV(res)));
    UI.onRestore('rb', () => { Object.assign(S, { seed: D.seed, share: D.share, K: D.K, knots: D.knots, curves: [true, false, false, true, true] }); $('rb-lock').checked = false; update(); });
    UI.onRestore('rb-pva', () => { S.pva = '5'; $('rb-pva-model').value = '5'; renderPVA(); });

    on('gd-model', 'change', e => { G.model = e.target.value; G.a = null; G.b = null; renderGD(); });
    on('gd-a', 'change', e => { G.a = +e.target.value; G.b = +$('gd-b').value; renderGD(); });
    on('gd-b', 'change', e => { G.b = +e.target.value; G.a = +$('gd-a').value; renderGD(); });
    on('gd-eta', 'input', e => { G.eta = +e.target.value; renderGD(); });
    on('gd-steps', 'input', e => { G.steps = +e.target.value; renderGD(); });
    UI.onRestore('gd', () => { Object.assign(G, { model: '1', a: null, b: null, eta: 0.1, steps: 25 }); renderGD(); });

    on('rt-model', 'change', e => { T.model = e.target.value; T.idx = 0; renderTune(); });
    on('rt-deg', 'change', e => { T.deg = +e.target.value; renderTune(); });
    document.querySelectorAll('input[name=rt-pen]').forEach(r => r.addEventListener('change', e => { T.pen = e.target.value; renderTune(); }));
    on('rt-slider', 'input', e => { T.idx = +e.target.value; renderTune(); });
    on('rt-jump', 'click', () => {
      if (!tune) return;
      if (T.model === 'poly') T.idx = polyPaths(T.deg || res.bestDeg)[T.pen].best;
      else if (T.model === 'linear') T.idx = tune.linear[T.pen].best;
      else if (T.model === 'spline') T.idx = tune.spline.grid.length - 1 - tune.spline.best;
      else T.idx = tune.knn.best;
      renderTune();
    });
    UI.onRestore('rt', () => { Object.assign(T, { model: 'poly', pen: 'ridge', idx: 0, deg: 0 }); renderTune(); });
    update();
  }
  return { init, get res() { return res; }, get tune() { return tune; }, ranking, S };
})();
