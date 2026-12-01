import { load, at, meta, periodLong, periodShort, fmt, esc } from '../data.js';
import { h, chartCard, sortableTable, seg, select, mount } from '../ui.js';
import { barChart } from '../charts.js';
import { METRICS, yearValue, KIND_LABEL } from '../metrics.js';
import { setParams } from '../app.js';

export default async function operators(root, { params }) {
  const data = await load('operators.json');
  const latest = meta().latest_period;
  const state = {
    m: METRICS[params.get('m')] ? params.get('m') : 'on_time',
    basis: params.get('basis') === 'period' ? 'period' : 'year',
    p: Number(params.get('p')) || latest,
  };

  root.appendChild(h(`<div>
    <h1>Operators compared</h1>
    <p class="lede">How each train company did on punctuality and cancellations. Choose a measure, then either a single four-week period or the latest 13 periods (a full year). Select an operator to see its history.</p>
  </div>`));

  const periodOpts = [];
  for (let i = latest; i > latest - 39 && i >= 0; i--) periodOpts.push([String(i), periodLong(i)]);
  const controls = h('<div class="controls"></div>');
  controls.append(
    seg('Measure', Object.entries(METRICS).map(([k, m]) => [k, m.short]), state.m, (v) => { state.m = v; update(); }),
    seg('Time span', [['year', 'Last 13 periods'], ['period', 'One period']], state.basis, (v) => { state.basis = v; update(); }),
    select('Ending with', periodOpts, String(state.p), (v) => { state.p = Number(v); update(); }),
  );
  root.appendChild(controls);

  const holder = h('<div></div>');
  root.appendChild(holder);

  const valueFor = (op, key, i, basis) => (basis === 'year' ? yearValue(op, key, i).v : at(op.m[key], i));

  function update() {
    setParams({ m: state.m, basis: state.basis, p: state.p === latest ? null : state.p });
    const m = METRICS[state.m];
    const i = state.p;
    const spanText = state.basis === 'year' ? `the 13 periods to ${periodShort(i)}` : periodLong(i);
    const ours = state.basis === 'year' && !m.maa;
    const ops = data.operators.filter((o) => o.kind !== 'national');
    const gb = data.operators.find((o) => o.id === 'great_britain');
    const rows = ops.map((o) => ({
      label: o.name, value: valueFor(o, state.m, i, state.basis), href: `#/operator/${o.id}?m=${state.m}`,
      sub: KIND_LABEL[o.kind],
    })).filter((r) => r.value != null)
      .sort((a, b) => (m.worseIsUp ? a.value - b.value : b.value - a.value));
    const gbv = valueFor(gb, state.m, i, state.basis);

    const chart = chartCard({
      title: `${m.label}: ${spanText}`,
      what: `${esc(m.what)} Best at the top. The line marks the figure for Great Britain as a whole.${ours ? ' The 13-period figure here is our simple average of ORR\'s period figures.' : ''}`,
      source: m.source, period: spanText,
      data: { name: `operators-${state.m}-${state.basis}-${periodShort(i).replace(' ', '-')}`, header: ['Operator', m.label], rows: rows.map((r) => [r.label, r.value]) },
      render: (c) => barChart(c, { rows, format: m.fmt, ref: { value: gbv, label: 'GB' }, valueName: m.label, label: `${m.label} by operator, ${spanText}` }),
    });

    // Table with every measure, plus change on a year earlier.
    const cols = ['on_time', 't3', 'canc', 'lateness'];
    const tableRows = data.operators.map((o) => {
      const r = { id: o.id, name: o.name, kind: KIND_LABEL[o.kind] };
      for (const k of cols) {
        r[k] = valueFor(o, k, i, state.basis);
        const prev = valueFor(o, k, i - 13, state.basis);
        r[`${k}_ch`] = r[k] != null && prev != null ? r[k] - prev : null;
      }
      return r;
    });
    const chFmt = (k) => (v) => {
      if (v == null) return '–';
      const worse = METRICS[k].worseIsUp ? v > 0 : v < 0;
      const s = k === 'lateness' ? `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}` : fmt.pp(v).replace(' pts', '');
      return Math.abs(v) < 0.005 ? s : `<span class="${worse ? 'up-bad' : 'up-good'}">${s}<span class="sr-only"> (${worse ? 'worse' : 'better'})</span></span>`;
    };
    const columns = [
      { key: 'name', label: 'Operator', firstDir: 'asc' },
      { key: 'kind', label: 'Type', left: true, firstDir: 'asc' },
      ...cols.flatMap((k) => [
        { key: k, label: METRICS[k].short, fmt: (v) => esc(METRICS[k].fmt(v)), firstDir: METRICS[k].worseIsUp ? 'desc' : 'asc' },
        { key: `${k}_ch`, label: 'vs year before', fmt: chFmt(k), title: `Change in ${METRICS[k].short} on a year earlier`, firstDir: METRICS[k].worseIsUp ? 'desc' : 'asc' },
      ]),
    ];
    const table = sortableTable({
      columns, rows: tableRows.filter((r) => !['great_britain', 'england_and_wales', 'scotland'].includes(r.id)),
      pinned: tableRows.filter((r) => ['great_britain', 'england_and_wales', 'scotland'].includes(r.id)),
      sort: { key: state.m in Object.fromEntries(cols.map((c) => [c, 1])) ? state.m : 'on_time', dir: METRICS[state.m]?.worseIsUp ? 'desc' : 'asc' },
      href: (r) => `#/operator/${r.id}?m=${state.m}`,
      caption: `All measures by operator, ${spanText}`,
    });
    const tableCard = h(`<section class="card section"><h3>Every measure, ${esc(spanText)}</h3>
      <p class="what">"vs year before" compares with the same span a year earlier. Changes in percentages are in percentage points; lateness in minutes. Sort by any column. National totals are pinned at the top.</p></section>`);
    tableCard.appendChild(table);
    tableCard.appendChild(h(`<p class="caution">Caledonian Sleeper and Heathrow Express run few trains, and open access operators run on long routes they share with others, so treat their rankings with care.</p>`));
    holder.replaceChildren();
    mount(holder, chart, tableCard);
  }
  root._init = update;
  update();
}
