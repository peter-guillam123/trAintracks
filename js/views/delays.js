import { load, at, meta, periodShort, fmt, esc, pctChange } from '../data.js';
import { h, chartCard, select, seg, sortableTable, mount } from '../ui.js';
import { stackedBars, barChart } from '../charts.js';

export const CAUSE_GROUPS = [
  { key: 'nr', name: 'Network Rail', color: 'var(--s1)' },
  { key: 'self', name: 'The operator itself', color: 'var(--s2)' },
  { key: 'other', name: 'Other operators', color: 'var(--s3)' },
];

export const CAUSES = {
  nr_on_toc_track: ['Track', 'nr', 'Broken rails, track defects, speed restrictions.'],
  nr_on_toc_non_track_assets: ['Signals, power and other kit', 'nr', 'Signalling, points, overhead wires, telecoms.'],
  nr_on_toc_network_management_other: ['Network management and other', 'nr', 'Signallers, timetabling, possessions overrunning and other Network Rail causes.'],
  nr_on_toc_severe_weather: ['Severe weather', 'nr', 'Floods, high winds, extreme heat, snow and similar.'],
  nr_on_toc_external: ['Outside events', 'nr', 'Trespass, fatalities, vandalism, cable theft, police incidents. Counted on Network Rail\'s side though it did not cause them.'],
  toc_on_self_fleet: ['Own trains (fleet)', 'self', 'Breakdowns and faults on the operator\'s own trains.'],
  toc_on_self_traincrew: ['Own crew', 'self', 'Driver or guard shortages, crew arriving late.'],
  toc_on_self_stations: ['Own stations', 'self', 'Station staff, dispatch, passengers at stations the operator runs.'],
  toc_on_self_operations: ['Own operations', 'self', 'Control decisions, train planning and other operating causes.'],
  toc_on_self_toc_other: ['Other own causes', 'self', 'Anything else the operator was responsible for.'],
  toc_on_toc_fleet: ['Other operators\' trains', 'other', 'Another company\'s train failing in the way.'],
  toc_on_toc_traincrew: ['Other operators\' crew', 'other', 'Crew problems at another company.'],
  toc_on_toc_stations: ['Other operators\' stations', 'other', 'Problems at stations another company runs.'],
  toc_on_toc_operations: ['Other operators\' operations', 'other', 'Another company\'s operating decisions.'],
  toc_on_toc_toc_other: ['Other operators: other', 'other', 'Anything else caused by another company.'],
};
const GROUP_COLOR = Object.fromEntries(CAUSE_GROUPS.map((g) => [g.key, g.color]));

export function groupTotals(op, causes, i) {
  const out = { nr: 0, self: 0, other: 0 };
  for (const c of causes) {
    const v = at(op.m[`d_${c}`], i);
    if (v != null) out[CAUSES[c][1]] += v;
  }
  return out;
}

function sumCause(op, c, end, n = 13) {
  let t = 0;
  for (let i = end - n + 1; i <= end; i++) {
    const v = at(op.m[`d_${c}`], i);
    if (v == null) return null;
    t += v;
  }
  return t;
}

// All operators added together (ORR does not publish a national row in table 3184).
function allOperators(data) {
  const ops = data.operators.filter((o) => o.m.d_toc_on_self_fleet);
  const m = {};
  for (const c of data.delay_causes) {
    const key = `d_${c}`;
    const lo = Math.min(...ops.map((o) => o.m[key]?.s ?? Infinity));
    const hi = Math.max(...ops.map((o) => (o.m[key] ? o.m[key].s + o.m[key].v.length - 1 : -Infinity)));
    const v = [];
    for (let i = lo; i <= hi; i++) v.push(ops.reduce((a, o) => a + (at(o.m[key], i) || 0), 0));
    m[key] = { s: lo, v };
  }
  for (const k of ['cr_nr', 'cr_nr_ext', 'cr_toc', 'cr_toc_ext']) m[k] = data.operators.find((o) => o.id === 'great_britain').m[k];
  return { id: 'all', name: 'All operators', m };
}

