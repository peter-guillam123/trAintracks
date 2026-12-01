import { load, at, points, meta, periodShort, periodEnd, fmt, esc } from '../data.js';
import { h, chartCard, seg, mount } from '../ui.js';
import { stackedBars, lineChart } from '../charts.js';

const FREIGHT_GROUPS = [
  { key: 'intermodal', name: 'Containers (intermodal)', color: 'var(--s1)', parts: ['intermodal_maritime', 'intermodal_non_maritime'] },
  { key: 'construction', name: 'Construction', color: 'var(--s2)', parts: ['construction'] },
  { key: 'metals', name: 'Metals', color: 'var(--s3)', parts: ['metals'] },
  { key: 'biomass', name: 'Biomass', color: 'var(--s4)', parts: ['biomass'] },
  { key: 'coal', name: 'Coal', color: 'var(--s7)', parts: ['coal'] },
  { key: 'rest', name: 'Everything else', color: 'var(--muted-line)', parts: ['domestic_waste', 'international', 'industrial_minerals', 'oil_and_petroleum', 'other'] },
];
const REGION_NAMES = { eastern: 'Eastern', north_west_and_central: 'North West and Central', scotland: 'Scotland', southern: 'Southern', wales_and_western: 'Wales and Western' };
const REGION_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s7)', 'var(--s5)'];

