import { load, at, points, meta, periodLong, periodShort, periodEnd, fyOf, pOf, fyLabel, fmt, esc, sumWindow } from '../data.js';
import { h, chartCard, seg, select, sortableTable, mount } from '../ui.js';
import { lineChart, stackedBars } from '../charts.js';
import { METRICS, yearSeries, KIND_LABEL } from '../metrics.js';
import { setParams } from '../app.js';
import { CAUSE_GROUPS, groupTotals } from './delays.js';
import { OWNER, isPublic, changesFor, ownerOnDate } from '../ownership.js';

export default async function operator(root, { arg, params }) {
  const [data, reg] = await Promise.all([load('operators.json'), load('reference/ownership.json').catch(() => null)]);
  const op = data.operators.find((o) => o.id === arg);
  if (!op) {
    root.appendChild(h(`<div><h1>Operator not found</h1><p><a href="#/operators">Back to all operators</a></p></div>`));
    return;
  }
  const latest = meta().latest_period;
  const gb = data.operators.find((o) => o.id === 'great_britain');
  const available = Object.keys(METRICS).filter((k) => op.m[k]);
  const state = {
    m: available.includes(params.get('m')) ? params.get('m') : available[0],
    vs: params.get('vs') || (op.id === 'great_britain' ? '' : 'great_britain'),
  };

  root.appendChild(h(`<div>
    <p class="crumbs"><a href="#/operators">Operators</a></p>
    <h1>${esc(op.name)}</h1>
    <p class="lede">${esc({ national: 'National total', contracted: 'Contracted operator', 'open access': 'Open access operator' }[op.kind])}. ${ownershipLine(reg, op)}History of each measure, how this year compares with past years period by period, and what caused its cancellations and delays.</p>
  </div>`));

  const compareOpts = [['', 'Nothing'], ...data.operators.filter((o) => o.id !== op.id).map((o) => [o.id, o.name])];
  const controls = h('<div class="controls"></div>');
  controls.append(
    seg('Measure', available.map((k) => [k, METRICS[k].short]), state.m, (v) => { state.m = v; update(); }),
    select('Compare with', compareOpts, state.vs, (v) => { state.vs = v; update(); }),
  );
  root.appendChild(controls);
  const holder = h('<div></div>');
  root.appendChild(holder);

  // Static sections below the measure-driven charts.
  const extra = h('<div></div>');
  root.appendChild(extra);
  buildExtra(extra, op, data, latest);

  function update() {
    setParams({ m: state.m, vs: state.vs || null });
    const m = METRICS[state.m];
    const s = op.m[state.m];
    const ys = yearSeries(op, state.m);
    const other = state.vs ? data.operators.find((o) => o.id === state.vs) : null;
    const os = other ? yearSeries(other, state.m) : null;
    const ours = !m.maa;
    const series = [
      { name: `${op.name}, each period`, color: 'var(--muted-line)', width: 1.3, points: points(s), muted: true, noLabel: true },
      { name: op.name, color: 'var(--s1)', width: 2.4, points: points(ys) },
    ];
    if (os) series.push({ name: other.name, color: other.id === 'great_britain' ? 'var(--bench)' : 'var(--s2)', width: 2, points: points(os).filter((p) => p.x >= s.s) });
    const leg = [{ name: 'Each period', color: 'var(--muted-line)' }, { name: `${op.name}, 13-period average`, color: 'var(--s1)' }];
    if (os) leg.push({ name: `${other.name}, 13-period average`, color: other.id === 'great_britain' ? 'var(--bench)' : 'var(--s2)' });
    const rows = points(s).map((p) => [periodShort(p.x), periodEnd(p.x, false), p.y, at(ys, p.x) != null ? +at(ys, p.x).toFixed(3) : null, os ? (at(os, p.x) != null ? +at(os, p.x).toFixed(3) : null) : undefined].filter((v) => v !== undefined));
    const header = ['Period', 'Period ends', m.label, '13-period average'];
    if (os) header.push(`${other.name} 13-period average`);
    const trend = chartCard({
      title: `${m.label} over time`,
      what: `${esc(m.what)} The thin grey line is each period; the thick lines are 13-period averages, which remove the seasonal pattern.${ours ? ' For this measure the 13-period average is our own simple average of ORR\'s figures.' : ''}`,
      legend: leg, source: m.source, period: `${periodShort(s.s)} to ${periodShort(latest)}`,
      caution: state.m === 'ppm' ? 'PPM was replaced as the headline measure in April 2019. Use On Time for current claims.' : null,
      data: { name: `${op.id}-${state.m}`, header, rows },
      render: (c) => lineChart(c, {
        xType: 'period', zero: state.m === 'canc' || state.m === 'lateness',
        yFormat: (v) => m.fmt(v).replace(/\.0+%$/, '%'), series,
        annotations: [{ x: 130, label: 'Covid' }, ...(reg ? changesFor(reg, op.id).filter((c) => c.period != null).map((c) => ({ x: c.period, label: isPublic(c.to) ? 'Public' : 'Private' })) : [])],
      }),
    });

    // Seasonal view: each financial year as a line across periods 1 to 13.
    const lastFy = fyOf(latest);
    const yrs = [lastFy - 3, lastFy - 2, lastFy - 1, lastFy];
    const colors = ['var(--muted-line)', 'var(--s3)', 'var(--s1)', 'var(--s2)'];
    const sSeries = yrs.map((y, k) => ({
      name: fyLabel(y), color: colors[k], width: k === 3 ? 2.6 : 1.8, muted: k === 0,
      points: Array.from({ length: 13 }, (_, p) => ({ x: p + 1, y: at(s, (y - 2010) * 13 + p) })),
    }));
    const seasonal = chartCard({
      title: `${m.label}: this year against earlier years`,
      what: 'Each line is one financial year (April to March), period by period. This shows whether a bad spell is the usual seasonal dip or something new.',
      legend: sSeries.map((x) => ({ name: x.name, color: x.color })), source: m.source,
      period: `${fyLabel(yrs[0])} to ${fyLabel(lastFy)}`,
      data: {
        name: `${op.id}-${state.m}-by-year`, header: ['Period', ...yrs.map(fyLabel)],
        rows: Array.from({ length: 13 }, (_, p) => [`Period ${p + 1}`, ...sSeries.map((x) => x.points[p].y)]),
      },
      render: (c) => lineChart(c, {
        xType: 'p13', zero: state.m === 'canc' || state.m === 'lateness', xMin: 1, xMax: 13,
        yFormat: (v) => m.fmt(v).replace(/\.0+%$/, '%'), series: sSeries,
        tipTitle: (x) => `Period ${x}`,
      }),
    });
    holder.replaceChildren();
    const grid = h('<div class="grid two"></div>');
    mount(holder, grid);
    mount(grid, trend, seasonal);
  }
  update();
}

