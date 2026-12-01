// Hand-built SVG charts: no library, so every chart can be read by keyboard,
// has a table alternative and follows the same look.
import { esc, fyOf, pOf, fyLabel, periodShort, periodLong } from './data.js';

const NS = 'http://www.w3.org/2000/svg';
const tip = () => document.getElementById('tip');
const announcer = () => document.getElementById('announce');

export function showTip(html, x, y) {
  const t = tip();
  t.innerHTML = html;
  t.classList.add('on');
  const w = t.offsetWidth, h = t.offsetHeight;
  let left = x + 14, top = y + 14;
  if (left + w > window.innerWidth - 8) left = x - w - 14;
  if (left < 8) left = 8;
  if (top + h > window.innerHeight - 8) top = y - h - 14;
  t.style.left = `${left}px`;
  t.style.top = `${Math.max(8, top)}px`;
}
export function hideTip() { tip().classList.remove('on'); }
export function announce(text) { announcer().textContent = text; }

function el(name, attrs = {}, parent) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

export function niceTicks(lo, hi, count = 5) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const span = hi - lo;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}

function widthOf(container) {
  return Math.max(280, Math.floor(container.clientWidth || container.getBoundingClientRect().width || 600));
}

function xLabel(x, type) {
  if (type === 'period') return periodShort(x);
  if (type === 'p13') return `Period ${x}`;
  if (type === 'year') return fyLabel(x);
  return String(x);
}
function xLabelLong(x, type) {
  return type === 'period' ? periodLong(x) : xLabel(x, type);
}

function swatch(color, dash) {
  return `<span class="sw" style="background:${color}${dash ? ';opacity:.6' : ''}"></span>`;
}

