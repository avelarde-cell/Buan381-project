/* setup.js: turns the embedded data columns into the arrays the models use,
   and holds the default settings. Shared by the page and by Node. */
const Setup = (function () {
  'use strict';
  const Lib = (typeof module !== 'undefined' && typeof require === 'function') ? require('./core.js') : Core;
  const DEFAULTS = { seed: 381, share: 0.7, K: 5, knots: 3, k: 10, depth: 3 };

  // Regression. Output: sale price in thousands of dollars.
  // Borough enters as three indicators; Queens (the most common) is the baseline.
  const REG_INPUTS = ['gross_sqft', 'land_sqft', 'year_built', 'Bronx', 'Brooklyn', 'Staten Island'];
  function regData(c) {
    const n = c.sale_price.length, X = [];
    for (let i = 0; i < n; i++) {
      X.push([c.gross_sqft[i], c.land_sqft[i], c.year_built[i],
        c.borough[i] === 'Bronx' ? 1 : 0, c.borough[i] === 'Brooklyn' ? 1 : 0, c.borough[i] === 'Staten Island' ? 1 : 0]);
    }
    return { y: c.sale_price.map(v => v / 1000), x: c.gross_sqft.slice(), X: X, names: REG_INPUTS };
  }

  // Classification. Output: default (1) or paid in full (0).
  // Urban/rural enters as two indicators; Urban (the most common) is the baseline.
  const CLS_INPUTS = ['term_months', 'amount_approved', 'sba_portion', 'employees', 'jobs_created',
    'jobs_retained', 'new_business', 'real_estate', 'Rural', 'Undefined'];
  function clsData(c) {
    const n = c.default.length, X = [];
    for (let i = 0; i < n; i++) {
      X.push([c.term_months[i], c.amount_approved[i], c.sba_portion[i], c.employees[i], c.jobs_created[i],
        c.jobs_retained[i], c.new_business[i], c.real_estate[i],
        c.urban_rural[i] === 'Rural' ? 1 : 0, c.urban_rural[i] === 'Undefined' ? 1 : 0]);
    }
    return { y: c.default.slice(), X: X, names: CLS_INPUTS };
  }

  // The partition as a CSV: one line per row of the cleaned data file, in the
  // order the rows were shuffled. `row` counts from 1; `fold` is 1..K for
  // training rows and blank for holdout rows.
  function partitionCSV(res) {
    const lines = ['row,partition,fold'];
    res.part.train.forEach((r, i) => lines.push((r + 1) + ',train,' + (res.folds[i] + 1)));
    res.part.hold.forEach(r => lines.push((r + 1) + ',holdout,'));
    return lines.join('\n') + '\n';
  }

  // Every number the replication scripts must reproduce, as one plain object.
  function collect(rr, rt, cr, ct) {
    const lin = f => [f.b0].concat(f.beta);
    const pen = (paths, base) => {
      const o = {};
      ['ridge', 'lasso'].forEach(k => {
        const p = paths[k], b = p.best;
        o[k] = { lambda: p.grid[b], cv: p.cv[b], hold: p.hold[b], coef: [p.b0[b]].concat(p.coefs[b]), coef_at_zero: [p.b0[0]].concat(p.coefs[0]) };
        if (p.holdAuc) o[k].hold_auc = p.holdAuc[b];
      });
      return o;
    };
    const reg = { n_train: rr.part.train.length, n_hold: rr.part.hold.length, best_degree: rr.bestDeg, benchmark: {}, coef: {}, tuning: {} };
    rr.models.forEach(m => { reg.benchmark[m.id] = { ins: m.ins, cv: m.cv, hold: m.hold }; if (m.pred.fit) reg.coef[m.id] = lin(m.pred.fit); });
    reg.knots = rr.models[4].pred.feat.info.interior;
    reg.tuning.poly = pen(rt.poly); reg.tuning.linear = pen(rt.linear);
    reg.tuning.spline = { knots: rt.spline.grid[rt.spline.best], cv: rt.spline.cv[rt.spline.best], hold: rt.spline.hold[rt.spline.best] };
    reg.tuning.knn = { k: rt.knn.grid[rt.knn.best], cv: rt.knn.cv[rt.knn.best], hold: rt.knn.hold[rt.knn.best] };
    const cls = { n_train: cr.part.train.length, n_hold: cr.part.hold.length, selected: cr.models[cr.best].id, benchmark: {}, coef: {}, confusion: {}, iterations: {}, tuning: {} };
    cr.models.forEach(m => {
      cls.benchmark[m.id] = { acc_ins: m.ins.acc, acc_cv: m.cv.acc, acc_hold: m.hold.acc, auc_ins: m.ins.auc, auc_cv: m.cv.auc, auc_hold: m.hold.auc };
      const c = Lib.confusion(cr.yHold, m.probHold, 0.5);
      cls.confusion[m.id] = { tn: c.tn, fp: c.fp, fn: c.fn, tp: c.tp };
      if (m.pred.fit) { cls.coef[m.id] = lin(m.pred.fit); if (m.pred.fit.iterations) cls.iterations[m.id] = m.pred.fit.iterations; }
    });
    cls.lpm_outside = cr.models[0].outside;
    cls.tree_leaves = Lib.treeLeaves(cr.models[3].pred.tree);
    ['lpm', 'logit', 'probit'].forEach(id => { cls.tuning[id] = pen(ct[id]); ['ridge', 'lasso'].forEach(k => { cls.tuning[id][k].hold = 1 - cls.tuning[id][k].hold; cls.tuning[id][k].cv = 1 - cls.tuning[id][k].cv; }); });
    const tp = ct.tree, b = tp.best;
    cls.tuning.tree = { depth: tp.grid[b], cv: 1 - tp.cv[b], hold: 1 - tp.hold[b], hold_auc: tp.holdAuc[b] };
    return { settings: { seed_regression: rr.opts.seed, seed_classification: cr.opts.seed, share: rr.opts.share, K: rr.opts.K, knots: rr.opts.knots, k: rr.opts.k, depth: cr.opts.depth }, regression: reg, classification: cls };
  }
  return { DEFAULTS, REG_INPUTS, CLS_INPUTS, regData, clsData, partitionCSV, collect };
})();
if (typeof module !== 'undefined') module.exports = Setup;
