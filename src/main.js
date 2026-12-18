/* main.js: starts the page and writes the closing recommendations. */
const Main = (function () {
  'use strict';
  const $ = UI.$;
  let logged = false;
  function closing() {
    const rr = Reg.res, rt = Reg.tune, cr = Cls.res, ct = Cls.tune;
    if (!rr || !rt) { $('cl-reg').innerHTML = '<span class="busy">Computing…</span>'; }
    else {
      const R = Reg.ranking(); let b = 0;
      R.cvAfter.forEach((v, i) => { if (v < R.cvAfter[b]) b = i; });
      const m = rr.models, poly = m[rr.bestDeg - 1];
      $('cl-reg').innerHTML = '<b>Home prices.</b> Use the <b>' + R.names[b] + '</b> model. After tuning it has the lowest cross-validated RMSE of the four finalists (' + UI.f1(R.cvAfter[b]) + ' thousand dollars), and its holdout RMSE, the estimate of expected out-of-sample error, is <b>' + UI.f1(R.afterVals[b]) + '</b> thousand dollars. ' +
        'Floor area alone leaves a typical miss of about ' + UI.f1(poly.hold) + ' thousand dollars on the holdout rows however the curve is bent (degree ' + rr.bestDeg + ' was optimal, and the spline scored ' + UI.f1(m[4].hold) + '). Adding lot size, year built, and borough moves it to ' + UI.f1(m[5].hold) + ' for the linear model and ' + UI.f1(m[6].hold) + ' for k-nearest neighbors at k = 10. ' +
        'More flexibility lowered expected in-sample error every time; it lowered expected out-of-sample error only when it brought in new information.';
    }
    if (!cr || !ct) { $('cl-cls').innerHTML = '<span class="busy">Computing…</span>'; }
    else {
      const R = Cls.ranking(); let b = 0;
      R.cvAfter.forEach((v, i) => { if (v > R.cvAfter[b]) b = i; });
      const m = cr.models, base = 1 - Core.mean(cr.yHold);
      $('cl-cls').innerHTML = '<b>Loan defaults.</b> Use <b>' + m[b].label.replace(/^M\d: /, 'the ').toLowerCase() + '</b>. After tuning it has the highest cross-validated accuracy (' + R.cvAfter[b].toFixed(4) + '); on the holdout partition its accuracy is <b>' + R.afterVals[b].toFixed(4) + '</b> and its AUC is <b>' + R.aucAfter[b].toFixed(4) + '</b>, against ' + base.toFixed(4) + ' for always predicting "paid in full". ' +
        'The linear probability model, logit, and probit share one signal and land close together (holdout accuracy ' + m[0].hold.acc.toFixed(4) + ', ' + m[1].hold.acc.toFixed(4) + ', and ' + m[2].hold.acc.toFixed(4) + '), so the choice of S-curve matters little here. ' +
        'One caution travels with any of these models: nearly all of their power comes from the loan term, and Part 5 explains why part of that relationship may reflect the outcome. A lender should confirm how term is recorded before relying on these accuracy figures.';
    }
    if (rr && rt && cr && ct && !logged) {
      logged = true;
      console.log('Embedded data: regression ' + DATA.reg.sale_price.length + ' rows x ' + Object.keys(DATA.reg).length + ' columns; classification ' + DATA.cls.default.length + ' rows x ' + Object.keys(DATA.cls).length + ' columns');
      console.log('Page values at the default settings (compare with the replication scripts):', Setup.collect(rr, rt, cr, ct));
    }
  }
  function start() {
    Charts.installTooltip();
    $('script-r').textContent = $('src-r').textContent.trim();
    $('script-py').textContent = $('src-py').textContent.trim();
    Reg.init(DATA.reg); Cls.init(DATA.cls); UI.wireRestores();
  }
  return { closing, start, values: () => Setup.collect(Reg.res, Reg.tune, Cls.res, Cls.tune) };
})();
document.addEventListener('DOMContentLoaded', Main.start);