// ------------------------------------------------------------ line chart
// opts: series [{name, color, points:[{x,y}], width, muted, dash}], xType, yFormat,
// zero (bool), yMin, yMax, height, annotations [{x, label}], endLabels (bool)
export function lineChart(container, opts) {
  const draw = () => {
    container.innerHTML = '';
    const W = widthOf(container);
    const narrow = W < 520;
    const H = opts.height || (narrow ? 220 : 260);
    const series = opts.series.filter((s) => s.points.some((p) => p.y != null));
    if (!series.length) { container.innerHTML = '<p class="empty">No figures for this selection.</p>'; return; }
    const endLabels = opts.endLabels !== false && series.length <= 4 && !narrow;
    const labelChars = Math.max(0, ...series.filter((s) => !s.noLabel).map((s) => Math.min(22, s.name.length) + 7));
    const M = { t: 12, r: endLabels ? Math.min(180, labelChars * 6.4 + 12) : 12, b: 26, l: 46 };
    const xs = series.flatMap((s) => s.points.map((p) => p.x));
    let x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (opts.xMin != null) x0 = opts.xMin;
    if (opts.xMax != null) x1 = opts.xMax;
    if (x0 === x1) x1 = x0 + 1;
    const ys = series.flatMap((s) => s.points.map((p) => p.y)).filter((v) => v != null);
    let y0 = opts.yMin ?? Math.min(...ys), y1 = opts.yMax ?? Math.max(...ys);
    if (opts.zero) y0 = Math.min(0, y0);
    const pad = (y1 - y0) * 0.06 || 1;
    if (opts.yMin == null && !opts.zero) y0 -= pad;
    if (opts.yMax == null) y1 += pad;
    const ticks = niceTicks(y0, y1, narrow ? 4 : 5).filter((t) => t >= y0 - 1e-9 && t <= y1 + 1e-9);
    if (opts.yMax == null && ticks.length) y1 = Math.max(y1, ticks[ticks.length - 1]);
    const fy = opts.yFormat || ((v) => v);
    const X = (x) => M.l + ((x - x0) / (x1 - x0)) * (W - M.l - M.r);
    const Y = (y) => M.t + (1 - (y - y0) / (y1 - y0)) * (H - M.t - M.b);

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': opts.label || 'Line chart. Use the left and right arrow keys to read values.' });
    // grid + y ticks
    for (const t of ticks) {
      el('line', { class: 'gridline', x1: M.l, x2: W - M.r, y1: Y(t), y2: Y(t) }, svg);
      el('text', { class: 'tick', x: M.l - 6, y: Y(t) + 4, 'text-anchor': 'end' }, svg).textContent = fy(t, true);
    }
    el('line', { class: 'baseline', x1: M.l, x2: W - M.r, y1: H - M.b, y2: H - M.b }, svg);
    // x ticks
    const xt = [];
    if (opts.xType === 'period') {
      const yrs = [];
      for (let i = Math.ceil(x0 / 13) * 13; i <= x1; i += 13) yrs.push(i);
      const every = Math.max(1, Math.ceil(yrs.length / Math.max(2, Math.floor((W - M.l - M.r) / 64))));
      yrs.forEach((i, k) => { if (k % every === 0) xt.push([i, fyLabel(fyOf(i))]); });
      if (!xt.length) xt.push([x0, periodShort(x0)], [x1, periodShort(x1)]);
    } else if (opts.xTicks) {
      for (const x of opts.xTicks) xt.push([x, opts.xTickLabel ? opts.xTickLabel(x) : String(x)]);
    } else {
      const n = x1 - x0;
      const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - M.l - M.r) / (opts.xType === 'year' ? 64 : 40)))));
      for (let x = x0; x <= x1; x += every) xt.push([x, opts.xType === 'p13' ? `P${x}` : xLabel(x, opts.xType)]);
    }
    for (const [x, lab] of xt) {
      el('line', { class: 'baseline', x1: X(x), x2: X(x), y1: H - M.b, y2: H - M.b + 4 }, svg);
      el('text', { class: 'tick', x: X(x), y: H - M.b + 16, 'text-anchor': 'middle' }, svg).textContent = lab;
    }
    // annotations
    for (const a of opts.annotations || []) {
      if (a.x < x0 || a.x > x1) continue;
      el('line', { class: 'annot-line', x1: X(a.x), x2: X(a.x), y1: M.t, y2: H - M.b }, svg);
      el('text', { class: 'annot', x: X(a.x) + 4, y: M.t + 10 }, svg).textContent = a.label;
    }
    // lines (muted first so highlighted sit on top)
    const ordered = [...series].sort((a, b) => (b.muted ? 1 : 0) - (a.muted ? 1 : 0));
    for (const s of ordered) {
      let d = '';
      let pen = false;
      for (const p of s.points) {
        if (p.y == null || p.x < x0 || p.x > x1) { pen = false; continue; }
        d += `${pen ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`;
        pen = true;
      }
      el('path', {
        d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        'stroke-dasharray': s.dash ? '5 4' : null, opacity: s.muted ? 0.75 : 1,
      }, svg);
      // a lone point would be invisible as a path
      const valid = s.points.filter((p) => p.y != null);
      if (valid.length === 1) el('circle', { cx: X(valid[0].x), cy: Y(valid[0].y), r: 4, fill: s.color }, svg);
    }
    // end labels with simple collision avoidance
    if (endLabels) {
      const labs = series.filter((s) => !s.noLabel).map((s) => {
        const last = [...s.points].reverse().find((p) => p.y != null && p.x <= x1);
        return last ? { s, y: Y(last.y), x: X(last.x), v: last.y } : null;
      }).filter(Boolean).sort((a, b) => a.y - b.y);
      for (let k = 1; k < labs.length; k++) if (labs[k].y - labs[k - 1].y < 14) labs[k].y = labs[k - 1].y + 14;
      for (const l of labs) {
        el('text', { class: `dlabel${l.s.muted ? ' soft' : ''}`, x: W - M.r + 8, y: l.y + 4 }, svg).textContent =
          `${truncate(l.s.name, 22)} ${fy(l.v)}`;
      }
    }
    // hover layer
    const allX = [...new Set(series.flatMap((s) => s.points.filter((p) => p.y != null).map((p) => p.x)))].sort((a, b) => a - b);
    const cross = el('line', { class: 'crosshair', y1: M.t, y2: H - M.b, visibility: 'hidden' }, svg);
    const dots = series.map((s) => el('circle', { r: 4.5, fill: s.color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' }, svg));
    const hit = el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'transparent' }, svg);
    let cur = null;
    const show = (x, cx, cy) => {
      cur = x;
      cross.setAttribute('x1', X(x)); cross.setAttribute('x2', X(x)); cross.setAttribute('visibility', 'visible');
      const rows = [];
      series.forEach((s, k) => {
        const p = s.points.find((q) => q.x === x);
        if (p && p.y != null) {
          dots[k].setAttribute('cx', X(x)); dots[k].setAttribute('cy', Y(p.y)); dots[k].setAttribute('visibility', 'visible');
          rows.push([s, p.y]);
        } else dots[k].setAttribute('visibility', 'hidden');
      });
      rows.sort((a, b) => b[1] - a[1]);
      const head = (opts.tipTitle || xLabelLong)(x, opts.xType);
      const html = `<div class="t-head">${esc(head)}</div>` + rows.map(([s, v]) =>
        `<div class="t-row"><span>${swatch(s.color, s.dash)}${esc(s.name)}</span><b>${esc(fy(v))}</b></div>`).join('');
      if (cx != null) showTip(html, cx, cy);
      return `${head}: ` + rows.map(([s, v]) => `${s.name} ${fy(v)}`).join(', ');
    };
    const clear = () => {
      cross.setAttribute('visibility', 'hidden');
      dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
      hideTip();
    };
    const nearest = (px) => {
      const xv = x0 + ((px - M.l) / (W - M.l - M.r)) * (x1 - x0);
      let best = allX[0];
      for (const x of allX) if (Math.abs(x - xv) < Math.abs(best - xv)) best = x;
      return best;
    };
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      show(nearest(px), e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', clear);
    svg.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      let k = cur == null ? allX.length - 1 : allX.indexOf(cur);
      if (e.key === 'ArrowLeft') k = Math.max(0, k - 1);
      if (e.key === 'ArrowRight') k = Math.min(allX.length - 1, k + 1);
      if (e.key === 'Home') k = 0;
      if (e.key === 'End') k = allX.length - 1;
      const r = svg.getBoundingClientRect();
      const text = show(allX[k], r.left + (X(allX[k]) / W) * r.width, r.top + 20);
      announce(text);
    });
    svg.addEventListener('focus', () => { if (allX.length) announce(show(allX[allX.length - 1])); });
    svg.addEventListener('blur', () => { clear(); cur = null; });
    container.appendChild(svg);
  };
  draw();
  observe(container, draw);
}

