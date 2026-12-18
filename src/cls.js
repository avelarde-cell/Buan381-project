/* cls.js: the classification task, Parts 5 to 8. */
const Cls = (function () {
  'use strict';
  const C = Charts.COLORS, $ = UI.$, on = UI.on;
  const VARS = [
    { key: 'default', label: 'Default', type: 'Binary (0/1)', units: 'None', def: '1 = the loan was charged off, 0 = it was paid in full. The output.' },
    { key: 'term_months', label: 'Term', type: 'Numeric', units: 'Months', def: 'Length of the loan.' },
    { key: 'amount_approved', label: 'Amount approved', type: 'Numeric', units: 'U.S. dollars', def: 'Gross loan amount approved by the bank.' },
    { key: 'sba_portion', label: 'SBA share', type: 'Numeric', units: 'Share, 0 to 1', def: 'Share of the loan guaranteed by the SBA.' },
    { key: 'employees', label: 'Employees', type: 'Numeric', units: 'People', def: 'Number of employees of the business.' },
    { key: 'jobs_created', label: 'Jobs created', type: 'Numeric', units: 'Jobs', def: 'Jobs the borrower expected to create.' },
    { key: 'jobs_retained', label: 'Jobs retained', type: 'Numeric', units: 'Jobs', def: 'Jobs the borrower expected to retain.' },
    { key: 'new_business', label: 'New business', type: 'Binary (0/1)', units: 'None', def: '1 = business two years old or less, 0 = existing business.' },
    { key: 'real_estate', label: 'Real estate', type: 'Binary (0/1)', units: 'None', def: '1 = loan backed by real estate (a term of 240 months or more).' },
    { key: 'urban_rural', label: 'Urban or rural', type: 'Categorical', units: 'None', def: 'Urban, Rural, or Undefined. Entered as indicator variables.' },
    { key: 'approval_year', label: 'Approval year', type: 'Numeric', units: 'Fiscal year', def: 'Year the loan was approved. Shown for description only; not a model input.' }
  ];
  const NUMV = VARS.filter(v => v.type === 'Numeric');
  const AXES = NUMV.filter(v => v.key !== 'approval_year');
  const FEAT = ['Term', 'Amount approved', 'SBA share', 'Employees', 'Jobs created', 'Jobs retained', 'New business', 'Real estate', 'Rural', 'Undefined'];
  const MCOL = [C.series[0], C.series[1], C.series[2], C.series[4]];
  const PCOL = [C.series[0], C.series[1], C.series[2], C.series[3]].concat([C.series[4], '#666666', '#257de0', '#ec4647', '#f2a600', '#191919']);
  const CAT = { default: ['0', '1'], new_business: ['0', '1'], real_estate: ['0', '1'], urban_rural: ['Urban', 'Rural', 'Undefined'] };
  const CATNAME = { default: { 0: 'Paid in full (0)', 1: 'Default (1)' }, new_business: { 0: 'Existing (0)', 1: 'New (1)' }, real_estate: { 0: 'No (0)', 1: 'Yes (1)' } };
  const D = Setup.DEFAULTS;
  const label = k => VARS.find(v => v.key === k).label;

  let cols, data, res, tune;
  const S = { seed: D.seed, share: D.share, K: D.K, x: 'term_months', y: 'amount_approved', bounds: [false, true, false, true], shade: '-1', cm: '1', thr: 0.5 };
  const T = { model: 'lpm', pen: 'ridge', idx: 0 };

  /* ------------------------------------------------ Part 5 */
  function renderCard() {
    const y = cols.default, n = y.length, n1 = y.filter(v => v === 1).length;
    $('c5-card').innerHTML = UI.table(['', ''], [
      ['Source', 'U.S. Small Business Administration loan database; the "SBA Case" subset published with Li, Mickel and Taylor (2018), <i>Journal of Statistics Education</i>, distributed on Kaggle (CC0 public domain)'],
      ['Collected', 'Administrative loan records; loans approved in fiscal years ' + Math.min.apply(null, cols.approval_year) + ' to ' + Math.max.apply(null, cols.approval_year)],
      ['One row is', 'One SBA-guaranteed loan to a California business in real estate, rental, or leasing'],
      ['Rows × columns', UI.int(n) + ' × ' + VARS.length],
      ['Removed', 'Everything recorded after approval: charge-off date and amount, final status, balance, disbursement, and the recession indicator']
    ]);
    $('c5-balance').innerHTML = UI.table(['Class', { t: 'Loans', num: 1 }, { t: 'Share', num: 1 }], [
      ['Paid in full (0)', { t: UI.int(n - n1), num: 1 }, { t: UI.pct((n - n1) / n), num: 1 }],
      ['Default (1)', { t: UI.int(n1), num: 1 }, { t: UI.pct(n1 / n), num: 1 }]]) +
      '<p>Predicting "paid in full" for every loan would be right <b>' + UI.pct((n - n1) / n) + '</b> of the time. That is the accuracy any model must beat.</p>';
    $('c5-vars').innerHTML = UI.table(['Variable', 'Type', 'Units', 'Definition'], VARS.map(v => [v.label, v.type, v.units, v.def]));
  }
  function renderDist() {
    const key = $('c5-var').value, bins = +$('c5-bins').value, split = $('c5-split').checked, v = cols[key], y = cols.default;
    $('c5-bins-v').textContent = bins;
    const cls = [0, 1].map(c => v.filter((_, i) => y[i] === c));
    const names = ['Paid in full', 'Default'], ccol = [C.class0, C.class1];
    if (CAT[key]) {
      const lv = CAT[key], nm = l => (CATNAME[key] ? CATNAME[key][l] : l);
      const share = (arr, l) => arr.filter(x => String(x) === l).length / arr.length;
      if (split && key !== 'default') {
        Charts.groupedBars($('c5-hist'), lv.map(l => ({ label: nm(l), values: [share(cls[0], l), share(cls[1], l)] })), names.map((n, i) => ({ label: n, color: ccol[i] })), { ylab: 'Share of the class', labels: true, tipfmt: UI.pct, yfmt: UI.pct, h: 330 });
      } else {
        Charts.groupedBars($('c5-hist'), lv.map(l => ({ label: nm(l), values: [v.filter(x => String(x) === l).length] })), [{ label: 'Number of loans', color: C.train }], { ylab: 'Number of loans', labels: true, tipfmt: UI.int, h: 330 });
      }
      $('c5-stats').innerHTML = UI.table(['Category', { t: 'Loans', num: 1 }, { t: 'Share', num: 1 }, { t: 'Default rate', num: 1 }], lv.map(l => {
        const idx = v.map((x, i) => (String(x) === l ? i : -1)).filter(i => i >= 0);
        return [nm(l), { t: UI.int(idx.length), num: 1 }, { t: UI.pct(idx.length / v.length), num: 1 }, { t: UI.pct(idx.filter(i => y[i] === 1).length / idx.length), num: 1 }];
      }));
      return;
    }
    const d = UI.describe(v), w = (d.max - d.min) / bins, mid = i => d.min + (i + 0.5) * w;
    if (split) {
      const sh = cls.map(a => Charts.binCounts(a, d.min, d.max, bins).map(c => c / a.length));
      const f = Charts.frame({ h: 330, x: [d.min, d.max], y: [0, Math.max.apply(null, sh[0].concat(sh[1])) * 1.08], xlab: label(key), ylab: 'Share of the class', yfmt: UI.pct });
      [0, 1].forEach(c => sh[c].forEach((s, i) => f.rect(d.min + i * w, d.min + (i + 1) * w, 0, s, { fill: ccol[c], opacity: 0.55, gap: 1, tip: names[c] + ', ' + Charts.fmt(d.min + i * w) + ' to ' + Charts.fmt(d.min + (i + 1) * w) + ': ' + UI.pct(s) })));
      f.render($('c5-hist'), names.map((n, i) => ({ label: n, color: ccol[i], shape: 'box', opacity: 0.7 })));
    } else {
      const c = Charts.binCounts(v, d.min, d.max, bins);
      const f = Charts.frame({ h: 330, x: [d.min, d.max], y: [0, Math.max.apply(null, c) * 1.08], xlab: label(key), ylab: 'Number of loans' });
      c.forEach((n, i) => f.rect(d.min + i * w, d.min + (i + 1) * w, 0, n, { fill: C.train, gap: 1, tip: Charts.fmt(mid(i) - w / 2) + ' to ' + Charts.fmt(mid(i) + w / 2) + ': ' + n + ' loans' }));
      f.vline(d.mean, { label: 'mean' }).vline(d.median, { label: 'median', dash: '5 4', row: 1, left: true });
      f.render($('c5-hist'), [{ label: 'Mean', color: C.ink, shape: 'line' }, { label: 'Median', color: C.ink, shape: 'dash' }]);
    }
    const fm = x => UI.sig(x), ds = [d, UI.describe(cls[0]), UI.describe(cls[1])];
    $('c5-stats').innerHTML = UI.table(['Statistic', { t: 'All loans', num: 1 }, { t: 'Paid in full', num: 1 }, { t: 'Default', num: 1 }],
      [['Mean', 'mean'], ['Median', 'median'], ['Standard deviation', 'sd'], ['Minimum', 'min'], ['Maximum', 'max']].map(r => [r[0]].concat(ds.map(s => ({ t: fm(s[r[1]]), num: 1 })))));
  }
  function renderDescScatter() {
    const kx = $('c5-sx').value, ky = $('c5-sy').value, x = cols[kx], yv = cols[ky], y = cols.default;
    const f = Charts.frame({ h: 400, x: [Math.min.apply(null, x), Math.max.apply(null, x)], y: [Math.min.apply(null, yv), Math.max.apply(null, yv)], xlab: label(kx), ylab: label(ky) });
    const i0 = [], i1 = []; y.forEach((v, i) => (v ? i1 : i0).push(i));
    f.points(Core.pick(x, i0), Core.pick(yv, i0), { color: C.class0, opacity: 0.45, r: 2.8 });
    f.points(Core.pick(x, i1), Core.pick(yv, i1), { color: C.class1, opacity: 0.55, r: 2.8, shape: 'triangle' });
    f.render($('c5-scatter'), [{ label: 'Paid in full', color: C.class0 }, { label: 'Default', color: C.class1, shape: 'triangle' }]);
  }
  function renderCorr() {
    const keys = NUMV.map(v => v.key).concat(['default']);
    const m = keys.map(a => keys.map(b => Core.corr(cols[a], cols[b])));
    $('c5-corr').innerHTML = UI.table([''].concat(keys.map(label)), keys.map((a, i) => [{ t: '<b>' + label(a) + '</b>' }].concat(keys.map((b, j) => ({ t: m[i][j].toFixed(2), style: 'background:' + Charts.divergingColor(m[i][j]) })))), null, 'corr');
  }

  /* ------------------------------------------------ Part 6 */
  function treeText(nd, ind) {
    if (!nd.left) return ind + '→ ' + nd.n + ' training loans, ' + UI.pct(nd.prob) + ' defaulted: predict ' + (nd.prob >= 0.5 ? 'DEFAULT' : 'paid in full') + '\n';
    const nm = FEAT[nd.feature], t = UI.sig(nd.threshold);
    return ind + 'Is ' + nm + ' ≤ ' + t + '?\n' + ind + '  yes:\n' + treeText(nd.left, ind + '    ') + ind + '  no:\n' + treeText(nd.right, ind + '    ');
  }
  function renderModels() {
    const m = res.models, o = m[0].outside;
    $('c6-lpm').innerHTML = '<p>On the training partition, <b>' + o.train.below + '</b> of ' + UI.int(o.train.n) + ' fitted values are below 0 and <b>' + o.train.above + '</b> are above 1. On the holdout partition, <b>' + o.hold.below + '</b> of ' + o.hold.n + ' are below 0 and <b>' + o.hold.above + '</b> are above 1. The 50% threshold still turns each one into a class, but they cannot be read as probabilities.</p>';
    const p = m[0].probTrain, lo = Math.min(-0.05, Math.min.apply(null, p)), hi = Math.max(1.05, Math.max.apply(null, p)), bins = 40, w = (hi - lo) / bins;
    const c = Charts.binCounts(p, lo, hi, bins), top = Math.max.apply(null, c) * 1.08;
    const f = Charts.frame({ w: 520, h: 300, x: [lo, hi], y: [0, top], xlab: 'Fitted value of the linear probability model', ylab: 'Training loans' });
    f.rect(lo, 0, 0, top, { fill: C.hold, opacity: 0.12 }).rect(1, hi, 0, top, { fill: C.hold, opacity: 0.12 });
    c.forEach((n, i) => f.rect(lo + i * w, lo + (i + 1) * w, 0, n, { fill: C.train, gap: 1, tip: (lo + i * w).toFixed(2) + ' to ' + (lo + (i + 1) * w).toFixed(2) + ': ' + n + ' loans' }));
    f.vline(0.5, { dash: '4 4', label: '50% threshold' });
    f.render($('c6-lpmhist'), [{ label: 'Outside 0 to 1', color: C.hold, shape: 'box', opacity: 0.3 }]);

    const s = [], th = [], ph = [];
    for (let i = 0; i <= 120; i++) { const v = -5 + i / 12; s.push(v); th.push(Core.logistic(v)); ph.push(Core.pnorm(v)); }
    const f2 = Charts.frame({ w: 520, h: 300, x: [-5, 5], y: [0, 1], xlab: 'Signal s', ylab: 'P(default = 1)' });
    f2.line(s, th, { color: MCOL[1], width: 2.5 }).line(s, ph, { color: MCOL[2], width: 2.5 }).hline(0.5, { dash: '4 4', color: C.muted });
    f2.render($('c6-links'), [{ label: 'Logit: θ(s)', color: MCOL[1], shape: 'line' }, { label: 'Probit: Φ(s)', color: MCOL[2], shape: 'line' }]);

    const fits = [m[0].pred.fit, m[1].pred.fit, m[2].pred.fit], num = v => ({ t: v.toFixed(4), num: 1 });
    $('c6-coefs').innerHTML = UI.table(['Term in the signal', { t: 'M1: LPM', num: 1 }, { t: 'M2: Logit', num: 1 }, { t: 'M3: Probit', num: 1 }],
      [['Intercept β<sub>0</sub>'].concat(fits.map(ft => num(ft.b0)))].concat(FEAT.map((nm, j) => [nm + ' β<sub>' + (j + 1) + '</sub>'].concat(fits.map(ft => num(ft.beta[j])))))
        .concat([['Iterations to converge', { t: 'closed form', num: 1 }, { t: fits[1].iterations, num: 1 }, { t: fits[2].iterations, num: 1 }]]));
    $('c6-tree').textContent = treeText(m[3].pred.tree, '');
  }

  /* ------------------------------------------------ Part 7 */
  function compute() { res = Core.clsAnalysis(data, { seed: S.seed, share: S.share, K: S.K, depth: D.depth }); tune = null; }
  const col = k => Setup.CLS_INPUTS.indexOf(k);
  // Predicted probabilities over a grid of two inputs, the rest at training means.
  function gridProbs(pred, kx, ky, nx, ny) {
    const X = Core.pick(data.X, res.part.train), mu = Core.colStats(X).mu, jx = col(kx), jy = col(ky);
    const xr = [Math.min.apply(null, cols[kx]), Math.max.apply(null, cols[kx])], yr = [Math.min.apply(null, cols[ky]), Math.max.apply(null, cols[ky])];
    const xs = [], ys = [], rows = [];
    for (let i = 0; i < nx; i++) xs.push(xr[0] + (xr[1] - xr[0]) * i / (nx - 1));
    for (let i = 0; i < ny; i++) ys.push(yr[0] + (yr[1] - yr[0]) * i / (ny - 1));
    ys.forEach(yv => xs.forEach(xv => {
      const r = mu.slice(); r[jx] = xv; r[jy] = yv;
      if (jx === 0) r[7] = xv >= 240 ? 1 : 0; else if (jy === 0) r[7] = yv >= 240 ? 1 : 0;
      rows.push(r);
    }));
    const p = pred.raw(rows), vals = [];
    for (let iy = 0; iy < ny; iy++) vals.push(p.slice(iy * nx, (iy + 1) * nx));
    return { xs: xs, ys: ys, vals: vals, xr: xr, yr: yr };
  }
  function shadeRegion(f, g, color0, color1) {
    const dx = g.xs[1] - g.xs[0], dy = g.ys[1] - g.ys[0];
    g.vals.forEach((row, iy) => {
      let start = 0;
      for (let ix = 1; ix <= row.length; ix++) {
        if (ix === row.length || (row[ix] >= 0.5) !== (row[start] >= 0.5)) {
          const c = row[start] >= 0.5 ? color1 : color0;
          if (c) f.rect(g.xs[start] - dx / 2, g.xs[ix - 1] + dx / 2, g.ys[iy] - dy / 2, g.ys[iy] + dy / 2, { fill: c, opacity: 0.16 });
          start = ix;
        }
      }
    });
  }
  function renderBench() {
    const m = res.models, tr = res.part.train, ho = res.part.hold;
    $('cb-seed').value = S.seed; $('cb-share').value = Math.round(S.share * 100); $('cb-share-v').textContent = Math.round(S.share * 100) + '%';
    $('cb-K').value = S.K; $('cb-x').value = S.x; $('cb-y').value = S.y; $('cb-shade').value = S.shade; $('cb-cm-model').value = S.cm;
    [0, 1, 2, 3].forEach(i => { $('cb-b' + i).checked = S.bounds[i]; });
    $('cb-counts').innerHTML = '<b>' + UI.int(tr.length) + '</b> training rows + <b>' + UI.int(ho.length) + '</b> holdout rows = ' + UI.int(tr.length + ho.length) + ' rows. Seed ' + S.seed + '.';

    // partition scatter with boundaries
    const x = cols[S.x], y = cols[S.y], yy = data.y;
    const f = Charts.frame({ h: 430, x: [Math.min.apply(null, x), Math.max.apply(null, x)], y: [Math.min.apply(null, y), Math.max.apply(null, y)], xlab: label(S.x), ylab: label(S.y) });
    const leg = [{ label: 'Training', color: C.train }, { label: 'Holdout', color: C.hold, shape: 'triangle' }, { label: 'Filled = default, hollow = paid in full', color: C.muted, shape: 'ring' }];
    if (S.shade !== '-1') { shadeRegion(f, gridProbs(m[+S.shade].pred, S.x, S.y, 90, 60), C.class0, C.class1); leg.push({ label: 'Predicts paid in full', color: C.class0, shape: 'box', opacity: 0.35 }, { label: 'Predicts default', color: C.class1, shape: 'box', opacity: 0.35 }); }
    f.points(Core.pick(x, tr), Core.pick(y, tr), { color: C.train, opacity: 0.45, r: 2.7, hollow: i => yy[tr[i]] === 0 });
    f.points(Core.pick(x, ho), Core.pick(y, ho), { color: C.hold, opacity: 0.5, r: 2.7, shape: 'triangle', hollow: i => yy[ho[i]] === 0 });
    [0, 1, 2, 3].forEach(i => {
      if (!S.bounds[i]) return;
      const g = gridProbs(m[i].pred, S.x, S.y, 90, 60);
      f.add('<path d="' + Charts.contourPath(f, g.xs, g.ys, g.vals, 0.5) + '" fill="none" stroke="' + MCOL[i] + '" stroke-width="2.6" stroke-linecap="round"/>');
      leg.push({ label: m[i].short + ' boundary', color: MCOL[i], shape: 'line' });
    });
    f.render($('cb-scatter'), leg);
    UI.foldStrip($('cb-folds'), res.folds, S.K);

    // benchmark table
    const n3 = v => ({ t: v.toFixed(4), num: 1 });
    $('cb-table').innerHTML = UI.table(['Candidate', { t: 'Parameters', num: 1 }, { t: 'Accuracy, in-sample', num: 1 }, { t: 'Accuracy, cross-validated', num: 1 }, { t: 'Accuracy, holdout', num: 1 }, { t: 'AUC, in-sample', num: 1 }, { t: 'AUC, cross-validated', num: 1 }, { t: 'AUC, holdout', num: 1 }],
      m.map((r, i) => [r.label + (i === res.best ? '<span class="tag">selected</span>' : ''), { t: r.params, num: 1 }, n3(r.ins.acc), n3(r.cv.acc), n3(r.hold.acc), n3(r.ins.auc), n3(r.cv.auc), n3(r.hold.auc)]), i => (i === res.best ? 'selected' : ''));
    const ord = k => m.map((_, i) => i).sort((a, b) => m[b].cv[k] - m[a].cv[k]).map(i => m[i].short), oa = ord('acc'), ou = ord('auc'), b = m[res.best];
    const base = 1 - Core.mean(res.yHold);
    $('cb-select').innerHTML = 'Expected in-sample error here is 1 − in-sample accuracy; a higher accuracy is a lower error. <b>' + b.label + '</b> has the highest cross-validated accuracy (' + b.cv.acc.toFixed(4) + ') and is selected. On the holdout partition its accuracy is <b>' + b.hold.acc.toFixed(4) + '</b> and its AUC is <b>' + b.hold.auc.toFixed(4) + '</b>; predicting "paid in full" for every holdout loan would score ' + base.toFixed(4) + '. ' +
      'Ranked by cross-validated accuracy the order is ' + oa.join(', ') + '; ranked by cross-validated AUC it is ' + ou.join(', ') + '. ' +
      (oa.join() === ou.join() ? 'The two measures rank the models the same way.' : 'The two measures disagree. Accuracy judges each model at one threshold, 50%; AUC judges how well it orders the loans across every threshold. A model can rank loans well overall and still put its 50% cut in a slightly worse place, or the reverse.');
    const grp = k => m.map(r => ({ label: r.short, values: [r.ins[k], r.cv[k], r.hold[k]] }));
    const ser = [{ label: 'In-sample', color: C.train }, { label: 'Cross-validated', color: C.cv }, { label: 'Holdout', color: C.hold }], f3 = v => v.toFixed(3);
    Charts.groupedBars($('cb-bars-acc'), grp('acc'), ser, { w: 520, h: 320, ylab: 'Accuracy', labels: true, tipfmt: f3 });
    Charts.groupedBars($('cb-bars-auc'), grp('auc'), ser, { w: 520, h: 320, ylab: 'AUC', labels: true, tipfmt: f3 });
    renderDiag(); renderModels();
  }
  function renderDiag() {
    const m = res.models, y = res.yHold, t = S.thr, k = +S.cm;
    $('cb-thr').value = t; $('cb-thr-v').textContent = t.toFixed(2);
    const cm = Core.confusion(y, m[k].probHold, t), n = y.length, cell = (v, lab, cls) => '<td class="' + cls + '"><b>' + v + '</b><span>' + lab + '</span></td>';
    $('cb-cm').innerHTML = '<table class="cm"><tr><th></th><th>Predicted: paid (0)</th><th>Predicted: default (1)</th><th>Total</th></tr>' +
      '<tr><th>Actual: paid (0)</th>' + cell(cm.tn, 'true negatives', 'good') + cell(cm.fp, 'false positives', 'bad') + cell(cm.tn + cm.fp, 'actual 0', 'tot') + '</tr>' +
      '<tr><th>Actual: default (1)</th>' + cell(cm.fn, 'false negatives', 'bad') + cell(cm.tp, 'true positives', 'good') + cell(cm.fn + cm.tp, 'actual 1', 'tot') + '</tr>' +
      '<tr><th>Total</th>' + cell(cm.tn + cm.fn, 'predicted 0', 'tot') + cell(cm.fp + cm.tp, 'predicted 1', 'tot') + cell(n, 'holdout rows', 'tot') + '</tr></table>' +
      UI.stats([{ label: 'Accuracy = (TP + TN) / n', value: cm.accuracy.toFixed(4) }, { label: 'Sensitivity = TP / (TP + FN)', value: cm.sensitivity.toFixed(4) }, { label: 'Specificity = TN / (TN + FP)', value: cm.specificity.toFixed(4) }]) +
      '<p class="caption">' + m[k].label + ' at a threshold of ' + t.toFixed(2) + '. Sensitivity is the share of actual defaults caught; specificity is the share of good loans correctly passed. Model selection always uses the 50% threshold; the slider changes only this panel.</p>';
    const f = Charts.frame({ w: 520, h: 400, x: [0, 1], y: [0, 1], xlab: 'False positive rate (1 − specificity)', ylab: 'True positive rate (sensitivity)', xgrid: true });
    f.line([0, 1], [0, 1], { color: C.muted, dash: '5 4', width: 1.5 });
    m.forEach((r, i) => { const pts = Core.roc(y, r.probHold); f.line(pts.map(p => p.fpr), pts.map(p => p.tpr), { color: MCOL[i], width: i === k ? 3 : 2 }); });
    m.forEach((r, i) => { const c = Core.confusion(y, r.probHold, t); f.points([1 - c.specificity], [c.sensitivity], { color: MCOL[i], shape: 'ring', r: 5.5, tip: () => r.short + ' at threshold ' + t.toFixed(2) + ': sensitivity ' + c.sensitivity.toFixed(3) + ', specificity ' + c.specificity.toFixed(3) }); });
    f.render($('cb-roc'), m.map((r, i) => ({ label: r.short + ' (AUC ' + r.hold.auc.toFixed(3) + ')', color: MCOL[i], shape: 'line' })).concat([{ label: 'Random ranking', color: C.muted, shape: 'dash' }]));
  }

  /* ------------------------------------------------ Part 8 */
  function lamTicks(grid) { return [0, 5, 10, 15, 20, 25].map(i => ({ v: i, label: UI.lam(grid[i]) })); }
  function errChart(xs, tk, ins, cv, bestX, curX, xlab) {
    let lo = Infinity, hi = 0; ins.concat(cv).forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const pad = (hi - lo) * 0.1 || 0.01;
    const f = Charts.frame({ w: 520, h: 320, x: [Math.min.apply(null, xs) - 0.5, Math.max.apply(null, xs) + 0.5], y: [Math.max(0, lo - pad), hi + pad], xlab: xlab, ylab: 'Misclassification rate', xticks: tk });
    f.line(xs, ins, { color: C.train }).line(xs, cv, { color: C.hold });
    f.points(xs, ins, { color: C.train, opacity: 1, r: 3, tip: i => 'In-sample: ' + ins[i].toFixed(4) }).points(xs, cv, { color: C.hold, opacity: 1, r: 3, tip: i => 'Cross-validated: ' + cv[i].toFixed(4) });
    f.vline(bestX, { color: C.ink, label: 'tuned' }).vline(curX, { color: C.ink, dash: '4 4', width: 1 });
    f.render($('ct-err'), [{ label: 'Expected in-sample error', color: C.train, shape: 'line' }, { label: 'Cross-validated error', color: C.hold, shape: 'line' }]);
  }
  function renderTune() {
    $('ct-settings').textContent = 'Using the partition from Part 7: seed ' + S.seed + ', training share ' + Math.round(S.share * 100) + '%, K = ' + S.K + '.';
    if (!tune) { ['ct-info', 'ct-summary'].forEach(id => { $(id).innerHTML = '<p class="busy">Computing…</p>'; }); return; }
    const m = res.models, tr = res.part.train, ho = res.part.hold, isPen = T.model !== 'tree', sl = $('ct-slider');
    $('ct-model').value = T.model; $('ct-pen-box').hidden = !isPen; $('ct-paths-box').hidden = !isPen;
    document.querySelectorAll('input[name=ct-pen]').forEach(r => { r.checked = r.value === T.pen; });
    let p, gi, pred, info;
    if (isPen) {
      const mi = ['lpm', 'logit', 'probit'].indexOf(T.model);
      p = tune[T.model][T.pen]; sl.min = 0; sl.max = 25; if (T.idx > 25) T.idx = 0; sl.value = T.idx; gi = T.idx;
      $('ct-slider-name').textContent = 'λ'; $('ct-slider-v').textContent = UI.lam(p.grid[gi]);
      errChart(p.grid.map((_, i) => i), lamTicks(p.grid), p.ins, p.cv, p.best, gi, 'λ (' + T.pen + ')');
      let lo = 0, hi = 0; p.coefs.forEach(c => c.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
      const pad = (hi - lo) * 0.08, f = Charts.frame({ w: 520, h: 320, x: [-0.5, 25.5], y: [lo - pad, hi + pad], xlab: 'λ (' + T.pen + ')', ylab: 'Coefficient', xticks: lamTicks(p.grid) });
      f.hline(0, { color: C.axis });
      FEAT.forEach((nm, j) => f.line(p.grid.map((_, i) => i), p.coefs.map(c => c[j]), { color: PCOL[j], dash: j >= 5 ? '6 3' : null }));
      f.vline(p.best, { color: C.ink, label: 'tuned' }).vline(gi, { color: C.ink, dash: '4 4', width: 1 });
      f.render($('ct-paths'), FEAT.map((nm, j) => ({ label: nm, color: PCOL[j], shape: j >= 5 ? 'dash' : 'line' })));
      pred = Core.clsFit(m[mi].def, data, tr, T.pen, p.grid[gi]);
      info = [{ label: 'λ at the slider', value: UI.lam(p.grid[gi]) }];
    } else {
      p = tune.tree; const n = p.grid.length; sl.min = 0; sl.max = n - 1; if (T.idx > n - 1) T.idx = 0; sl.value = T.idx; gi = n - 1 - T.idx;
      $('ct-slider-name').textContent = 'Tree depth'; $('ct-slider-v').textContent = p.grid[gi];
      const order = p.grid.map((_, i) => n - 1 - i);
      errChart(order.map((_, i) => i), order.map((g, i) => ({ v: i, label: String(p.grid[g]) })), order.map(g => p.ins[g]), order.map(g => p.cv[g]), order.indexOf(p.best), T.idx, 'Tree depth');
      pred = Core.clsFit({ kind: 'tree', depth: p.grid[gi] }, data, tr);
      info = [{ label: 'Depth at the slider', value: p.grid[gi] + ' (' + Core.treeLeaves(pred.tree) + ' leaves)' }];
    }
    info.push({ label: 'In-sample accuracy', value: (1 - p.ins[gi]).toFixed(4) }, { label: 'Cross-validated accuracy', value: (1 - p.cv[gi]).toFixed(4) }, { label: 'Holdout accuracy', value: (1 - p.hold[gi]).toFixed(4) },
      { label: 'Holdout AUC', value: p.holdAuc[gi].toFixed(4) }, { label: 'Tuned value', value: isPen ? UI.lam(p.grid[p.best]) : p.grid[p.best] });
    $('ct-info').innerHTML = UI.stats(info);
    const g = gridProbs(pred, 'term_months', 'amount_approved', 90, 60), x = cols.term_months, y = cols.amount_approved, yy = data.y;
    const f = Charts.frame({ h: 380, x: g.xr, y: g.yr, xlab: 'Term (months)', ylab: 'Amount approved' });
    shadeRegion(f, g, null, C.class1);
    f.add('<path d="' + Charts.contourPath(f, g.xs, g.ys, g.vals, 0.5) + '" fill="none" stroke="' + C.ink + '" stroke-width="2.2"/>');
    const h0 = ho.filter(i => yy[i] === 0), h1 = ho.filter(i => yy[i] === 1);
    f.points(Core.pick(x, h0), Core.pick(y, h0), { color: C.class0, opacity: 0.5, r: 2.8 }).points(Core.pick(x, h1), Core.pick(y, h1), { color: C.class1, opacity: 0.65, r: 2.8, shape: 'triangle' });
    f.render($('ct-fit'), [{ label: 'Paid in full', color: C.class0 }, { label: 'Default', color: C.class1, shape: 'triangle' }, { label: 'Predicts default', color: C.class1, shape: 'box', opacity: 0.35 }, { label: '50% boundary', color: C.ink, shape: 'line' }]);
    renderSummary();
  }
  function renderSummary() {
    const rows = [], f4 = v => ({ t: v.toFixed(4), num: 1 });
    tune.summary.forEach(s => s.tuned.forEach((tv, i) => {
      const d = s.accAfter[i] - s.accBefore[i], same = Math.abs(d) < 5e-5;
      const r = [{ t: s.labels ? s.labels[i][0].toUpperCase() + s.labels[i].slice(1) + ' λ' : s.what }, { t: typeof tv === 'number' ? UI.lam(tv) : tv, num: 1 }, f4(s.accBefore[i]), f4(s.accAfter[i]), f4(s.aucBefore[i]), f4(s.aucAfter[i]),
        { t: same ? 'No change in accuracy' : (d > 0 ? '<span class="yes">Yes</span> (+' + d.toFixed(4) + ')' : '<span class="no">No</span> (' + d.toFixed(4) + ')') }];
      if (i === 0) r.unshift({ t: s.model, span: s.tuned.length });
      rows.push(r);
    }));
    $('ct-summary').innerHTML = UI.table(['Model', 'What was tuned or regularized', { t: 'Tuned value', num: 1 }, { t: 'Holdout accuracy before', num: 1 }, { t: 'Holdout accuracy after', num: 1 }, { t: 'Holdout AUC before', num: 1 }, { t: 'Holdout AUC after', num: 1 }, 'Improved?'], rows);
    const R = ranking();
    $('ct-rank').innerHTML = 'Every model could be tuned or regularized, so no row is "not applicable". Ranked by holdout accuracy, the order before tuning is ' + R.before.join(', ') + '; after tuning it is ' + R.after.join(', ') + '. The ranking <b>' + (R.before.join() === R.after.join() ? 'did not change' : 'changed') + '</b>. For the three penalized models the "after" value uses whichever penalty had the lower cross-validated error. A tuned λ at or near zero means cross-validation found nothing to gain from shrinking: the model was not overfitting to begin with.';
  }
  function ranking() {
    const m = res.models, names = m.map(r => r.short);
    const pen = t => (t.ridge.cv[t.ridge.best] <= t.lasso.cv[t.lasso.best] ? t.ridge : t.lasso);
    const ps = ['lpm', 'logit', 'probit'].map(id => pen(tune[id])).concat([tune.tree]);
    const before = m.map(r => r.hold.acc), after = ps.map(p => 1 - p.hold[p.best]);
    const ord = v => names.map((n, i) => i).sort((a, b) => v[b] - v[a]).map(i => names[i]);
    return { names: names, before: ord(before), after: ord(after), afterVals: after, aucAfter: ps.map(p => p.holdAuc[p.best]), cvAfter: ps.map(p => 1 - p.cv[p.best]) };
  }

  /* ------------------------------------------------ wiring */
  function update() {
    compute(); renderBench(); renderTune(); Main.closing();
    setTimeout(() => { tune = Core.clsTuning(data, res); renderTune(); Main.closing(); }, 40);
  }
  function init(columns) {
    cols = columns; data = Setup.clsData(cols);
    renderCard();
    UI.options($('c5-var'), VARS.map(v => ({ v: v.key, t: v.label })), 'term_months');
    UI.options($('c5-sx'), AXES.map(v => ({ v: v.key, t: v.label })), 'term_months');
    UI.options($('c5-sy'), AXES.map(v => ({ v: v.key, t: v.label })), 'amount_approved');
    UI.options($('cb-x'), AXES.map(v => ({ v: v.key, t: v.label })), S.x);
    UI.options($('cb-y'), AXES.map(v => ({ v: v.key, t: v.label })), S.y);
    ['c5-var', 'c5-bins', 'c5-split'].forEach(id => on(id, 'input', renderDist));
    ['c5-sx', 'c5-sy'].forEach(id => on(id, 'input', renderDescScatter));
    UI.onRestore('c5-dist', () => { $('c5-var').value = 'term_months'; $('c5-bins').value = 30; $('c5-split').checked = true; renderDist(); });
    UI.onRestore('c5-scatter', () => { $('c5-sx').value = 'term_months'; $('c5-sy').value = 'amount_approved'; renderDescScatter(); });
    renderDist(); renderDescScatter(); renderCorr();

    on('cb-seed', 'change', e => { const v = Math.floor(+e.target.value); if (v >= 1) { S.seed = v; update(); } else e.target.value = S.seed; });
    on('cb-repart', 'click', () => { if (!$('cb-lock').checked) S.seed = UI.newSeed(); update(); });
    on('cb-share', 'input', e => { $('cb-share-v').textContent = e.target.value + '%'; });
    on('cb-share', 'change', e => { S.share = +e.target.value / 100; update(); });
    on('cb-K', 'change', e => { S.K = +e.target.value; update(); });
    on('cb-x', 'change', e => { S.x = e.target.value; renderBench(); });
    on('cb-y', 'change', e => { S.y = e.target.value; renderBench(); });
    [0, 1, 2, 3].forEach(i => on('cb-b' + i, 'change', e => { S.bounds[i] = e.target.checked; renderBench(); }));
    on('cb-shade', 'change', e => { S.shade = e.target.value; renderBench(); });
    on('cb-dl', 'click', () => UI.download('partition_classification.csv', Setup.partitionCSV(res)));
    UI.onRestore('cb', () => { Object.assign(S, { seed: D.seed, share: D.share, K: D.K, x: 'term_months', y: 'amount_approved', bounds: [false, true, false, true], shade: '-1' }); $('cb-lock').checked = false; update(); });
    on('cb-cm-model', 'change', e => { S.cm = e.target.value; renderDiag(); });
    on('cb-thr', 'input', e => { S.thr = +e.target.value; renderDiag(); });
    UI.onRestore('cb-diag', () => { S.cm = '1'; S.thr = 0.5; $('cb-cm-model').value = '1'; renderDiag(); });

    on('ct-model', 'change', e => { T.model = e.target.value; T.idx = 0; renderTune(); });
    document.querySelectorAll('input[name=ct-pen]').forEach(r => r.addEventListener('change', e => { T.pen = e.target.value; renderTune(); }));
    on('ct-slider', 'input', e => { T.idx = +e.target.value; renderTune(); });
    on('ct-jump', 'click', () => { if (!tune) return; T.idx = T.model === 'tree' ? tune.tree.grid.length - 1 - tune.tree.best : tune[T.model][T.pen].best; renderTune(); });
    UI.onRestore('ct', () => { Object.assign(T, { model: 'lpm', pen: 'ridge', idx: 0 }); renderTune(); });
    update();
  }
  return { init, get res() { return res; }, get tune() { return tune; }, ranking, S };
})();
