/* ===========================================================================
   core.js: every calculation the page performs, with no reference to the page.
   The same file runs in the browser and in Node (tools/dump_defaults.js), so
   the numbers on the page and the numbers the replication scripts are checked
   against come from one piece of code.
   =========================================================================== */
const Core = (function () {
  'use strict';

  /* ---------- seeded random numbers, partition, folds ---------- */

  // mulberry32: a small seeded generator. Same seed, same sequence.
  function rng(seed) {
    let a = (seed >>> 0);
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Shuffle the row numbers 0..n-1 (Fisher-Yates); the first share*n are the
  // training partition, the rest the holdout partition.
  function partition(n, seed, share) {
    const r = rng(seed), idx = [];
    for (let i = 0; i < n; i++) idx.push(i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
    }
    const nTrain = Math.round(share * n);
    return { train: idx.slice(0, nTrain), hold: idx.slice(nTrain) };
  }

  // Deal the training rows, in their shuffled order, into K folds.
  function foldIds(nTrain, K) {
    const f = [];
    for (let i = 0; i < nTrain; i++) f.push(i % K);
    return f;
  }

  /* ---------- descriptive statistics ---------- */

  function mean(v) { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s / v.length; }
  function sd(v) { // sample standard deviation (n - 1)
    const m = mean(v); let s = 0;
    for (let i = 0; i < v.length; i++) s += (v[i] - m) * (v[i] - m);
    return Math.sqrt(s / (v.length - 1));
  }
  function quantileSorted(s, p) { // linear interpolation (R type 7, numpy default)
    const h = (s.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
    return s[lo] + (h - lo) * (s[hi] - s[lo]);
  }
  function quantile(v, p) { return quantileSorted(v.slice().sort((a, b) => a - b), p); }
  function corr(a, b) {
    const ma = mean(a), mb = mean(b); let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < a.length; i++) {
      sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) * (a[i] - ma); sbb += (b[i] - mb) * (b[i] - mb);
    }
    return sab / Math.sqrt(saa * sbb);
  }

  /* ---------- linear algebra ---------- */

  // Solve A x = b by Gaussian elimination with partial pivoting.
  function solve(A, b) {
    const n = b.length, M = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      const t = M[c]; M[c] = M[p]; M[p] = t;
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c];
        if (f !== 0) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Array(n);
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n];
      for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
      x[r] = s / M[r][r];
    }
    return x;
  }

  // Column means and sample standard deviations of a matrix (array of rows).
  function colStats(X) {
    const p = X[0].length, mu = [], s = [];
    for (let j = 0; j < p; j++) {
      const col = X.map(r => r[j]);
      mu.push(mean(col)); s.push(sd(col));
    }
    return { mu: mu, sd: s };
  }
  function standardize(X, st) {
    return X.map(r => r.map((v, j) => (v - st.mu[j]) / st.sd[j]));
  }
  function softThreshold(v, t) { return v > t ? v - t : (v < -t ? v + t : 0); }

  /* ---------- feature builders for the one-input models ----------
     Each builder looks only at the training values it is given and returns a
     function that turns any x values into feature columns. */

  function polyFeatures(xTrain, degree) {
    const m = mean(xTrain), s = sd(xTrain);
    const f = function (x) {
      return x.map(v => {
        const z = (v - m) / s, row = []; let pw = 1;
        for (let d = 1; d <= degree; d++) { pw *= z; row.push(pw); }
        return row;
      });
    };
    f.info = { center: m, scale: s, degree: degree };
    return f;
  }

  // Natural cubic regression spline: interior knots at evenly spaced quantiles
  // of the training x, boundary knots at its minimum and maximum.
  function splineFeatures(xTrain, nKnots) {
    const m = mean(xTrain), s = sd(xTrain);
    const sorted = xTrain.slice().sort((a, b) => a - b);
    const knots = [sorted[0]];
    for (let i = 1; i <= nKnots; i++) knots.push(quantileSorted(sorted, i / (nKnots + 1)));
    knots.push(sorted[sorted.length - 1]);
    const kz = knots.map(k => (k - m) / s), M = kz.length;
    const cube = v => (v > 0 ? v * v * v : 0);
    const d = (z, k) => (cube(z - kz[k]) - cube(z - kz[M - 1])) / (kz[M - 1] - kz[k]);
    const f = function (x) {
      return x.map(v => {
        const z = (v - m) / s, row = [z], last = d(z, M - 2);
        for (let k = 0; k < M - 2; k++) row.push(d(z, k) - last);
        return row;
      });
    };
    f.info = { center: m, scale: s, knots: knots, interior: knots.slice(1, -1) };
    return f;
  }

  /* ---------- linear models: least squares, ridge, lasso ----------
     Cost: C(b) = mean squared error, plus lambda * sum(b_j^2) for ridge or
     lambda * sum(|b_j|) for lasso. Feature columns are standardized with the
     mean and standard deviation of the rows the model is estimated on. The
     intercept is not penalized. */

  function fitLinear(F, y, penalty, lambda) {
    const n = y.length, p = F[0].length, st = colStats(F), Z = standardize(F, st);
    const ybar = mean(y), G = [], c = [];
    for (let j = 0; j < p; j++) {
      G.push(new Array(p).fill(0)); let s = 0;
      for (let i = 0; i < n; i++) s += Z[i][j] * (y[i] - ybar);
      c.push(s / n);
    }
    for (let j = 0; j < p; j++) for (let k = j; k < p; k++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += Z[i][j] * Z[i][k];
      G[j][k] = s / n; G[k][j] = s / n;
    }
    let beta, sweeps = 0;
    if (penalty === 'lasso' && lambda > 0) {
      const r = lassoQuadratic(G, c, lambda / 2, null);
      beta = r.beta; sweeps = r.sweeps;
    } else {
      const A = G.map((row, j) => row.map((v, k) => v + (j === k && penalty === 'ridge' ? lambda : 0)));
      beta = solve(A, c);
    }
    return { b0: ybar, beta: beta, st: st, G: G, c: c, sweeps: sweeps };
  }

  // Coordinate descent for: minimize (1/2) b'Gb - c'b + t * sum |b_j|.
  // `free` marks coefficients that are not penalized (the intercept in a GLM).
  function lassoQuadratic(G, c, t, free, start) {
    const p = c.length, beta = start ? start.slice() : new Array(p).fill(0);
    let sweeps = 0;
    for (; sweeps < 100000; sweeps++) {
      let maxChange = 0;
      for (let j = 0; j < p; j++) {
        let rho = c[j];
        for (let k = 0; k < p; k++) if (k !== j) rho -= G[j][k] * beta[k];
        const nb = (free && free[j] ? rho : softThreshold(rho, t)) / G[j][j];
        const ch = Math.abs(nb - beta[j]);
        if (ch > maxChange) maxChange = ch;
        beta[j] = nb;
      }
      if (maxChange < 1e-10) { sweeps++; break; }
    }
    return { beta: beta, sweeps: sweeps };
  }

  function predictLinear(fit, F) {
    return standardize(F, fit.st).map(z => {
      let s = fit.b0;
      for (let j = 0; j < z.length; j++) s += fit.beta[j] * z[j];
      return s;
    });
  }

  /* ---------- logit and probit: iteratively reweighted least squares ----------
     Cost: C(b) = mean negative log-likelihood (the cross-entropy error for
     logit), plus the same ridge or lasso penalty. Run to convergence. */

  function erfc(x) {
    const ax = Math.abs(x); let r;
    if (ax < 2.5) { // Taylor series of erf
      let term = ax, sum = ax;
      for (let n = 1; n < 200; n++) {
        term *= -ax * ax / n;
        const add = term / (2 * n + 1);
        sum += add;
        if (Math.abs(add) < 1e-17 * Math.abs(sum)) break;
      }
      r = 1 - 2 / Math.sqrt(Math.PI) * sum;
    } else {       // continued fraction
      let f = 0;
      for (let k = 60; k >= 1; k--) f = (k / 2) / (ax + f);
      r = Math.exp(-ax * ax) / Math.sqrt(Math.PI) / (ax + f);
    }
    return x >= 0 ? r : 2 - r;
  }
  function pnorm(x) { return 0.5 * erfc(-x / Math.SQRT2); }
  function dnorm(x) { return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI); }
  function logistic(x) { return 1 / (1 + Math.exp(-x)); }

  function fitGLM(F, y, link, penalty, lambda) {
    const n = y.length, p = F[0].length, st = colStats(F), Z = standardize(F, st);
    const q = p + 1;                       // coefficient 0 is the intercept
    let b = new Array(q).fill(0), iter = 0, converged = false;
    const free = b.map((_, j) => j === 0);
    for (; iter < 200 && !converged;) {
      iter++;
      const A = [], cv = new Array(q).fill(0);
      for (let j = 0; j < q; j++) A.push(new Array(q).fill(0));
      for (let i = 0; i < n; i++) {
        const z = Z[i]; let eta = b[0];
        for (let j = 0; j < p; j++) eta += b[j + 1] * z[j];
        let pr, w, work;
        if (link === 'logit') {
          pr = Math.min(Math.max(logistic(eta), 1e-10), 1 - 1e-10);
          w = pr * (1 - pr); work = eta + (y[i] - pr) / w;
        } else {
          pr = Math.min(Math.max(pnorm(eta), 1e-10), 1 - 1e-10);
          const d = Math.max(dnorm(eta), 1e-10);
          w = d * d / (pr * (1 - pr)); work = eta + (y[i] - pr) / d;
        }
        for (let j = 0; j < q; j++) {
          const xj = j === 0 ? 1 : z[j - 1], wx = w * xj;
          cv[j] += wx * work;
          for (let k = j; k < q; k++) A[j][k] += wx * (k === 0 ? 1 : z[k - 1]);
        }
      }
      for (let j = 0; j < q; j++) {
        cv[j] /= n;
        for (let k = j; k < q; k++) { A[j][k] /= n; A[k][j] = A[j][k]; }
      }
      let nb;
      if (penalty === 'lasso' && lambda > 0) {
        nb = lassoQuadratic(A, cv, lambda, free, b).beta;
      } else {
        if (penalty === 'ridge') for (let j = 1; j < q; j++) A[j][j] += 2 * lambda;
        nb = solve(A, cv);
      }
      let maxChange = 0;
      for (let j = 0; j < q; j++) maxChange = Math.max(maxChange, Math.abs(nb[j] - b[j]));
      b = nb;
      if (maxChange < 1e-9) converged = true;
    }
    return { b0: b[0], beta: b.slice(1), st: st, link: link, iterations: iter, converged: converged };
  }

  function predictGLM(fit, F) {
    return standardize(F, fit.st).map(z => {
      let s = fit.b0;
      for (let j = 0; j < z.length; j++) s += fit.beta[j] * z[j];
      return fit.link === 'logit' ? logistic(s) : pnorm(s);
    });
  }

  /* ---------- k-nearest neighbors (numeric prediction) ----------
     Inputs standardized with the estimation rows. The prediction is the
     average output of the k closest estimation rows (Euclidean distance;
     ties broken by position in the estimation rows). */

  function fitKNN(X, y) { const st = colStats(X); return { st: st, Z: standardize(X, st), y: y }; }

  // For each query row, the outputs of the estimation rows ordered nearest first.
  function knnNeighbors(fit, X, maxK) {
    const Q = standardize(X, fit.st), n = fit.Z.length, p = fit.Z[0].length, out = [];
    const m = Math.min(maxK, n), bd = new Float64Array(m), bi = new Int32Array(m);
    for (let q = 0; q < Q.length; q++) {
      const a = Q[q]; let cnt = 0;
      // Keep the m nearest so far, ordered by distance then by position.
      for (let i = 0; i < n; i++) {
        const b = fit.Z[i]; let s = 0;
        for (let j = 0; j < p; j++) { const e = a[j] - b[j]; s += e * e; }
        if (cnt === m && !(s < bd[m - 1])) continue;
        let pos = cnt < m ? cnt : m - 1;
        while (pos > 0 && bd[pos - 1] > s) { bd[pos] = bd[pos - 1]; bi[pos] = bi[pos - 1]; pos--; }
        bd[pos] = s; bi[pos] = i;
        if (cnt < m) cnt++;
      }
      const ys = [];
      for (let i = 0; i < m; i++) ys.push(fit.y[bi[i]]);
      out.push(ys);
    }
    return out;
  }
  function knnPredictFrom(neigh, k) {
    return neigh.map(ys => { let s = 0; const kk = Math.min(k, ys.length); for (let i = 0; i < kk; i++) s += ys[i]; return s / kk; });
  }

  /* ---------- classification tree (CART) ----------
     Greedy splits that minimize the Gini impurity of the two children.
     A row goes left when its value is <= the threshold. Thresholds are the
     midpoints between neighboring distinct values. Each leaf holds at least
     MIN_LEAF rows and predicts the share of 1s among its training rows. */

  const MIN_LEAF = 5;
  function fitTree(X, y, maxDepth) {
    const p = X[0].length;
    function grow(rows, depth) {
      const n = rows.length; let c = 0;
      for (let i = 0; i < n; i++) c += y[rows[i]];
      const node = { n: n, ones: c, prob: c / n, depth: depth };
      if (depth >= maxDepth || c === 0 || c === n || n < 2 * MIN_LEAF) return node;
      let best = 2 * c * (n - c) / n - 1e-12, bj = -1, bt = 0;
      for (let j = 0; j < p; j++) {
        const ord = rows.slice().sort((a, b) => (X[a][j] - X[b][j]) || (a - b));
        let cL = 0;
        for (let i = 0; i < n - 1; i++) {
          cL += y[ord[i]];
          const v = X[ord[i]][j], w = X[ord[i + 1]][j];
          if (v === w) continue;
          const nL = i + 1, nR = n - nL;
          if (nL < MIN_LEAF || nR < MIN_LEAF) continue;
          const cR = c - cL;
          const score = 2 * cL * (nL - cL) / nL + 2 * cR * (nR - cR) / nR;
          if (score < best - 1e-12) { best = score; bj = j; bt = (v + w) / 2; }
        }
      }
      if (bj < 0) return node;
      node.feature = bj; node.threshold = bt;
      node.left = grow(rows.filter(r => X[r][bj] <= bt), depth + 1);
      node.right = grow(rows.filter(r => X[r][bj] > bt), depth + 1);
      return node;
    }
    const all = []; for (let i = 0; i < y.length; i++) all.push(i);
    return grow(all, 0);
  }
  function predictTree(tree, X) {
    return X.map(r => { let nd = tree; while (nd.left) nd = r[nd.feature] <= nd.threshold ? nd.left : nd.right; return nd.prob; });
  }
  function treeLeaves(t) { return t.left ? treeLeaves(t.left) + treeLeaves(t.right) : 1; }

  /* ---------- error measures ---------- */

  function rmse(y, yhat) { let s = 0; for (let i = 0; i < y.length; i++) s += (y[i] - yhat[i]) * (y[i] - yhat[i]); return Math.sqrt(s / y.length); }

  function confusion(y, prob, threshold) {
    let tn = 0, fp = 0, fn = 0, tp = 0;
    for (let i = 0; i < y.length; i++) {
      const hat = prob[i] >= threshold ? 1 : 0;
      if (y[i] === 1) { if (hat) tp++; else fn++; } else { if (hat) fp++; else tn++; }
    }
    const n = y.length;
    return { tn: tn, fp: fp, fn: fn, tp: tp, accuracy: (tp + tn) / n,
      sensitivity: tp / (tp + fn), specificity: tn / (tn + fp) };
  }
  function accuracy(y, prob) { return confusion(y, prob, 0.5).accuracy; }

  // Area under the ROC curve: the share of (1, 0) pairs the score ranks
  // correctly, counting ties as one half.
  function auc(y, score) {
    const idx = y.map((_, i) => i).sort((a, b) => score[a] - score[b]);
    let n1 = 0, rankSum = 0, i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && score[idx[j + 1]] === score[idx[i]]) j++;
      const avgRank = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) if (y[idx[k]] === 1) { n1++; rankSum += avgRank; }
      i = j + 1;
    }
    const n0 = y.length - n1;
    return (rankSum - n1 * (n1 + 1) / 2) / (n1 * n0);
  }
  // ROC curve points, one per distinct score, from (0,0) to (1,1).
  function roc(y, score) {
    const idx = y.map((_, i) => i).sort((a, b) => score[b] - score[a]);
    let n1 = 0; for (let i = 0; i < y.length; i++) n1 += y[i];
    const n0 = y.length - n1, pts = [{ fpr: 0, tpr: 0, t: Infinity }];
    let tp = 0, fp = 0, i = 0;
    while (i < idx.length) {
      const s = score[idx[i]];
      while (i < idx.length && score[idx[i]] === s) { if (y[idx[i]] === 1) tp++; else fp++; i++; }
      pts.push({ fpr: fp / n0, tpr: tp / n1, t: s });
    }
    return pts;
  }

  /* ---------- helpers shared by the two analyses ---------- */

  function pick(a, idx) { return idx.map(i => a[i]); }
  function lambdaGrid(lo, hi) { // 0, then 25 values evenly spaced on a log scale
    const g = [0];
    for (let i = 0; i <= 24; i++) g.push(lo * Math.pow(hi / lo, i / 24));
    return g;
  }
  // Index of the lowest error; among values within 1e-12 of the lowest, the
  // last one in the list (lists are ordered so that later = more regularized).
  function argminLast(err) {
    let m = Infinity, at = 0;
    for (let i = 0; i < err.length; i++) if (err[i] < m) m = err[i];
    for (let i = 0; i < err.length; i++) if (err[i] <= m + 1e-12) at = i;
    return at;
  }
  // Split the training rows (already in shuffled order) by fold.
  function foldSplits(trainRows, K) {
    const ids = foldIds(trainRows.length, K), out = [];
    for (let f = 0; f < K; f++) {
      out.push({ fit: trainRows.filter((_, i) => ids[i] !== f), test: trainRows.filter((_, i) => ids[i] === f) });
    }
    return out;
  }

  const KNN_GRID = [1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100];
  const DEPTH_GRID = [8, 7, 6, 5, 4, 3, 2, 1];   // ordered deep to shallow
  const KNOT_GRID = [5, 4, 3, 2, 1];             // ordered flexible to stiff

  /* =======================================================================
     Regression analysis. data = { y: output, x: key input, X: all inputs }.
     opts = { seed, share, K, knots, k }.
     ======================================================================= */

  function regModelDefs(opts) {
    const defs = [];
    for (let d = 1; d <= 4; d++) defs.push({ id: 'poly' + d, label: 'Degree ' + d, kind: 'poly', degree: d, params: d + 1 });
    defs.push({ id: 'spline', label: 'Spline', kind: 'spline', knots: opts.knots, params: opts.knots + 2 });
    defs.push({ id: 'linear', label: 'Multivariate, linear', kind: 'linear' });
    defs.push({ id: 'knn', label: 'Multivariate, k-nearest neighbors', kind: 'knn', k: opts.k });
    return defs;
  }

  // Estimate one regression model on `fitRows`; returns a function that
  // predicts for any list of rows.
  function regFit(def, data, fitRows, penalty, lambda) {
    const y = pick(data.y, fitRows);
    if (def.kind === 'knn') {
      const fit = fitKNN(pick(data.X, fitRows), y);
      const pred = rows => knnPredictFrom(knnNeighbors(fit, pick(data.X, rows), def.k), def.k);
      pred.neighbors = (rows, maxK) => knnNeighbors(fit, pick(data.X, rows), maxK);
      return pred;
    }
    let feat;
    if (def.kind === 'poly') feat = polyFeatures(pick(data.x, fitRows), def.degree);
    else if (def.kind === 'spline') feat = splineFeatures(pick(data.x, fitRows), def.knots);
    const F = rows => (feat ? feat(pick(data.x, rows)) : pick(data.X, rows));
    const fit = fitLinear(F(fitRows), y, penalty || 'none', lambda || 0);
    const pred = rows => predictLinear(fit, F(rows));
    pred.fit = fit; pred.feat = feat;
    pred.curve = xs => predictLinear(fit, feat(xs));
    return pred;
  }

  function regAnalysis(data, opts) {
    const part = partition(data.y.length, opts.seed, opts.share);
    const splits = foldSplits(part.train, opts.K);
    const yTr = pick(data.y, part.train), yHo = pick(data.y, part.hold);
    const models = regModelDefs(opts).map(def => {
      const pred = regFit(def, data, part.train);
      const foldErr = splits.map(s => rmse(pick(data.y, s.test), regFit(def, data, s.fit)(s.test)));
      const predTrain = pred(part.train), predHold = pred(part.hold);
      const m = { id: def.id, label: def.label, def: def, pred: pred, foldErr: foldErr,
        predTrain: predTrain, predHold: predHold,
        ins: rmse(yTr, predTrain), cv: mean(foldErr), hold: rmse(yHo, predHold) };
      if (def.kind === 'linear') def.params = data.X[0].length + 1;
      m.params = def.kind === 'knn' ? 'k = ' + def.k : def.params;
      return m;
    });
    // Degree selection. Find the lowest cross-validated error, then take the
    // simplest degree within one standard error of it (the standard error is
    // the standard deviation of that degree's K fold errors over sqrt(K)).
    let minDeg = 1;
    for (let d = 2; d <= 4; d++) if (models[d - 1].cv < models[minDeg - 1].cv) minDeg = d;
    models.forEach(m => { m.se = sd(m.foldErr) / Math.sqrt(opts.K); });
    let bestDeg = 1;
    while (models[bestDeg - 1].cv > models[minDeg - 1].cv + models[minDeg - 1].se) bestDeg++;
    return { minDeg: minDeg, part: part, splits: splits, folds: foldIds(part.train.length, opts.K), models: models, bestDeg: bestDeg, opts: opts };
  }

  // Ridge or lasso on one coefficient model (the optimal polynomial or the
  // multivariate linear model): errors and coefficients along a lambda grid.
  function regPenaltyPath(data, res, def, penalty) {
    const part = res.part, base = regFit(def, data, part.train);
    let lamMax = 0;
    base.fit.c.forEach(v => { lamMax = Math.max(lamMax, 2 * Math.abs(v)); });
    const grid = penalty === 'ridge' ? lambdaGrid(1e-4, 10) : lambdaGrid(1e-4 * lamMax, lamMax);
    const yTr = pick(data.y, part.train), yHo = pick(data.y, part.hold);
    const out = { penalty: penalty, grid: grid, ins: [], cv: [], hold: [], coefs: [], b0: [] };
    grid.forEach(lam => {
      const pr = regFit(def, data, part.train, penalty, lam);
      out.ins.push(rmse(yTr, pr(part.train)));
      out.hold.push(rmse(yHo, pr(part.hold)));
      out.coefs.push(pr.fit.beta); out.b0.push(pr.fit.b0);
      out.cv.push(mean(res.splits.map(s => rmse(pick(data.y, s.test), regFit(def, data, s.fit, penalty, lam)(s.test)))));
    });
    out.best = argminLast(out.cv);
    return out;
  }

  function regTuning(data, res) {
    const part = res.part, opts = res.opts;
    const yTr = pick(data.y, part.train), yHo = pick(data.y, part.hold);
    const polyDef = res.models[res.bestDeg - 1].def, linDef = res.models[5].def;
    const t = {
      poly: { ridge: regPenaltyPath(data, res, polyDef, 'ridge'), lasso: regPenaltyPath(data, res, polyDef, 'lasso') },
      linear: { ridge: regPenaltyPath(data, res, linDef, 'ridge'), lasso: regPenaltyPath(data, res, linDef, 'lasso') }
    };
    // Spline: number of interior knots.
    const sp = { grid: KNOT_GRID, ins: [], cv: [], hold: [] };
    KNOT_GRID.forEach(kn => {
      const def = { kind: 'spline', knots: kn };
      const pr = regFit(def, data, part.train);
      sp.ins.push(rmse(yTr, pr(part.train))); sp.hold.push(rmse(yHo, pr(part.hold)));
      sp.cv.push(mean(res.splits.map(s => rmse(pick(data.y, s.test), regFit(def, data, s.fit)(s.test)))));
    });
    sp.best = argminLast(sp.cv); t.spline = sp;
    // k-nearest neighbors: number of neighbors.
    const kn = { grid: KNN_GRID, ins: [], cv: [], hold: [] };
    const maxK = KNN_GRID[KNN_GRID.length - 1], knnDef = { kind: 'knn', k: 1 };
    const full = regFit(knnDef, data, part.train);
    const nTr = full.neighbors(part.train, maxK), nHo = full.neighbors(part.hold, maxK);
    const nFold = res.splits.map(s => regFit(knnDef, data, s.fit).neighbors(s.test, maxK));
    KNN_GRID.forEach(k => {
      kn.ins.push(rmse(yTr, knnPredictFrom(nTr, k))); kn.hold.push(rmse(yHo, knnPredictFrom(nHo, k)));
      kn.cv.push(mean(res.splits.map((s, f) => rmse(pick(data.y, s.test), knnPredictFrom(nFold[f], k)))));
    });
    kn.best = argminLast(kn.cv); t.knn = kn;

    const m = res.models;
    t.summary = [
      penaltyRow('Optimal polynomial (degree ' + res.bestDeg + ')', m[res.bestDeg - 1].hold, t.poly),
      { model: 'Spline', what: 'Number of interior knots', tuned: [String(KNOT_GRID[sp.best])], before: [m[4].hold], after: [sp.hold[sp.best]] },
      penaltyRow('Multivariate, linear', m[5].hold, t.linear),
      { model: 'Multivariate, k-nearest neighbors', what: 'Number of neighbors k', tuned: [String(KNN_GRID[kn.best])], before: [m[6].hold], after: [kn.hold[kn.best]] }
    ];
    return t;
  }
  function penaltyRow(name, before, paths) {
    return { model: name, what: 'Ridge and lasso penalty λ', labels: ['ridge', 'lasso'],
      tuned: [paths.ridge.grid[paths.ridge.best], paths.lasso.grid[paths.lasso.best]],
      before: [before, before],
      after: [paths.ridge.hold[paths.ridge.best], paths.lasso.hold[paths.lasso.best]] };
  }

  /* =======================================================================
     Classification analysis. data = { y: 0/1 output, X: all inputs }.
     opts = { seed, share, K, depth }.
     ======================================================================= */

  function clsModelDefs(opts) {
    return [
      { id: 'lpm', label: 'M1: Linear probability model', short: 'LPM', kind: 'lpm' },
      { id: 'logit', label: 'M2: Logit', short: 'Logit', kind: 'logit' },
      { id: 'probit', label: 'M3: Probit', short: 'Probit', kind: 'probit' },
      { id: 'tree', label: 'M4: Classification tree', short: 'Tree', kind: 'tree', depth: opts.depth }
    ];
  }

  // Estimate one classifier on `fitRows`; returns a function giving the
  // predicted probability of a 1 for any list of rows.
  function clsFit(def, data, fitRows, penalty, lambda) {
    const X = pick(data.X, fitRows), y = pick(data.y, fitRows);
    let pred;
    if (def.kind === 'tree') {
      const tree = fitTree(X, y, def.depth);
      pred = rows => predictTree(tree, pick(data.X, rows));
      pred.raw = Xn => predictTree(tree, Xn); pred.tree = tree;
    } else if (def.kind === 'lpm') {
      const fit = fitLinear(X, y, penalty || 'none', lambda || 0);
      pred = rows => predictLinear(fit, pick(data.X, rows));
      pred.raw = Xn => predictLinear(fit, Xn); pred.fit = fit;
    } else {
      const fit = fitGLM(X, y, def.kind, penalty || 'none', lambda || 0);
      pred = rows => predictGLM(fit, pick(data.X, rows));
      pred.raw = Xn => predictGLM(fit, Xn); pred.fit = fit;
    }
    return pred;
  }

  function clsScore(y, prob) { return { acc: accuracy(y, prob), auc: auc(y, prob) }; }

  function clsAnalysis(data, opts) {
    const part = partition(data.y.length, opts.seed, opts.share);
    const splits = foldSplits(part.train, opts.K);
    const yTr = pick(data.y, part.train), yHo = pick(data.y, part.hold);
    const models = clsModelDefs(opts).map(def => {
      const pred = clsFit(def, data, part.train);
      const pTr = pred(part.train), pHo = pred(part.hold);
      const fs = splits.map(s => clsScore(pick(data.y, s.test), clsFit(def, data, s.fit)(s.test)));
      const m = { id: def.id, label: def.label, short: def.short, def: def, pred: pred, probTrain: pTr, probHold: pHo,
        ins: clsScore(yTr, pTr), hold: clsScore(yHo, pHo),
        cv: { acc: mean(fs.map(s => s.acc)), auc: mean(fs.map(s => s.auc)) }, foldScores: fs };
      m.params = def.kind === 'tree' ? 'depth = ' + def.depth + ' (' + treeLeaves(pred.tree) + ' leaves)' : (data.X[0].length + 1);
      if (def.kind === 'lpm') {
        const count = p => ({ below: p.filter(v => v < 0).length, above: p.filter(v => v > 1).length, n: p.length });
        m.outside = { train: count(pTr), hold: count(pHo) };
      }
      return m;
    });
    let best = 0;
    for (let i = 1; i < models.length; i++) if (models[i].cv.acc > models[best].cv.acc + 1e-12) best = i;
    return { part: part, splits: splits, folds: foldIds(part.train.length, opts.K), models: models, best: best, yTrain: yTr, yHold: yHo, opts: opts };
  }

  // Ridge or lasso on the LPM, logit or probit: scores and coefficients along
  // a lambda grid. "Error" for tuning is the misclassification rate, 1 - accuracy.
  function clsPenaltyPath(data, res, def, penalty) {
    const part = res.part, yTr = res.yTrain, yHo = res.yHold;
    const Z = standardize(pick(data.X, part.train), colStats(pick(data.X, part.train))), yb = mean(yTr);
    let lamMax = 0;
    for (let j = 0; j < Z[0].length; j++) {
      let s = 0; for (let i = 0; i < Z.length; i++) s += Z[i][j] * (yTr[i] - yb);
      lamMax = Math.max(lamMax, Math.abs(s / Z.length) * (def.kind === 'lpm' ? 2 : 1));
    }
    const grid = penalty === 'ridge' ? lambdaGrid(1e-4, 10) : lambdaGrid(1e-4 * lamMax, lamMax);
    const out = { penalty: penalty, grid: grid, ins: [], cv: [], hold: [], insAuc: [], cvAuc: [], holdAuc: [], coefs: [], b0: [] };
    grid.forEach(lam => {
      const pr = clsFit(def, data, part.train, penalty, lam);
      const a = clsScore(yTr, pr(part.train)), h = clsScore(yHo, pr(part.hold));
      const fs = res.splits.map(s => clsScore(pick(data.y, s.test), clsFit(def, data, s.fit, penalty, lam)(s.test)));
      out.ins.push(1 - a.acc); out.hold.push(1 - h.acc); out.cv.push(1 - mean(fs.map(s => s.acc)));
      out.insAuc.push(a.auc); out.holdAuc.push(h.auc); out.cvAuc.push(mean(fs.map(s => s.auc)));
      out.coefs.push(pr.fit.beta); out.b0.push(pr.fit.b0);
    });
    out.best = argminLast(out.cv);
    return out;
  }

  function clsTreePath(data, res) {
    const part = res.part;
    const out = { grid: DEPTH_GRID, ins: [], cv: [], hold: [], holdAuc: [], cvAuc: [], insAuc: [] };
    DEPTH_GRID.forEach(dp => {
      const def = { kind: 'tree', depth: dp }, pr = clsFit(def, data, part.train);
      const a = clsScore(res.yTrain, pr(part.train)), h = clsScore(res.yHold, pr(part.hold));
      const fs = res.splits.map(s => clsScore(pick(data.y, s.test), clsFit(def, data, s.fit)(s.test)));
      out.ins.push(1 - a.acc); out.hold.push(1 - h.acc); out.cv.push(1 - mean(fs.map(s => s.acc)));
      out.insAuc.push(a.auc); out.holdAuc.push(h.auc); out.cvAuc.push(mean(fs.map(s => s.auc)));
    });
    out.best = argminLast(out.cv);
    return out;
  }

  function clsTuning(data, res) {
    const t = {};
    ['lpm', 'logit', 'probit'].forEach((id, i) => {
      const def = res.models[i].def;
      t[id] = { ridge: clsPenaltyPath(data, res, def, 'ridge'), lasso: clsPenaltyPath(data, res, def, 'lasso') };
    });
    t.tree = clsTreePath(data, res);
    t.summary = ['lpm', 'logit', 'probit'].map((id, i) => {
      const m = res.models[i], p = t[id];
      return { model: m.label, what: 'Ridge and lasso penalty λ', labels: ['ridge', 'lasso'],
        tuned: [p.ridge.grid[p.ridge.best], p.lasso.grid[p.lasso.best]],
        accBefore: [m.hold.acc, m.hold.acc], aucBefore: [m.hold.auc, m.hold.auc],
        accAfter: [1 - p.ridge.hold[p.ridge.best], 1 - p.lasso.hold[p.lasso.best]],
        aucAfter: [p.ridge.holdAuc[p.ridge.best], p.lasso.holdAuc[p.lasso.best]] };
    });
    const m4 = res.models[3], tp = t.tree;
    t.summary.push({ model: m4.label, what: 'Tree depth', tuned: [String(DEPTH_GRID[tp.best])],
      accBefore: [m4.hold.acc], aucBefore: [m4.hold.auc],
      accAfter: [1 - tp.hold[tp.best]], aucAfter: [tp.holdAuc[tp.best]] });
    return t;
  }

  return {
    rng, partition, foldIds, mean, sd, quantile, quantileSorted, corr, solve, colStats, standardize,
    polyFeatures, splineFeatures, fitLinear, predictLinear, lassoQuadratic, fitGLM, predictGLM,
    pnorm, dnorm, logistic, fitKNN, knnNeighbors, knnPredictFrom, fitTree, predictTree, treeLeaves,
    rmse, confusion, accuracy, auc, roc, pick, lambdaGrid, argminLast, foldSplits,
    KNN_GRID, DEPTH_GRID, KNOT_GRID, MIN_LEAF,
    regModelDefs, regFit, regAnalysis, regPenaltyPath, regTuning,
    clsModelDefs, clsFit, clsAnalysis, clsPenaltyPath, clsTreePath, clsTuning
  };
})();
if (typeof module !== 'undefined') module.exports = Core;
