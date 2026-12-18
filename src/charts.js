/* charts.js: small SVG chart helpers. No libraries. */
const Charts = (function () {
  'use strict';
  const COLORS = {
    train: '#257de0', hold: '#ec4647', cv: '#6a4ce2',
    series: ['#f47230', '#00b894', '#6a4ce2', '#008a17', '#ee7fac'],
    class0: '#00b894', class1: '#f47230',
    ink: '#191919', muted: '#666666', grid: '#e6e6e6', axis: '#9a9a9a'
  };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

  // "Nice" tick values covering [lo, hi].
  function ticks(lo, hi, count) {
    if (!(hi > lo)) return [lo];
    const raw = (hi - lo) / (count || 6), mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag, step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return out;
  }
  function fmt(v) {
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (a >= 10000) return Math.round(v).toLocaleString('en-US');
    if (a >= 100) return String(Math.round(v));
    if (a >= 1) return String(+v.toFixed(2));
    if (a >= 0.001) return String(+v.toPrecision(3));
    return v.toExponential(1);
  }

  /* A plotting frame: axes, grid, and methods that add marks.
     o = { w, h, x:[lo,hi], y:[lo,hi], xlab, ylab, xticks, yticks, xfmt, yfmt, square } */
  function frame(o) {
    const W = o.w || 640, H = o.h || 360;
    const m = { l: 62, r: 16, t: 12, b: 46 };
    const x0 = o.x[0], x1 = o.x[1], y0 = o.y[0], y1 = o.y[1];
    const sx = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r);
    const sy = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    const parts = [], xf = o.xfmt || fmt, yf = o.yfmt || fmt;
    const xt = o.xticks || ticks(x0, x1, 7).map(v => ({ v: v, label: xf(v) }));
    const yt = o.yticks || ticks(y0, y1, 6).map(v => ({ v: v, label: yf(v) }));
    yt.forEach(t => {
      parts.push('<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + sy(t.v) + '" y2="' + sy(t.v) + '" stroke="' + COLORS.grid + '"/>');
      parts.push('<text x="' + (m.l - 8) + '" y="' + (sy(t.v) + 4) + '" text-anchor="end" class="tick">' + esc(t.label) + '</text>');
    });
    xt.forEach(t => {
      if (o.xgrid) parts.push('<line y1="' + m.t + '" y2="' + (H - m.b) + '" x1="' + sx(t.v) + '" x2="' + sx(t.v) + '" stroke="' + COLORS.grid + '"/>');
      parts.push('<text x="' + sx(t.v) + '" y="' + (H - m.b + 17) + '" text-anchor="middle" class="tick">' + esc(t.label) + '</text>');
    });
    parts.push('<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '" stroke="' + COLORS.axis + '"/>');
    if (o.xlab) parts.push('<text x="' + (m.l + (W - m.l - m.r) / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="axlab">' + esc(o.xlab) + '</text>');
    if (o.ylab) parts.push('<text transform="translate(14,' + (m.t + (H - m.t - m.b) / 2) + ') rotate(-90)" text-anchor="middle" class="axlab">' + esc(o.ylab) + '</text>');
    const clipId = 'c' + Math.random().toString(36).slice(2);
    const marks = [];
    const tipAttr = t => (t == null ? '' : ' data-tip="' + esc(t) + '"');
    const f = {
      sx: sx, sy: sy, m: m, W: W, H: H,
      add: s => { marks.push(s); return f; },
      points: function (xs, ys, p) {
        p = p || {}; const r = p.r || 3.2, col = p.color || COLORS.train, op = p.opacity == null ? 0.55 : p.opacity;
        for (let i = 0; i < xs.length; i++) {
          const cx = sx(xs[i]), cy = sy(ys[i]), c = typeof col === 'function' ? col(i) : col, tp = p.tip ? tipAttr(p.tip(i)) : '';
          const paint = p.hollow && p.hollow(i) ? 'fill="#fff" fill-opacity="0.01" stroke="' + c + '" stroke-opacity="' + Math.min(1, op + 0.25) + '" stroke-width="1.2"' : 'fill="' + c + '" fill-opacity="' + op + '"';
          if (p.shape === 'triangle') {
            const a = r * 1.35;
            marks.push('<path d="M' + cx.toFixed(1) + ' ' + (cy - a).toFixed(1) + 'L' + (cx + a).toFixed(1) + ' ' + (cy + a * 0.8).toFixed(1) + 'L' + (cx - a).toFixed(1) + ' ' + (cy + a * 0.8).toFixed(1) + 'Z" ' + paint + tp + '/>');
          } else if (p.hollow) {
            marks.push('<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r + '" ' + paint + tp + '/>');
          } else if (p.shape === 'ring') {
            marks.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#fff" stroke="' + c + '" stroke-width="2.5"' + tp + '/>');
          } else {
            marks.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + c + '" fill-opacity="' + op + '"' + tp + '/>');
          }
        }
        return f;
      },
      line: function (xs, ys, p) {
        p = p || {}; let d = '';
        for (let i = 0; i < xs.length; i++) d += (i ? 'L' : 'M') + sx(xs[i]).toFixed(1) + ' ' + sy(ys[i]).toFixed(1);
        marks.push('<path d="' + d + '" fill="none" stroke="' + (p.color || COLORS.ink) + '" stroke-width="' + (p.width || 2) + '"' +
          (p.dash ? ' stroke-dasharray="' + p.dash + '"' : '') + ' stroke-linejoin="round"/>');
        return f;
      },
      vline: function (x, p) {
        p = p || {};
        marks.push('<line x1="' + sx(x) + '" x2="' + sx(x) + '" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="' + (p.color || COLORS.ink) + '" stroke-width="' + (p.width || 1.5) + '"' + (p.dash ? ' stroke-dasharray="' + p.dash + '"' : '') + '/>');
        if (p.label) marks.push('<text x="' + (sx(x) + (p.left ? -5 : 5)) + '" y="' + (m.t + 11 + (p.row || 0) * 13) + '" text-anchor="' + (p.left ? 'end' : 'start') + '" class="note">' + esc(p.label) + '</text>');
        return f;
      },
      hline: function (y, p) {
        p = p || {};
        marks.push('<line y1="' + sy(y) + '" y2="' + sy(y) + '" x1="' + m.l + '" x2="' + (W - m.r) + '" stroke="' + (p.color || COLORS.ink) + '" stroke-width="1.5"' + (p.dash ? ' stroke-dasharray="' + p.dash + '"' : '') + '/>');
        if (p.label) marks.push('<text x="' + (W - m.r - 4) + '" y="' + (sy(y) - 5) + '" text-anchor="end" class="note">' + esc(p.label) + '</text>');
        return f;
      },
      rect: function (xa, xb, ya, yb, p) {
        p = p || {};
        const X = Math.min(sx(xa), sx(xb)), Y = Math.min(sy(ya), sy(yb)), w = Math.abs(sx(xb) - sx(xa)), h = Math.abs(sy(yb) - sy(ya));
        marks.push('<rect x="' + X.toFixed(1) + '" y="' + Y.toFixed(1) + '" width="' + Math.max(w - (p.gap || 0), 0.5).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (p.fill || COLORS.train) + '" fill-opacity="' + (p.opacity == null ? 1 : p.opacity) + '"' + (p.stroke ? ' stroke="' + p.stroke + '"' : '') + tipAttr(p.tip) + '/>');
        return f;
      },
      text: function (x, y, s, p) {
        p = p || {};
        marks.push('<text x="' + (sx(x) + (p.dx || 0)) + '" y="' + (sy(y) + (p.dy || 0)) + '" text-anchor="' + (p.anchor || 'start') + '" class="' + (p.cls || 'note') + '">' + esc(s) + '</text>');
        return f;
      },
      svg: function () {
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || o.ylab || 'chart') + '">' +
          '<defs><clipPath id="' + clipId + '"><rect x="' + m.l + '" y="' + m.t + '" width="' + (W - m.l - m.r) + '" height="' + (H - m.t - m.b) + '"/></clipPath></defs>' +
          parts.join('') + '<g clip-path="url(#' + clipId + ')">' + marks.join('') + '</g></svg>';
      },
      render: function (el, legendItems) { el.innerHTML = legend(legendItems) + f.svg(); return f; }
    };
    return f;
  }

  // Legend items: { label, color, shape: 'dot' | 'triangle' | 'line' | 'dash' | 'box' | 'ring' }
  function legend(items) {
    if (!items || !items.length) return '';
    return '<div class="legend">' + items.map(it => {
      let sw;
      if (it.shape === 'triangle') sw = '<svg width="14" height="12"><path d="M7 1L13 11L1 11Z" fill="' + it.color + '"/></svg>';
      else if (it.shape === 'line') sw = '<svg width="20" height="10"><line x1="0" x2="20" y1="5" y2="5" stroke="' + it.color + '" stroke-width="2.5"/></svg>';
      else if (it.shape === 'dash') sw = '<svg width="20" height="10"><line x1="0" x2="20" y1="5" y2="5" stroke="' + it.color + '" stroke-width="2" stroke-dasharray="4 3"/></svg>';
      else if (it.shape === 'box') sw = '<svg width="12" height="12"><rect width="12" height="12" rx="2" fill="' + it.color + '"' + (it.opacity ? ' fill-opacity="' + it.opacity + '"' : '') + '/></svg>';
      else if (it.shape === 'ring') sw = '<svg width="12" height="12"><circle cx="6" cy="6" r="4" fill="#fff" stroke="' + it.color + '" stroke-width="2.5"/></svg>';
      else sw = '<svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="' + it.color + '"/></svg>';
      return '<span class="legend-item">' + sw + esc(it.label) + '</span>';
    }).join('') + '</div>';
  }

  // Histogram bin counts on [lo, hi] with `bins` equal-width bins.
  function binCounts(v, lo, hi, bins) {
    const c = new Array(bins).fill(0), w = (hi - lo) / bins;
    v.forEach(x => { let b = Math.floor((x - lo) / w); if (b >= bins) b = bins - 1; if (b < 0) b = 0; c[b]++; });
    return c;
  }

  // Grouped vertical bars. groups: [{ label, values: [..] }], series: [{ label, color }]
  function groupedBars(el, groups, series, o) {
    o = o || {};
    let hi = 0, lo = Infinity;
    groups.forEach(g => g.values.forEach(v => { if (v > hi) hi = v; if (v < lo) lo = v; }));
    // Value labels are written vertically above each bar, so leave headroom.
    const base = o.base != null ? o.base : 0, top = hi * (o.labels ? 1.3 : 1.08), yf = o.yfmt || fmt;
    const f = frame({ w: o.w || 640, h: o.h || 320, x: [0, groups.length], y: [base, top], ylab: o.ylab,
      xticks: groups.map((g, i) => ({ v: i + 0.5, label: g.label })),
      yticks: ticks(base, hi * 1.04, 6).map(v => ({ v: v, label: yf(v) })) });
    const bw = 0.72 / series.length;
    groups.forEach((g, i) => g.values.forEach((v, j) => {
      const xa = i + 0.14 + j * bw;
      f.rect(xa, xa + bw, base, v, { fill: series[j].color, gap: 2, tip: g.label + ', ' + series[j].label + ': ' + (o.tipfmt || fmt)(v) });
      if (o.labels) {
        const tx = f.sx(xa + bw / 2) + 2, ty = f.sy(v) - 5;
        f.add('<text transform="translate(' + tx.toFixed(1) + ',' + ty.toFixed(1) + ') rotate(-90)" class="barlab">' + esc((o.tipfmt || fmt)(v)) + '</text>');
      }
    }));
    f.render(el, series.map(s => ({ label: s.label, color: s.color, shape: 'box' })));
  }

  // One level curve of a quadratic bowl: (b - c)' A (b - c) = level, A 2x2
  // symmetric positive definite. Returns SVG path data in frame coordinates.
  function ellipsePath(f, cx, cy, A, level) {
    const a = A[0][0], b = A[0][1], d = A[1][1];
    const tr = a + d, det = a * d - b * b, disc = Math.sqrt(Math.max(tr * tr / 4 - det, 0));
    const l1 = tr / 2 + disc, l2 = tr / 2 - disc;
    let v1 = Math.abs(b) > 1e-14 ? [l1 - d, b] : (a >= d ? [1, 0] : [0, 1]);
    const nrm = Math.hypot(v1[0], v1[1]); v1 = [v1[0] / nrm, v1[1] / nrm];
    const v2 = [-v1[1], v1[0]], r1 = Math.sqrt(level / l1), r2 = Math.sqrt(level / l2);
    let path = '';
    for (let k = 0; k <= 72; k++) {
      const t = k / 72 * 2 * Math.PI, u = r1 * Math.cos(t), w = r2 * Math.sin(t);
      path += (k ? 'L' : 'M') + f.sx(cx + u * v1[0] + w * v2[0]).toFixed(1) + ' ' + f.sy(cy + u * v1[1] + w * v2[1]).toFixed(1);
    }
    return path + 'Z';
  }

  // Marching squares: line segments where a grid of values crosses `level`.
  // vals[iy][ix] sits at (xs[ix], ys[iy]). Returns SVG path data.
  function contourPath(f, xs, ys, vals, level) {
    let d = '';
    const lerp = (a, b, va, vb) => a + (level - va) / (vb - va) * (b - a);
    for (let iy = 0; iy < ys.length - 1; iy++) for (let ix = 0; ix < xs.length - 1; ix++) {
      const v00 = vals[iy][ix], v10 = vals[iy][ix + 1], v01 = vals[iy + 1][ix], v11 = vals[iy + 1][ix + 1], pts = [];
      if ((v00 >= level) !== (v10 >= level)) pts.push([lerp(xs[ix], xs[ix + 1], v00, v10), ys[iy]]);
      if ((v10 >= level) !== (v11 >= level)) pts.push([xs[ix + 1], lerp(ys[iy], ys[iy + 1], v10, v11)]);
      if ((v01 >= level) !== (v11 >= level)) pts.push([lerp(xs[ix], xs[ix + 1], v01, v11), ys[iy + 1]]);
      if ((v00 >= level) !== (v01 >= level)) pts.push([xs[ix], lerp(ys[iy], ys[iy + 1], v00, v01)]);
      for (let k = 0; k + 1 < pts.length; k += 2) {
        d += 'M' + f.sx(pts[k][0]).toFixed(1) + ' ' + f.sy(pts[k][1]).toFixed(1) + 'L' + f.sx(pts[k + 1][0]).toFixed(1) + ' ' + f.sy(pts[k + 1][1]).toFixed(1);
      }
    }
    return d;
  }

  // Blue-white-red color for a correlation in [-1, 1].
  function divergingColor(r) {
    const t = Math.max(-1, Math.min(1, r)), to = t < 0 ? [37, 125, 224] : [236, 70, 71], k = Math.abs(t);
    const c = to.map(v => Math.round(245 + (v - 245) * k));
    return 'rgb(' + c.join(',') + ')';
  }

  /* One shared tooltip for every chart: any element with a data-tip attribute. */
  function installTooltip() {
    const tip = document.createElement('div');
    tip.className = 'tooltip'; tip.hidden = true; document.body.appendChild(tip);
    document.addEventListener('mousemove', e => {
      const t = e.target.closest ? e.target.closest('[data-tip]') : null;
      if (!t) { tip.hidden = true; return; }
      tip.textContent = t.getAttribute('data-tip'); tip.hidden = false;
      const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
      tip.style.left = x + 'px'; tip.style.top = (e.clientY + 14) + 'px';
    });
  }

  return { COLORS, esc, ticks, fmt, frame, legend, binCounts, groupedBars, ellipsePath, contourPath, divergingColor, installTooltip };
})();