export default async function delays(root, { arg }) {
  const data = await load('operators.json');
  const latest = meta().latest_period;
  const withDelays = data.operators.filter((o) => o.m.d_toc_on_self_fleet);
  const all = allOperators(data);
  const op = withDelays.find((o) => o.id === arg) || all;

  root.appendChild(h(`<div>
    <h1>Who caused the delays</h1>
    <p class="lede">Every minute of delay is put down to a cause and to whoever was responsible: Network Rail, the operator itself, or another operator. Use this to test claims that delays were down to the track, the weather or someone else.</p>
  </div>`));
  const controls = h('<div class="controls"></div>');
  controls.append(select('Operator', [['all', 'All operators (our total)'], ...withDelays.map((o) => [o.id, o.name])], op.id, (v) => {
    location.hash = v === 'all' ? '#/delays' : `#/delays/${v}`;
  }));
  root.appendChild(controls);

  const causes = data.delay_causes;
  const xs = [];
  const first = op.m.d_toc_on_self_fleet.s;
  for (let i = Math.max(first, latest - 38); i <= latest; i++) xs.push(i);
  const totals = (i) => groupTotals(op, causes, i);
  const grid = h('<div class="grid two"></div>');

  let mode = 'share';
  const groupCard = chartCard({
    title: `${op.name}: delay minutes by who caused them`,
    what: `Each bar is one four-week period.${op.id === 'all' ? ' "All operators" is our sum of every operator in ORR\'s table.' : ''}`,
    legend: CAUSE_GROUPS.map((g) => ({ name: g.name, color: g.color, type: 'box' })),
    source: 'delays', period: `${periodShort(xs[0])} to ${periodShort(latest)}`,
    controls: [seg('Show', [['share', 'Shares'], ['abs', 'Minutes']], mode, (v) => { mode = v; groupCard._render(); })],
    data: {
      name: `${op.id}-delay-groups`, header: ['Period', ...CAUSE_GROUPS.map((g) => `${g.name} (minutes)`)],
      rows: xs.map((i) => [periodShort(i), ...CAUSE_GROUPS.map((g) => Math.round(totals(i)[g.key]))]),
    },
    render: (c) => stackedBars(c, { xs, cats: CAUSE_GROUPS, value: (x, k) => totals(x)[k], mode, xType: 'period', format: (v) => fmt.num(v), totalLabel: 'Total delay minutes' }),
  });

  // Detailed causes over the last 13 periods vs the 13 before.
  const rows = causes.map((c) => {
    const now = sumCause(op, c, latest), before = sumCause(op, c, latest - 13);
    return { c, label: CAUSES[c][0], group: CAUSES[c][1], now, before, change: pctChange(now, before) };
  }).filter((r) => r.now != null).sort((a, b) => b.now - a.now);
  const total = rows.reduce((a, r) => a + r.now, 0);
  const detailCard = chartCard({
    title: `${op.name}: causes of delay, latest 13 periods`,
    what: `Delay minutes in the 13 periods to ${periodShort(latest)}, by cause. Colour shows who was responsible. Hover or open the table for the change on the year before. The descriptions in the tooltips are our short summaries of the industry\'s categories.`,
    legend: CAUSE_GROUPS.map((g) => ({ name: g.name, color: g.color, type: 'box' })),
    source: 'delays', period: `13 periods to ${periodShort(latest)}`,
    data: {
      name: `${op.id}-delay-causes-year`, header: ['Cause', 'Responsible', 'Minutes, latest 13 periods', 'Share of all delay %', 'Minutes, 13 periods before', 'Change %'],
      rows: rows.map((r) => [r.label, CAUSE_GROUPS.find((g) => g.key === r.group).name, Math.round(r.now), +(r.now / total * 100).toFixed(1), r.before != null ? Math.round(r.before) : null, r.change != null ? +r.change.toFixed(1) : null]),
    },
    render: (c) => barChart(c, {
      rows: rows.map((r) => ({ label: r.label, value: r.now, color: GROUP_COLOR[r.group], sub: `${(r.now / total * 100).toFixed(1)}% of all delay. ${r.change != null ? `${fmt.change(r.change)} on the year before.` : ''} ${CAUSES[r.c][2]}` })),
      format: (v) => fmt.big(v), valueName: 'Delay minutes', label: 'Delay minutes by cause',
    }),
  });
  mount(root, grid);
  mount(grid, groupCard, detailCard);

  // Cancellations by responsibility
  const keys = [
    { key: 'cr_nr', name: 'Network Rail', color: 'var(--s1)' },
    { key: 'cr_nr_ext', name: 'Outside events (Network Rail side)', color: 'var(--s7)' },
    { key: 'cr_toc', name: 'The operator itself', color: 'var(--s2)' },
    { key: 'cr_toc_ext', name: 'Outside events (operator side)', color: 'var(--s4)' },
  ];
  const cxs = xs.filter((i) => at(op.m.cr_toc, i) != null);
  if (cxs.length) {
    let cmode = 'share';
    const cancCard = chartCard({
      title: `${op.id === 'all' ? 'Great Britain' : op.name}: who was responsible for cancellations`,
      what: 'Shares of each period\'s cancellation score by who was responsible.',
      legend: keys.map((k) => ({ name: k.name, color: k.color, type: 'box' })),
      source: 'cancellations', period: `${periodShort(cxs[0])} to ${periodShort(latest)}`,
      controls: [seg('Show', [['share', 'Shares'], ['abs', 'Score']], cmode, (v) => { cmode = v; cancCard._render(); })],
      data: {
        name: `${op.id}-cancellation-responsibility`, header: ['Period', ...keys.map((k) => k.name)],
        rows: cxs.map((i) => [periodShort(i), ...keys.map((k) => at(op.m[k.key], i))]),
      },
      render: (c) => stackedBars(c, { xs: cxs, cats: keys, value: (x, k) => at(op.m[k], x), mode: cmode, xType: 'period', format: (v) => fmt.num(v), totalLabel: 'Cancellation score' }),
    });
    const g2 = h('<div class="grid two section"></div>');
    mount(root, g2);
    mount(g2, cancCard);
  }

  // League table: blame split for every operator
  const league = withDelays.map((o) => {
    const sum = (g, end) => causes.filter((c) => CAUSES[c][1] === g).reduce((a, c) => {
      const v = sumCause(o, c, end);
      return a == null || v == null ? null : a + v;
    }, 0);
    const nr = sum('nr', latest), self = sum('self', latest), other = sum('other', latest);
    const tot = nr + self + other;
    const selfBefore = sum('self', latest - 13);
    let ctot = 0, cown = 0;
    for (let i = latest - 12; i <= latest; i++) {
      for (const k of ['cr_nr', 'cr_nr_ext', 'cr_toc', 'cr_toc_ext']) ctot += at(o.m[k], i) || 0;
      cown += at(o.m.cr_toc, i) || 0;
    }
    return {
      id: o.id, name: o.name, total: tot || null,
      nr: tot ? (nr / tot) * 100 : null, self: tot ? (self / tot) * 100 : null, other: tot ? (other / tot) * 100 : null,
      selfChange: pctChange(self, selfBefore), cancOwn: ctot ? (cown / ctot) * 100 : null,
    };
  });
  const card = h(`<section class="card section"><h3>Every operator: who caused its delays, latest 13 periods</h3>
    <p class="what">Shares of each operator's delay minutes in the 13 periods to ${esc(periodShort(latest))}. "Own delays, change" compares the minutes it caused itself with the 13 periods before. "Own-fault cancellations" is the share of its cancellation score ORR puts down to the operator. All are our calculations from ORR tables 3184 and 3124.</p></section>`);
  card.appendChild(sortableTable({
    columns: [
      { key: 'name', label: 'Operator', firstDir: 'asc' },
      { key: 'total', label: 'Delay minutes', fmt: (v) => fmt.big(v) },
      { key: 'nr', label: 'Network Rail', fmt: (v) => fmt.pct(v, 0) },
      { key: 'self', label: 'Itself', fmt: (v) => fmt.pct(v, 0) },
      { key: 'other', label: 'Other operators', fmt: (v) => fmt.pct(v, 0) },
      { key: 'selfChange', label: 'Own delays, change', fmt: (v) => fmt.change(v) },
      { key: 'cancOwn', label: 'Own-fault cancellations', fmt: (v) => fmt.pct(v, 0) },
    ],
    rows: league, sort: { key: 'self', dir: 'desc' }, href: (r) => `#/delays/${r.id}`,
    caption: 'Who caused each operator\'s delays',
  }));
  root.appendChild(card);
}