export default async function usage(root) {
  const u = await load('usage.json');
  const latest = meta().latest_period;

  root.appendChild(h(`<div>
    <h1>Passengers and freight</h1>
    <p class="lede">How many journeys people make and what they pay, split between publicly owned and private operators, plus how much freight the railway carries. For use at individual stations, see <a href="#/stations?map=usage">Stations</a>.</p>
  </div>`));

  const j = u.journeys, r = u.revenue;
  const xs = [];
  for (let i = j.total.s; i <= Math.min(latest, j.total.s + j.total.v.length - 1); i++) xs.push(i);
  const cats = [
    { key: 'public', name: 'Publicly owned (DfTO)', color: 'var(--s1)' },
    { key: 'private', name: 'Other operators', color: 'var(--s2)' },
  ];
  const grid = h('<div class="grid two"></div>');
  mount(root, grid);
  let jm = 'abs';
  const jCard = chartCard({
    title: 'Passenger journeys each period',
    what: 'Millions of journeys in each four-week period. ORR began publishing this split in April 2024.',
    legend: cats.map((c) => ({ ...c, type: 'box' })),
    source: 'journeys', period: `${periodShort(xs[0])} to ${periodShort(xs[xs.length - 1])}`,
    caution: 'The public share grows as operators are moved into public ownership, not because they win passengers. Look at the total for growth.',
    controls: [seg('Show', [['abs', 'Millions'], ['share', 'Shares']], jm, (v) => { jm = v; jCard._render(); })],
    data: { name: 'passenger-journeys', header: ['Period', 'Period ends', 'Public (m)', 'Other (m)', 'Total (m)'],
      rows: xs.map((i) => [periodShort(i), periodEnd(i, false), at(j.public, i), at(j.private, i), at(j.total, i)]) },
    render: (c) => stackedBars(c, { xs, cats, value: (x, k) => at(j[k], x), mode: jm, xType: 'period', format: (v) => `${v.toFixed(0)}m`, totalLabel: 'Total journeys' }),
  });
  let rm = 'abs';
  const rCard = chartCard({
    title: 'Fares revenue each period',
    what: 'Ticket income in £ millions, not adjusted for inflation.',
    legend: cats.map((c) => ({ ...c, type: 'box' })),
    source: 'journeys', period: `${periodShort(xs[0])} to ${periodShort(xs[xs.length - 1])}`,
    controls: [seg('Show', [['abs', '£ millions'], ['share', 'Shares']], rm, (v) => { rm = v; rCard._render(); })],
    data: { name: 'fares-revenue', header: ['Period', 'Period ends', 'Public (£m)', 'Other (£m)', 'Total (£m)'],
      rows: xs.map((i) => [periodShort(i), periodEnd(i, false), at(r.public, i), at(r.private, i), at(r.total, i)]) },
    render: (c) => stackedBars(c, { xs, cats, value: (x, k) => at(r[k], x), mode: rm, xType: 'period', format: (v) => `£${fmt.num(v)}m`, totalLabel: 'Total revenue' }),
  });
  const perJourney = xs.map((i) => {
    const a = at(r.total, i), b = at(j.total, i);
    return { x: i, y: a != null && b ? a / b : null };
  });
  const yoy = xs.filter((i) => at(j.total, i - 13) != null).map((i) => ({ x: i, y: (at(j.total, i) / at(j.total, i - 13) - 1) * 100 }));
  const pjCard = chartCard({
    title: 'Average revenue per journey',
    what: 'Our calculation: total fares revenue divided by total journeys, each period. Moves with fare rises and with the mix of long and short trips.',
    source: 'journeys', period: `${periodShort(xs[0])} to ${periodShort(xs[xs.length - 1])}`,
    data: { name: 'revenue-per-journey', header: ['Period', 'Revenue per journey (£)'], rows: perJourney.map((p) => [periodShort(p.x), p.y != null ? +p.y.toFixed(2) : null]) },
    render: (c) => lineChart(c, { xType: 'period', yFormat: (v) => `£${v.toFixed(2)}`, series: [{ name: 'Per journey', color: 'var(--s1)', points: perJourney }] }),
  });
  const cards = [jCard, rCard, pjCard];
  if (yoy.length) {
    cards.push(chartCard({
      title: 'Journeys: change on the same period last year',
      what: 'Our calculation from ORR\'s totals. Easter, strikes and bad weather can swing single periods.',
      source: 'journeys', period: `${periodShort(yoy[0].x)} to ${periodShort(yoy[yoy.length - 1].x)}`,
      data: { name: 'journeys-change', header: ['Period', 'Change on same period last year %'], rows: yoy.map((p) => [periodShort(p.x), +p.y.toFixed(1)]) },
      render: (c) => lineChart(c, { xType: 'period', yFormat: (v) => `${v > 0 ? '+' : ''}${v.toFixed(0)}%`, zero: true, series: [{ name: 'Change', color: 'var(--s1)', points: yoy }] }),
    }));
  }
  mount(grid, ...cards);

  // Freight
  root.appendChild(h(`<section class="section"><h2>Freight</h2><p class="note">Freight moved, in net tonne kilometres (one tonne carried one kilometre), and how often freight trains were let down by Network Rail or other operators.</p></section>`));
  const fc = u.freight_commodities;
  const fxs = [];
  for (let i = fc.total.s; i <= fc.total.s + fc.total.v.length - 1; i++) fxs.push(i);
  const fval = (x, key) => FREIGHT_GROUPS.find((g) => g.key === key).parts.reduce((a, p) => a + (at(fc[p], x) || 0), 0);
  const g2 = h('<div class="grid two"></div>');
  mount(root, g2);
  let fm = 'abs';
  const fCard = chartCard({
    title: 'Freight moved, by type of goods',
    what: 'Million net tonne kilometres each period. "Everything else" covers waste, oil, industrial minerals, Channel Tunnel traffic and other goods.',
    legend: FREIGHT_GROUPS.map((g) => ({ name: g.name, color: g.color, type: 'box' })),
    source: 'freight', period: `${periodShort(fxs[0])} to ${periodShort(fxs[fxs.length - 1])}`,
    controls: [seg('Show', [['abs', 'Tonne km'], ['share', 'Shares']], fm, (v) => { fm = v; fCard._render(); })],
    data: { name: 'freight-by-commodity', header: ['Period', ...FREIGHT_GROUPS.map((g) => `${g.name} (m net tonne km)`), 'Total'],
      rows: fxs.map((i) => [periodShort(i), ...FREIGHT_GROUPS.map((g) => +fval(i, g.key).toFixed(1)), at(fc.total, i)]) },
    render: (c) => stackedBars(c, { xs: fxs, cats: FREIGHT_GROUPS, value: fval, mode: fm, xType: 'period', format: (v) => fmt.num(v), totalLabel: 'Total' }),
  });
  const fr = u.freight_regions;
  const regionIds = Object.keys(REGION_NAMES).filter((k) => fr[k]);
  const frCard = chartCard({
    title: 'Freight trains cancelled or 15+ minutes late',
    what: 'Share of commercial freight services cancelled or arriving 15 minutes or more late because of Network Rail or another operator. 13-period averages, by Network Rail region.',
    legend: regionIds.map((k, n) => ({ name: REGION_NAMES[k], color: REGION_COLORS[n] })),
    source: 'freight', period: `to ${periodShort(latest)}`,
    data: { name: 'freight-delivery-by-region', header: ['Period', ...regionIds.map((k) => `${REGION_NAMES[k]} %`)],
      rows: points(fr[regionIds[0]].canc_late_maa).map((p) => [periodShort(p.x), ...regionIds.map((k) => at(fr[k].canc_late_maa, p.x))]) },
    render: (c) => lineChart(c, {
      xType: 'period', zero: true, yFormat: (v) => `${v.toFixed(1)}%`, endLabels: false,
      series: regionIds.map((k, n) => ({ name: REGION_NAMES[k], color: REGION_COLORS[n], points: points(fr[k].canc_late_maa) })),
    }),
  });
  mount(g2, fCard, frCard);
}

export { esc };