function truncate(s, n) { return s.length > n ? `${s.slice(0, n - 1)}…` : s; }

// Redraw when the container changes width (debounced).
const observers = new WeakMap();
function observe(container, draw) {
  if (observers.has(container)) observers.get(container).disconnect();
  let last = container.clientWidth;
  let t;
  const ro = new ResizeObserver(() => {
    const w = container.clientWidth;
    if (Math.abs(w - last) < 8) return;
    last = w;
    clearTimeout(t);
    t = setTimeout(draw, 120);
  });
  ro.observe(container);
  observers.set(container, ro);
}

// ------------------------------------------------------------ ranked bars
// rows [{label, value, color, highlight, href, sub}], format, ref {value, label}
export function barChart(container, opts) {
  const draw = () => {
    container.innerHTML = '';
    const rows = opts.rows.filter((r) => r.value != null);
    if (!rows.length) { container.innerHTML = '<p class="empty">No figures for this selection.</p>'; return; }
    const W = widthOf(container);
    const narrow = W < 520;
    const rowH = 26, gap = 2;
    const labelW = Math.min(narrow ? 130 : 240, W * 0.45);
    const M = { t: opts.ref ? 18 : 6, r: 56, b: 6, l: labelW };
    const H = M.t + rows.length * rowH + M.b;
    const vals = rows.map((r) => r.value);
    let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals, opts.ref?.value ?? 0);
    if (opts.max != null) hi = opts.max;
    const X = (v) => M.l + ((v - lo) / (hi - lo || 1)) * (W - M.l - M.r);
    const f = opts.format || ((v) => v);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': opts.label || 'Bar chart' });
    rows.forEach((r, k) => {
      const y = M.t + k * rowH;
      const g = el('g', { class: 'bar-row', tabindex: r.href ? 0 : null, role: r.href ? 'link' : null, 'aria-label': `${r.label}: ${f(r.value)}` }, svg);
      const x0 = X(Math.min(0, r.value)), x1 = X(Math.max(0, r.value));
      el('rect', { x: M.l, y, width: W - M.l, height: rowH, fill: 'transparent' }, g);
      el('rect', { x: x0, y: y + 5, width: Math.max(1, x1 - x0), height: rowH - 10 - gap, rx: 3, fill: r.color || (r.highlight ? 'var(--s2)' : 'var(--s1)') }, g);
      const lab = el('text', { class: r.highlight ? 'dlabel' : 'tick', x: M.l - 8, y: y + rowH / 2 + 4, 'text-anchor': 'end' }, g);
      lab.textContent = truncate(r.label, narrow ? 18 : 40);
      if (r.highlight) lab.setAttribute('style', 'font-size:12px');
      el('text', { class: 'tick', x: x1 + 6, y: y + rowH / 2 + 4 }, g).textContent = f(r.value);
      const move = (e) => showTip(`<div class="t-head">${esc(r.label)}</div><div class="t-row"><span>${esc(opts.valueName || 'Value')}</span><b>${esc(f(r.value))}</b></div>${r.sub ? `<div class="t-row"><span>${esc(r.sub)}</span></div>` : ''}`, e.clientX, e.clientY);
      g.addEventListener('pointermove', move);
      g.addEventListener('pointerleave', hideTip);
      if (r.href) {
        g.style.cursor = 'pointer';
        g.addEventListener('click', () => { location.hash = r.href; });
        g.addEventListener('keydown', (e) => { if (e.key === 'Enter') location.hash = r.href; });
      }
    });
    if (opts.ref && opts.ref.value != null) {
      const x = X(opts.ref.value);
      el('line', { x1: x, x2: x, y1: M.t - 4, y2: H - M.b, stroke: 'var(--bench)', 'stroke-width': 1.5 }, svg);
      el('text', { class: 'annot', x, y: M.t - 7, 'text-anchor': 'middle' }, svg).textContent = `${opts.ref.label} ${f(opts.ref.value)}`;
    }
    container.appendChild(svg);
  };
  draw();
  observe(container, draw);
}