function ownershipLine(reg, op) {
  if (!reg || op.kind !== 'contracted') return '';
  const today = new Date().toISOString().slice(0, 10);
  const ch = changesFor(reg, op.id);
  const now = ownerOnDate(reg, op.id, today);
  const due = reg.scheduled.find((s) => s.operator === op.id && s.date > today);
  const long = (iso) => { const [y, mo, d] = iso.split('-').map(Number); return `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][mo - 1]} ${y}`; };
  const when = ch.length ? ` since ${long(ch[ch.length - 1].date)}` : '';
  const text = isPublic(now) ? `Run by the ${OWNER[now].label}${when}.` : `Run by a private company${due ? `; due to pass to the UK government on ${long(due.date)}` : ''}.`;
  return `${esc(text)} <a href="#/ownership?op=${op.id}">Public ownership compared</a>. `;
}

function buildExtra(root, op, data, latest) {
  const grid = h('<div class="grid two section"></div>');
  // Cancellations by responsibility
  const keys = [
    { key: 'cr_nr', name: 'Network Rail', color: 'var(--s1)' },
    { key: 'cr_nr_ext', name: 'Outside events (Network Rail side)', color: 'var(--s3)' },
    { key: 'cr_toc', name: 'The operator itself', color: 'var(--s2)' },
    { key: 'cr_toc_ext', name: 'Outside events (operator side)', color: 'var(--s4)' },
  ];
  if (op.m.cr_toc) {
    const xs = [];
    for (let i = Math.max(op.m.cr_toc.s, latest - 38); i <= latest; i++) xs.push(i);
    let mode = 'share';
    const card = chartCard({
      title: 'Who was responsible for cancellations',
      what: 'ORR splits each period\'s cancellations by who was responsible. Shown as shares, or as the cancellation score (full cancellations count 1, part cancellations a half).',
      legend: keys.map((k) => ({ name: k.name, color: k.color, type: 'box' })),
      source: 'cancellations', period: `${periodShort(xs[0])} to ${periodShort(latest)}`,
      controls: [seg('Show', [['share', 'Shares'], ['abs', 'Score']], mode, (v) => { mode = v; card._render(); })],
      data: {
        name: `${op.id}-cancellation-responsibility`, header: ['Period', ...keys.map((k) => k.name), 'Trains planned'],
        rows: xs.map((i) => [periodShort(i), ...keys.map((k) => at(op.m[k.key], i)), at(op.m.planned, i)]),
      },
      render: (c) => stackedBars(c, {
        xs, cats: keys, value: (x, k) => at(op.m[k], x), mode, xType: 'period', format: (v) => fmt.num(v),
        totalLabel: 'Cancellation score',
      }),
    });
    grid.appendChild(card);
  }
  // Delay causes, grouped
  if (op.m.d_toc_on_self_fleet) {
    const xs = [];
    for (let i = Math.max(op.m.d_toc_on_self_fleet.s, latest - 38); i <= latest; i++) xs.push(i);
    const totals = (i) => groupTotals(op, data.delay_causes, i);
    let mode = 'share';
    const card = chartCard({
      title: 'Who caused the delays to its trains',
      what: `Delay minutes to ${esc(op.name)} trains by who caused them. <a href="#/delays/${op.id}">See the full breakdown of causes</a>.`,
      legend: CAUSE_GROUPS.map((g) => ({ name: g.name, color: g.color, type: 'box' })),
      source: 'delays', period: `${periodShort(xs[0])} to ${periodShort(latest)}`,
      controls: [seg('Show', [['share', 'Shares'], ['abs', 'Minutes']], mode, (v) => { mode = v; card._render(); })],
      data: {
        name: `${op.id}-delay-groups`, header: ['Period', ...CAUSE_GROUPS.map((g) => `${g.name} (minutes)`)],
        rows: xs.map((i) => [periodShort(i), ...CAUSE_GROUPS.map((g) => Math.round(totals(i)[g.key]))]),
      },
      render: (c) => stackedBars(c, { xs, cats: CAUSE_GROUPS, value: (x, k) => totals(x)[k], mode, xType: 'period', format: (v) => fmt.num(v), totalLabel: 'Total delay minutes' }),
    });
    grid.appendChild(card);
  }
  mount(root, grid);

  // Sub-operators
  if (op.subs && op.subs.length) {
    const rows = op.subs.map((s) => {
      const planned = sumWindow(s.m.planned, latest);
      const avg = (k) => {
        let w = 0, t = 0;
        for (let i = latest - 12; i <= latest; i++) {
          const v = at(s.m[k], i), p = at(s.m.planned, i);
          if (v == null || p == null) return null;
          w += p; t += v * p;
        }
        return w ? t / w : null;
      };
      return { name: s.name, planned, t3: at(s.m.t3, latest), t3y: avg('t3'), canc: at(s.m.canc, latest), cancy: avg('canc') };
    });
    const card = h(`<section class="card section"><h3>Parts of the operator</h3>
      <p class="what">ORR's figures for each part of ${esc(op.name)}, from table 3167. "Year" columns are our averages of the latest 13 periods, weighted by trains planned.</p></section>`);
    card.appendChild(sortableTable({
      columns: [
        { key: 'name', label: 'Part', firstDir: 'asc' },
        { key: 'planned', label: 'Trains planned (year)', fmt: (v) => fmt.num(v) },
        { key: 't3', label: `Time to 3, ${periodShort(latest)}`, fmt: (v) => fmt.pct(v), firstDir: 'asc' },
        { key: 't3y', label: 'Time to 3, year', fmt: (v) => fmt.pct(v), firstDir: 'asc' },
        { key: 'canc', label: `Cancelled, ${periodShort(latest)}`, fmt: (v) => fmt.pct(v, 2) },
        { key: 'cancy', label: 'Cancelled, year', fmt: (v) => fmt.pct(v, 2) },
      ],
      rows, sort: { key: 't3y', dir: 'asc' }, caption: `Figures for parts of ${op.name}`,
    }));
    root.appendChild(card);
  }
}
