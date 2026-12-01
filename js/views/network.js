import { load, at, points, meta, periodShort, periodEnd, fmt, esc } from '../data.js';
import { h, chartCard, seg, select, sortableTable, mount } from '../ui.js';
import { barChart, lineChart } from '../charts.js';
import { setParams } from '../app.js';

const MEASURES = {
  on_time: { label: 'On Time', fmt: (v) => fmt.pct(v), worseIsUp: false, what: 'Share of station stops reached early or less than a minute late, all operators.' },
  canc: { label: 'Cancellations', fmt: (v) => fmt.pct(v, 2), worseIsUp: true, what: 'Share of planned trains cancelled, all operators.' },
  dpm: { label: 'Delay per 1,000 train miles', fmt: (v) => fmt.num(v, 1), worseIsUp: true, what: 'Minutes of delay for every 1,000 miles run by trains, whatever caused it.' },
  dpm_nr: { label: 'Network Rail-caused delay per 1,000 train miles', fmt: (v) => fmt.num(v, 1), worseIsUp: true, what: 'Delay minutes put down to Network Rail, per 1,000 train miles.' },
  dpm_toc: { label: 'Operator-caused delay per 1,000 train miles', fmt: (v) => fmt.num(v, 1), worseIsUp: true, what: 'Delay minutes put down to train operators, per 1,000 train miles.' },
};

