/* ui.js: small helpers shared by the panels. */
const UI = (function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
  const f1 = v => v.toFixed(1), f3 = v => v.toFixed(3), f4 = v => v.toFixed(4);
  const pct = v => (100 * v).toFixed(1) + '%';
  const int = v => Math.round(v).toLocaleString('en-US');
  const lam = v => (v === 0 ? '0' : (v >= 100 ? v.toFixed(0) : v.toPrecision(3)));
  const sig = v => { const a = Math.abs(v); return a === 0 ? '0' : a >= 1000 ? int(v) : a >= 100 ? v.toFixed(1) : a >= 1 ? v.toFixed(3) : v.toPrecision(3); };

  // Build an HTML table. head: [text | {t, num}], rows: [[cell | {t, num, cls}], ...]
  function table(head, rows, rowClass, cls) {
    const cell = (c, tag) => {
      const o = (c !== null && typeof c === 'object') ? c : { t: c };
      return '<' + tag + (o.num ? ' class="num' + (o.cls ? ' ' + o.cls : '') + '"' : (o.cls ? ' class="' + o.cls + '"' : '')) +
        (o.span ? ' rowspan="' + o.span + '"' : '') + (o.style ? ' style="' + o.style + '"' : '') + '>' + o.t + '</' + tag + '>';
    };
    return '<table' + (cls ? ' class="' + cls + '"' : '') + '><thead><tr>' + head.map(h => cell(h, 'th')).join('') + '</tr></thead><tbody>' +
      rows.map((r, i) => '<tr' + (rowClass && rowClass(i) ? ' class="' + rowClass(i) + '"' : '') + '>' + r.map(c => cell(c, 'td')).join('') + '</tr>').join('') + '</tbody></table>';
  }
  function stats(items) { // [{ label, value }]
    return '<div class="stat-row">' + items.map(s => '<div class="stat"><b>' + s.value + '</b><span>' + s.label + '</span></div>').join('') + '</div>';
  }
  function options(sel, list, value) { // list: [{ v, t }]
    sel.innerHTML = list.map(o => '<option value="' + o.v + '">' + o.t + '</option>').join('');
    if (value != null) sel.value = value;
  }
  // The colored strip showing which fold each training row is in.
  const FOLD_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647', '#84b9f3', '#666666'];
  function foldStrip(el, folds, K) {
    const step = Math.max(1, Math.floor(folds.length / 700)); let h = '';
    for (let i = 0; i < folds.length; i += step) h += '<i style="background:' + FOLD_COLORS[folds[i] % FOLD_COLORS.length] + '"></i>';
    const counts = new Array(K).fill(0); folds.forEach(f => counts[f]++);
    el.innerHTML = '<div class="strip" role="img" aria-label="Fold assignment of the training rows">' + h + '</div>' +
      '<p class="caption">' + K + ' folds of ' + Math.min.apply(null, counts) + ' to ' + Math.max.apply(null, counts) + ' rows each' + (K > FOLD_COLORS.length ? '; colors repeat after ' + FOLD_COLORS.length + ' folds' : '') + '.</p>';
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  // Summary statistics of a numeric list.
  function describe(v) {
    const s = v.slice().sort((a, b) => a - b);
    return { mean: Core.mean(v), median: Core.quantileSorted(s, 0.5), sd: Core.sd(v), min: s[0], max: s[s.length - 1] };
  }
  const restores = {};
  function onRestore(name, fn) { restores[name] = fn; }
  function wireRestores() {
    document.querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => restores[b.dataset.restore]()));
  }
  function newSeed() { return 1 + Math.floor(Math.random() * 99999); }
  return { $, on, f1, f3, f4, pct, int, lam, sig, table, stats, options, foldStrip, download, describe, onRestore, wireRestores, newSeed };
})();