// ------------------------------------------------------------ stacked bars
// xs [period index...], cats [{key, name, color}], value(x, key), mode 'share'|'abs'
export function stackedBars(container, opts) {
  const draw = () => {
    container.innerHTML = '';
    const W = widthOf(container);
    const narrow = W < 520;
    const H = opts.height || (narrow ? 220 : 260);
    const M = { t: 10, r: 10, b: 26, l: 46 };
    const xs = opts.xs;
    const totals = xs.map((x) => opts.cats.reduce((a, c) => a + (opts.value(x, c.key) || 0), 0));
    const share = opts.mode === 'share';
    const yMax = share ? 100 : Math.max(...totals) * 1.05 || 1;
    const ticks = niceTicks(0, yMax, 4).filter((t) => t <= yMax + 1e-9);
    const f = share ? (v) => `${Math.round(v)}%` : (opts.format || ((v) => v));
    const bw = (W - M.l - M.r) / xs.length;
    const X = (k) => M.l + k * bw;
    const Y = (v) => M.t + (1 - v / yMax) * (H - M.t - M.b);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': opts.label || 'Stacked bar chart. Use left and right arrow keys to read values.' });
    for (const t of ticks) {
      el('line', { class: 'gridline', x1: M.l, x2: W - M.r, y1: Y(t), y2: Y(t) }, svg);
      el('text', { class: 'tick', x: M.l - 6, y: Y(t) + 4, 'text-anchor': 'end' }, svg).textContent = f(t, true);
    }
    const g = el('g', {}, svg);
    xs.forEach((x, k) => {
      let acc = 0;
      const tot = totals[k] || 1;
      for (const c of opts.cats) {
        let v = opts.value(x, c.key) || 0;
        if (share) v = (v / tot) * 100;
        if (v <= 0) continue;
        const y1 = Y(acc), y2 = Y(acc + v);
        el('rect', { x: X(k) + 1, y: y2, width: Math.max(1, bw - 2), height: Math.max(0, y1 - y2 - (bw > 6 ? 1 : 0)), fill: c.color }, g);
        acc += v;
      }
    });
    el('line', { class: 'baseline', x1: M.l, x2: W - M.r, y1: H - M.b, y2: H - M.b }, svg);
    // x labels: first period of each year
    const every = Math.max(1, Math.ceil(xs.filter((x) => opts.xType !== 'period' || pOf(x) === 1).length / Math.max(2, Math.floor((W - M.l - M.r) / 64))));
    let n = 0;
    xs.forEach((x, k) => {
      const isTick = opts.xType === 'period' ? pOf(x) === 1 : true;
      if (!isTick) return;
      if (n++ % every) return;
      el('text', { class: 'tick', x: X(k) + bw / 2, y: H - M.b + 16, 'text-anchor': 'middle' }, svg).textContent =
        opts.xType === 'period' ? fyLabel(fyOf(x)) : String(opts.xLabel ? opts.xLabel(x) : x);
    });
    const hl = el('rect', { y: M.t, height: H - M.t - M.b, fill: 'var(--ink)', opacity: 0.06, visibility: 'hidden' }, svg);
    let cur = null;
    const show = (k, cx, cy) => {
      cur = k;
      const x = xs[k];
      hl.setAttribute('x', X(k)); hl.setAttribute('width', bw); hl.setAttribute('visibility', 'visible');
      const tot = totals[k] || 1;
      const rows = [...opts.cats].reverse().map((c) => {
        const v = opts.value(x, c.key) || 0;
        return `<div class="t-row"><span>${swatch(c.color)}${esc(c.name)}</span><b>${esc(share ? `${((v / tot) * 100).toFixed(1)}%` : (opts.format || String)(v))}</b></div>`;
      }).join('');
      const head = opts.xType === 'period' ? periodLong(x) : String(opts.xLabel ? opts.xLabel(x) : x);
      if (cx != null) showTip(`<div class="t-head">${esc(head)}</div>${rows}${opts.totalLabel ? `<div class="t-row"><span>${esc(opts.totalLabel)}</span><b>${esc((opts.format || String)(totals[k]))}</b></div>` : ''}`, cx, cy);
      return `${head}: ` + opts.cats.map((c) => {
        const v = opts.value(x, c.key) || 0;
        return `${c.name} ${share ? `${((v / tot) * 100).toFixed(1)}%` : (opts.format || String)(v)}`;
      }).join(', ');
    };
    const clear = () => { hl.setAttribute('visibility', 'hidden'); hideTip(); };
    const hit = el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'transparent' }, svg);
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const k = Math.min(xs.length - 1, Math.max(0, Math.floor((px - M.l) / bw)));
      show(k, e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', clear);
    svg.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      let k = cur == null ? xs.length - 1 : cur;
      if (e.key === 'ArrowLeft') k = Math.max(0, k - 1);
      if (e.key === 'ArrowRight') k = Math.min(xs.length - 1, k + 1);
      if (e.key === 'Home') k = 0;
      if (e.key === 'End') k = xs.length - 1;
      const r = svg.getBoundingClientRect();
      announce(show(k, r.left + ((X(k) + bw / 2) / W) * r.width, r.top + 20));
    });
    svg.addEventListener('focus', () => announce(show(xs.length - 1)));
    svg.addEventListener('blur', () => { clear(); cur = null; });
    container.appendChild(svg);
  };
  draw();
  observe(container, draw);
}