export default async function network(root, { params }) {
  const data = await load('network.json');
  const latest = meta().latest_period;
  const state = {
    level: params.get('level') === 'regions' ? 'regions' : 'routes',
    m: MEASURES[params.get('m')] ? params.get('m') : 'dpm_nr',
    route: params.get('route') || null,
  };

  root.appendChild(h(`<div>
    <h1>Network Rail regions and routes</h1>
    <p class="lede">The same measures for a piece of railway rather than a train company. Network Rail runs the track in five regions split into 14 routes. Use this for stories about infrastructure: which routes are failing, and whether Network Rail or the operators are causing the delay.</p>
  </div>`));
  const controls = h('<div class="controls"></div>');
  controls.append(
    seg('Show', [['routes', 'Routes'], ['regions', 'Regions']], state.level, (v) => { state.level = v; state.route = null; update(); }),
    seg('Measure', Object.entries(MEASURES).map(([k, m]) => [k, { on_time: 'On Time', canc: 'Cancelled', dpm: 'Delay: all', dpm_nr: 'Delay: Network Rail', dpm_toc: 'Delay: operators' }[k]]), state.m, (v) => { state.m = v; update(); }),
  );
  root.appendChild(controls);
  const holder = h('<div></div>');
  root.appendChild(holder);

  function update() {
    const places = data[state.level].filter((p) => p.m[`${state.m}_maa`] || p.m[state.m]);
    if (!places.find((p) => p.id === state.route)) state.route = null;
    setParams({ level: state.level === 'routes' ? null : state.level, m: state.m, route: state.route });
    const m = MEASURES[state.m];
    const key = `${state.m}_maa`;
    const val = (p, i) => at(p.m[key], i);
    const rows = places.map((p) => ({ label: p.name, value: val(p, latest), href: null, id: p.id, highlight: p.id === state.route, sub: p.region ? `${p.region} region` : '' }))
      .filter((r) => r.value != null).sort((a, b) => (m.worseIsUp ? b.value - a.value : a.value - b.value));
    const bar = chartCard({
      title: `${m.label}, 13 periods to ${periodShort(latest)}`,
      what: `${esc(m.what)} Worst at the top. ORR's moving annual average (the latest 13 periods).`,
      source: state.level, period: `13 periods to ${periodShort(latest)}`,
      data: { name: `${state.level}-${state.m}`, header: [state.level === 'routes' ? 'Route' : 'Region', m.label], rows: rows.map((r) => [r.label, r.value]) },
      render: (c) => barChart(c, { rows, format: m.fmt, valueName: m.label, label: `${m.label} by ${state.level === 'routes' ? 'route' : 'region'}` }),
    });

    // Table of all measures and change on a year earlier.
    const tRows = places.map((p) => {
      const r = { id: p.id, name: p.name, region: p.region || '' };
      for (const k of Object.keys(MEASURES)) {
        r[k] = at(p.m[`${k}_maa`], latest);
        const prev = at(p.m[`${k}_maa`], latest - 13);
        r[`${k}_ch`] = r[k] != null && prev != null ? r[k] - prev : null;
      }
      return r;
    });
    const chg = (k) => (v) => {
      if (v == null) return '–';
      const worse = MEASURES[k].worseIsUp ? v > 0 : v < 0;
      const s = `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(k === 'canc' ? 2 : 1)}`;
      return `<span class="${worse ? 'up-bad' : 'up-good'}">${s}<span class="sr-only"> (${worse ? 'worse' : 'better'})</span></span>`;
    };
    const tableCard = h(`<section class="card section"><h3>All ${state.level}, 13 periods to ${esc(periodShort(latest))}</h3>
      <p class="what">Moving annual averages, with the change on a year earlier (percentage points for On Time and cancellations; minutes per 1,000 train miles for delay). Pick a ${state.level === 'routes' ? 'route' : 'region'} to see its history below.</p></section>`);
    const cols = [{ key: 'name', label: state.level === 'routes' ? 'Route' : 'Region', firstDir: 'asc' }];
    if (state.level === 'routes') cols.push({ key: 'region', label: 'Region', left: true, firstDir: 'asc' });
    for (const k of Object.keys(MEASURES)) {
      cols.push({ key: k, label: { on_time: 'On Time', canc: 'Cancelled', dpm: 'Delay: all', dpm_nr: 'Delay: NR', dpm_toc: 'Delay: operators' }[k], fmt: (v) => esc(MEASURES[k].fmt(v)), firstDir: MEASURES[k].worseIsUp ? 'desc' : 'asc' });
      cols.push({ key: `${k}_ch`, label: 'change', fmt: chg(k), firstDir: MEASURES[k].worseIsUp ? 'desc' : 'asc' });
    }
    tableCard.appendChild(sortableTable({
      columns: cols, rows: tRows, sort: { key: state.m, dir: m.worseIsUp ? 'desc' : 'asc' },
      href: (r) => `#/network?${new URLSearchParams({ level: state.level, m: state.m, route: r.id })}`,
      caption: `All ${state.level}`,
    }));

    // Detail for one place
    const pick = select(state.level === 'routes' ? 'Route to look at' : 'Region to look at', [['', 'Choose one'], ...places.map((p) => [p.id, p.name])], state.route || '', (v) => {
      state.route = v || null;
      update();
      holder.querySelector('#detail')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    const detail = h('<section class="section" id="detail"><h2>History</h2><div class="controls"></div><div class="grid two"></div></section>');
    detail.querySelector('.controls').appendChild(pick);
    const place = places.find((p) => p.id === state.route);
    holder.replaceChildren();
    mount(holder, bar, tableCard, detail);
    const grid = detail.querySelector('.grid');
    if (!place) {
      grid.appendChild(h('<p class="empty">Choose one above, or select a name in the table.</p>'));
      return;
    }
    const nr = place.m.dpm_nr_maa, toc = place.m.dpm_toc_maa;
    const delayCard = chartCard({
      title: `${place.name}: delay per 1,000 train miles, by who caused it`,
      what: '13-period averages. If the Network Rail line rises while the operator line is flat, the problem is probably the infrastructure.',
      legend: [{ name: 'Caused by Network Rail', color: 'var(--s1)' }, { name: 'Caused by operators', color: 'var(--s2)' }],
      source: state.level, period: `to ${periodShort(latest)}`,
      data: {
        name: `${place.id}-delay`, header: ['Period', 'Period ends', 'Network Rail', 'Operators'],
        rows: points(nr).map((p) => [periodShort(p.x), periodEnd(p.x, false), p.y, at(toc, p.x)]),
      },
      render: (c) => lineChart(c, {
        xType: 'period', zero: true, yFormat: (v) => fmt.num(v, v < 10 ? 1 : 0),
        series: [
          { name: 'Network Rail', color: 'var(--s1)', points: points(nr) },
          { name: 'Operators', color: 'var(--s2)', points: points(toc) },
        ],
        annotations: [{ x: 130, label: 'Covid' }],
      }),
    });
    const ot = place.m.on_time_maa, cc = place.m.canc_maa;
    const otCard = chartCard({
      title: `${place.name}: On Time, 13-period average`,
      what: 'Share of station stops on time across all operators running on this stretch of railway.',
      source: state.level, period: `to ${periodShort(latest)}`,
      data: {
        name: `${place.id}-on-time`, header: ['Period', 'Period ends', 'On Time % (13-period average)', 'Cancelled % (13-period average)'],
        rows: points(ot).map((p) => [periodShort(p.x), periodEnd(p.x, false), p.y, at(cc, p.x)]),
      },
      render: (c) => lineChart(c, {
        xType: 'period', yFormat: (v) => `${Math.round(v)}%`,
        series: [{ name: 'On Time', color: 'var(--s1)', points: points(ot) }],
      }),
    });
    mount(grid, delayCard, otCard);
  }
  update();
}