// ------------------------------------------------------------ sparkline (static)
export function sparkline(values, { w = 180, h = 36, color = 'var(--s1)' } = {}) {
  const v = values.filter((x) => x != null);
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v);
  const X = (k) => 2 + (k / (values.length - 1)) * (w - 6);
  const Y = (y) => 3 + (1 - (y - lo) / (hi - lo || 1)) * (h - 6);
  let d = '', pen = false;
  values.forEach((y, k) => {
    if (y == null) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${X(k).toFixed(1)},${Y(y).toFixed(1)}`;
    pen = true;
  });
  const lk = values.length - 1 - [...values].reverse().findIndex((x) => x != null);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="${X(lk)}" cy="${Y(values[lk])}" r="2.6" fill="${color}"/></svg>`;
}

// ------------------------------------------------------------ dot map
// A zoomable map of stations, drawn from British National Grid positions.
// points [{x (easting), y (northing), v, label, id, r, weight}], color(v), order(a, b),
// onPick(p), tipHtml(p), highlight (Set of ids), view (object kept between redraws),
// fit ('highlight' | 'points' | null): zoom to show those points.
const E0 = 130000, E1 = 660000, N0 = 0, N1 = 980000;
const MAX_ZOOM = 24;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function dotMap(container, opts) {
  const view = opts.view || {};
  let W, H, base, svg, g, labelsG, ring, nodes, hl;

  const X = (e) => (e - E0) * (W / (E1 - E0));
  const Y = (n) => (N1 - n) * (W / (E1 - E0));
  const clamp = () => {
    view.k = Math.min(MAX_ZOOM, Math.max(1, view.k));
    // keep some of the map on screen
    const minX = W - W * view.k - W * 0.2, minY = H - H * view.k - H * 0.2;
    view.tx = Math.min(W * 0.2, Math.max(minX, view.tx));
    view.ty = Math.min(H * 0.2, Math.max(minY, view.ty));
  };
  const toScreen = (px, py) => [px * view.k + view.tx, py * view.k + view.ty];

  function fitTo(pts) {
    if (!pts.length) return;
    const xs = pts.map((p) => X(p.x)), ys = pts.map((p) => Y(p.y));
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = 40;
    const k = Math.min(MAX_ZOOM, Math.max(1, Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (H - 2 * pad) / Math.max(y1 - y0, 1))));
    const kk = pts.length === 1 ? 8 : Math.min(k, 14);
    return { k: kk, tx: W / 2 - ((x0 + x1) / 2) * kk, ty: H / 2 - ((y0 + y1) / 2) * kk };
  }

  function apply() {
    clamp();
    g.setAttribute('transform', `translate(${view.tx.toFixed(1)} ${view.ty.toFixed(1)}) scale(${view.k.toFixed(4)})`);
    // dots grow a little as you zoom, but much less than the map does
    const shrink = Math.pow(view.k, 0.65);
    for (const n of nodes) n.el.setAttribute('r', (n.r / shrink).toFixed(3));
    if (ring.dataset.id) moveRing(nodes.find((n) => n.p.id === ring.dataset.id));
    scheduleLabels();
    container.querySelector('.zoom-level')?.replaceChildren(document.createTextNode(view.k > 1.05 ? `Zoom ×${view.k.toFixed(1)}` : 'Whole of Great Britain'));
    svg.style.touchAction = view.k > 1.05 ? 'none' : 'pan-x pan-y';
  }

  function animateTo(target) {
    if (!target) return;
    const token = (view.anim = (view.anim || 0) + 1); // a newer movement cancels this one
    view.goal = { ...target };
    if (reduceMotion()) { Object.assign(view, target); apply(); return; }
    const from = { k: view.k, tx: view.tx, ty: view.ty };
    const t0 = performance.now();
    const step = (t) => {
      if (view.anim !== token || !svg.isConnected) return;
      const u = Math.min(1, (t - t0) / 320);
      const e = 1 - Math.pow(1 - u, 3);
      view.k = from.k + (target.k - from.k) * e;
      view.tx = from.tx + (target.tx - from.tx) * e;
      view.ty = from.ty + (target.ty - from.ty) * e;
      apply();
      if (u < 1) requestAnimationFrame(step); else view.goal = null;
    };
    requestAnimationFrame(step);
  }

  function zoomAt(factor, sx, sy) {
    const k = Math.min(MAX_ZOOM, Math.max(1, view.k * factor));
    const f = k / view.k;
    view.tx = sx - (sx - view.tx) * f;
    view.ty = sy - (sy - view.ty) * f;
    view.k = k;
  }

  // Station names: highlighted ones always, others once zoomed in, busiest first.
  let labelTimer;
  function scheduleLabels() { clearTimeout(labelTimer); labelTimer = setTimeout(drawLabels, 60); }
  function drawLabels() {
    labelsG.replaceChildren();
    const boxes = [];
    const fits = (b) => !boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    const inView = nodes.map((n) => ({ n, s: toScreen(n.px, n.py) }))
      .filter(({ s }) => s[0] > -20 && s[0] < W + 20 && s[1] > -10 && s[1] < H + 10);
    const want = inView.filter(({ n }) => hl.has(n.p.id)).sort((a, b) => (b.n.p.weight || 0) - (a.n.p.weight || 0))
      .concat(view.k >= 2.2 ? inView.filter(({ n }) => !hl.has(n.p.id) && n.p.weight).sort((a, b) => b.n.p.weight - a.n.p.weight) : []);
    const limit = hl.size + Math.round(10 * view.k);
    let count = 0;
    for (const { n, s } of want) {
      if (count >= limit) break;
      const strong = hl.has(n.p.id);
      const w = n.p.label.length * (strong ? 6.8 : 6.2) + 6;
      const b = { x: s[0] + 6, y: s[1] - 8, w, h: 15 };
      if (b.x + w > W) b.x = s[0] - 6 - w;
      if (!fits(b)) continue; // searched-for stations queue first, so they win any clash
      boxes.push(b);
      const t = el('text', { x: b.x + (b.x < s[0] ? w - 3 : 3), y: s[1] + 4, class: `maplabel${strong ? ' strong' : ''}`, 'text-anchor': b.x < s[0] ? 'end' : 'start' }, labelsG);
      t.textContent = n.p.label;
      count++;
    }
  }

  function moveRing(n) {
    if (!n) { ring.setAttribute('visibility', 'hidden'); return; }
    const [sx, sy] = toScreen(n.px, n.py);
    ring.setAttribute('cx', sx); ring.setAttribute('cy', sy); ring.setAttribute('visibility', 'visible');
    ring.dataset.id = n.p.id;
  }

  const draw = () => {
    // Not laid out yet: wait for the resize observer, or a stand-in width would
    // knock the saved zoom position out of place.
    if (!container.clientWidth) return;
    container.innerHTML = '';
    W = widthOf(container);
    H = Math.round(W * ((N1 - N0) / (E1 - E0)));
    if (view.W && view.W !== W) { const f = W / view.W; view.tx *= f; view.ty *= f; }
    view.W = W;
    if (view.k == null) Object.assign(view, { k: 1, tx: 0, ty: 0 });
    hl = opts.highlight || new Set();
    base = Math.max(1.8, W / 210);

    const wrap = document.createElement('div');
    wrap.className = 'map-frame';
    svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0,
      'aria-label': `${opts.label || 'Map of stations'} Use plus and minus to zoom, arrow keys to move, and 0 to see all of Great Britain.` });
    const clipId = `clip-${Math.random().toString(36).slice(2, 8)}`;
    const defs = el('defs', {}, svg);
    el('rect', { width: W, height: H }, el('clipPath', { id: clipId }, defs));
    const clipped = el('g', { 'clip-path': `url(#${clipId})` }, svg);
    g = el('g', {}, clipped);
    const pts = opts.points.filter((p) => p.x != null && p.y != null);
    const sorted = [...pts].sort((a, b) => {
      const ha = hl.has(a.id), hb = hl.has(b.id);
      if (ha !== hb) return ha ? 1 : -1;
      if (a.v == null) return -1;
      if (b.v == null) return 1;
      return opts.order ? opts.order(a, b) : 0;
    });
    nodes = sorted.map((p) => {
      const r = (p.r || 1) * base * (hl.has(p.id) ? 1.5 : 1);
      const elc = el('circle', {
        cx: X(p.x).toFixed(1), cy: Y(p.y).toFixed(1), r: r.toFixed(2),
        fill: p.v == null ? 'var(--line-strong)' : opts.color(p.v),
        opacity: hl.size && !hl.has(p.id) ? 0.35 : (p.v == null ? 0.5 : 0.95),
        class: hl.has(p.id) ? 'hl' : null,
        'vector-effect': 'non-scaling-stroke',
      }, g);
      return { p, el: elc, r, px: X(p.x), py: Y(p.y) };
    });
    labelsG = el('g', { class: 'maplabels', 'aria-hidden': 'true' }, clipped);
    ring = el('circle', { r: 9, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, visibility: 'hidden' }, svg);

    // nearest point to the pointer, so small dots don't need careful aiming
    const nearest = (sx, sy) => {
      let best = null, bd = Infinity;
      for (const n of nodes) {
        const [x, y] = toScreen(n.px, n.py);
        const d = (x - sx) ** 2 + (y - sy) ** 2;
        if (d < bd) { bd = d; best = n; }
      }
      return bd < 16 ** 2 ? best : null;
    };
    const local = (e) => {
      const r = svg.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    };

    // drag to pan, pinch to zoom
    const pointers = new Map();
    let drag = null, pinch = null, moved = false;
    svg.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, local(e));
      moved = false;
      if (e.pointerType === 'touch' && view.k <= 1.05 && pointers.size < 2) return; // let the page scroll
      svg.setPointerCapture(e.pointerId);
      if (pointers.size === 1) drag = { start: local(e), tx: view.tx, ty: view.ty };
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
        drag = null;
      }
    });
    svg.addEventListener('pointermove', (e) => {
      const p = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        zoomAt((pinch.k * d / pinch.d) / view.k, pinch.mid[0], pinch.mid[1]);
        moved = true; hideTip(); apply(); return;
      }
      if (drag) {
        const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1];
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        if (moved) { view.tx = drag.tx + dx; view.ty = drag.ty + dy; hideTip(); apply(); svg.style.cursor = 'grabbing'; return; }
      }
      const n = nearest(...p);
      if (!n) { moveRing(null); ring.dataset.id = ''; hideTip(); svg.style.cursor = view.k > 1.05 ? 'grab' : ''; return; }
      moveRing(n);
      svg.style.cursor = 'pointer';
      showTip(opts.tipHtml(n.p), e.clientX, e.clientY);
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) drag = null;
      svg.style.cursor = '';
    };
    svg.addEventListener('pointerup', (e) => {
      const wasDrag = moved;
      end(e);
      if (!wasDrag && e.pointerType !== 'touch') {
        const n = nearest(...local(e));
        if (n && opts.onPick) opts.onPick(n.p);
      }
    });
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('pointerleave', () => { moveRing(null); ring.dataset.id = ''; hideTip(); });
    // a tap on a phone opens the station, if it was a tap and not a pinch
    svg.addEventListener('click', (e) => {
      if (e.pointerType === 'touch' || (e.detail && 'ontouchstart' in window)) {
        if (moved) return;
        const n = nearest(...local(e));
        if (n && opts.onPick) opts.onPick(n.p);
      }
    });
    svg.addEventListener('dblclick', (e) => {
      e.preventDefault();
      const [sx, sy] = local(e);
      const target = { k: view.k, tx: view.tx, ty: view.ty };
      const saved = { ...view };
      zoomAt(2, sx, sy); clamp();
      Object.assign(target, { k: view.k, tx: view.tx, ty: view.ty });
      Object.assign(view, saved);
      animateTo(target);
    });
    // Trackpad pinch arrives as a wheel event with ctrl held; plain scrolling is left to the page.
    svg.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const [sx, sy] = local(e);
      zoomAt(Math.exp(-e.deltaY / 120), sx, sy);
      apply();
    }, { passive: false });
    svg.addEventListener('keydown', (e) => {
      const step = W * 0.12;
      const keys = {
        ArrowLeft: () => { view.tx += step; }, ArrowRight: () => { view.tx -= step; },
        ArrowUp: () => { view.ty += step; }, ArrowDown: () => { view.ty -= step; },
        '+': () => zoomAt(1.6, W / 2, H / 2), '=': () => zoomAt(1.6, W / 2, H / 2),
        '-': () => zoomAt(1 / 1.6, W / 2, H / 2), 0: () => Object.assign(view, { k: 1, tx: 0, ty: 0 }),
      };
      if (!keys[e.key]) return;
      e.preventDefault();
      keys[e.key]();
      apply();
      announce(view.k > 1.05 ? `Map zoomed ×${view.k.toFixed(1)}` : 'Whole of Great Britain');
    });

    // zoom buttons
    const bar = document.createElement('div');
    bar.className = 'map-tools';
    bar.innerHTML = `<button type="button" class="btn" data-z="in" aria-label="Zoom in">+</button>
      <button type="button" class="btn" data-z="out" aria-label="Zoom out">−</button>
      <button type="button" class="btn" data-z="all">Whole of Great Britain</button>
      <span class="zoom-level" aria-live="polite"></span>`;
    bar.addEventListener('click', (e) => {
      const z = e.target.closest('button')?.dataset.z;
      if (!z) return;
      if (view.goal) Object.assign(view, view.goal); // build on where the last click was heading
      const saved = { ...view };
      if (z === 'in') zoomAt(1.8, W / 2, H / 2);
      if (z === 'out') zoomAt(1 / 1.8, W / 2, H / 2);
      if (z === 'all') Object.assign(view, { k: 1, tx: 0, ty: 0 });
      clamp();
      const target = { k: view.k, tx: view.tx, ty: view.ty };
      Object.assign(view, saved);
      animateTo(target);
    });
    wrap.append(bar, svg);
    container.appendChild(wrap);
    container.appendChild(Object.assign(document.createElement('p'), {
      className: 'map-hint',
      textContent: matchMedia('(pointer: coarse)').matches
        ? 'Pinch or use + and − to zoom. Once zoomed in, drag with one finger to move. Tap a dot to open that station.'
        : 'Zoom with + and −, a trackpad pinch or a double-click. Drag to move around. Select a dot to open that station.',
    }));

    apply();
    if (opts.fit && !view.fitted) {
      view.fitted = true;
      const target = opts.fit === 'highlight' ? fitTo(pts.filter((p) => hl.has(p.id))) : fitTo(pts);
      if (target) {
        const saved = { ...view };
        Object.assign(view, target); clamp();
        const t = { k: view.k, tx: view.tx, ty: view.ty };
        Object.assign(view, saved);
        animateTo(t);
      }
    }
  };
  draw();
  observe(container, draw);
}
