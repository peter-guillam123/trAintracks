import { load, at, points, periodLong, periodEnd, periodShort, fmt, esc, meta } from '../data.js';
import { h, chartCard, delta, mount } from '../ui.js';
import { TABLES } from '../sources.js';
import { lineChart, sparkline } from '../charts.js';
import { METRICS, yearSeries } from '../metrics.js';

const KIND = {
  record: 'Record', worse: 'Getting worse', better: 'Getting better', blame: 'Who caused it',
  network: 'Network Rail', station: 'Stations', usage: 'Passenger numbers',
};

// Table numbers mentioned in a flag's "where to find it" note, e.g. 3124 or 3182b.
function tablesIn(text) {
  return [...new Set([...(text || '').matchAll(/table (\d{4}[a-c]?)/g)].map((m) => m[1]))].filter((id) => TABLES[id]);
}

export default async function overview(root) {
  const [ops, leads] = await Promise.all([load('operators.json'), load('leads.json')]);
  const gb = ops.operators.find((o) => o.id === 'great_britain');
  const n = meta().latest_period;

  root.appendChild(h(`<div>
    <h1>What the rail figures show</h1>
    <p class="lede">Official figures from the Office of Rail and Road (ORR), arranged to help spot stories. Start with the flags below, then use the tabs to dig into operators, causes of delay, Network Rail routes and stations.</p>
  </div>`));

  // ---- headline tiles
  const tiles = h('<div class="grid tiles" role="list"></div>');
  for (const key of ['on_time', 't3', 'canc', 'lateness']) {
    const m = METRICS[key];
    const s = gb.m[key];
    const now = at(s, n), ago = at(s, n - 13);
    const ys = yearSeries(gb, key);
    const yv = at(ys, n);
    const spark = [];
    for (let i = n - 38; i <= n; i++) spark.push(at(s, i));
    tiles.appendChild(h(`<div class="card tile" role="listitem">
      <span class="label">${esc(m.label)}, Great Britain</span>
      <span class="value">${esc(m.fmt(now))}</span>
      <span class="delta">${delta(now != null && ago != null ? now - ago : null, { worseIsUp: m.worseIsUp, fmt: key === 'lateness' ? (v) => `${Math.abs(v).toFixed(2)} min` : (v) => `${Math.abs(v).toFixed(1)} pts` })} on the same period last year (${esc(m.fmt(ago))})</span>
      ${sparkline(spark, { color: 'var(--s1)' })}
      <span class="sub">Last three years, period by period. ${yv != null ? `13-period average: ${esc(m.fmt(yv))}.` : ''}</span>
      <a href="#/operator/great_britain?m=${key}" class="sub">See the full chart</a>
    </div>`));
  }
  root.appendChild(h(`<section class="section" aria-labelledby="hl"><h2 id="hl">The national picture: ${esc(periodShort(n))}</h2>
    <p class="note">Arrows compare with the same period a year earlier, because performance swings with the seasons.</p></section>`));
  root.lastChild.appendChild(tiles);

  // ---- leads
  const sec = h(`<section class="section" aria-labelledby="ld">
    <h2 id="ld">Worth a look</h2>
    <p class="note">Flags the dashboard raises automatically from the latest figures: records, big swings since last year, and outliers. They are starting points, not findings. Follow the link to check the chart and read the notes on the data before using one.</p>
    <div class="chips" role="group" aria-label="Filter flags"></div>
    <ol class="leads"></ol>
  </section>`);
  const chips = sec.querySelector('.chips');
  const list = sec.querySelector('.leads');
  const kinds = [...new Set(leads.leads.map((l) => l.kind))];
  let filter = 'all';
  let showAll = false;
  const moreBtn = h('<p class="more"><button class="btn" type="button"></button></p>');
  moreBtn.querySelector('button').addEventListener('click', () => { showAll = !showAll; drawLeads(); });
  const drawLeads = () => {
    const matching = leads.leads.filter((l) => filter === 'all' || l.kind === filter);
    let shown = showAll ? matching : matching.slice(0, 8);
    if (!showAll && filter === 'all') {
      // Always show at least two improvements when there are any.
      const better = matching.filter((l) => l.kind === 'better');
      const have = shown.filter((l) => l.kind === 'better').length;
      const extra = better.filter((l) => !shown.includes(l)).slice(0, Math.max(0, 2 - have));
      if (extra.length) {
        const keep = shown.filter((l) => l.kind === 'better');
        const rest = shown.filter((l) => l.kind !== 'better').slice(0, 8 - keep.length - extra.length);
        shown = [...rest, ...keep, ...extra].sort((a, b) => b.score - a.score);
      }
    }
    moreBtn.hidden = matching.length <= 8;
    moreBtn.querySelector('button').textContent = showAll ? 'Show fewer' : `Show all ${matching.length} flags`;
    list.innerHTML = shown.map((l) => `<li class="lead">
      <span class="tag">${esc(KIND[l.kind] || l.kind)}</span>
      <h3>${esc(l.title)}</h3>
      <p>${esc(l.body)}</p>
      <div class="links">
        <a class="go" href="${esc(l.link)}">Check the chart <span aria-hidden="true">→</span></a>
        ${tablesIn(l.where).map((id) => `<a class="go" href="${TABLES[id][1]}" target="_blank" rel="noopener">ORR table ${id} <span class="sr-only">(opens ORR's site)</span><span aria-hidden="true">↗</span></a>`).join('')}
      </div>
      ${l.where ? `<p class="where"><strong>Find it in ORR's data:</strong> ${esc(l.where)}</p>` : ''}
    </li>`).join('') || '<li class="empty">No flags of this kind this period.</li>';
  };
  for (const k of ['all', ...kinds]) {
    const b = h(`<button class="btn" type="button" aria-pressed="${k === 'all'}">${esc(k === 'all' ? `All (${leads.leads.length})` : `${KIND[k] || k} (${leads.leads.filter((l) => l.kind === k).length})`)}</button>`);
    b.addEventListener('click', () => {
      filter = k;
      showAll = false;
      chips.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      drawLeads();
    });
    chips.appendChild(b);
  }
  sec.appendChild(moreBtn);
  drawLeads();
  root.appendChild(sec);

  // ---- long-run national charts
  const grid = h('<div class="grid two section"></div>');
  const ot = gb.m.on_time, otm = gb.m.on_time_maa;
  const from = ot.s;
  grid.appendChild(chartCard({
    title: 'On Time, Great Britain',
    what: 'Share of station stops reached early or less than a minute late. The thin line is each period; the thick line is the 13-period average, which irons out the seasons.',
    legend: [{ name: 'Each period', color: 'var(--muted-line)' }, { name: '13-period average', color: 'var(--s1)' }],
    source: 'punctuality', period: `${periodShort(from)} to ${periodShort(n)}`,
    data: {
      name: 'gb-on-time', header: ['Period', 'Period ends', 'On Time %', '13-period average %'],
      rows: points(ot).map((p) => [periodShort(p.x), periodEnd(p.x, false), p.y, at(otm, p.x)]),
    },
    render: (c) => lineChart(c, {
      xType: 'period', yFormat: (v) => `${Math.round(v * 10) / 10}%`,
      series: [
        { name: 'Each period', color: 'var(--muted-line)', width: 1.4, points: points(ot), muted: true },
        { name: '13-period average', color: 'var(--s1)', width: 2.4, points: points(otm) },
      ],
      annotations: [{ x: 130, label: 'Covid' }],
    }),
  }));
  const cc = gb.m.canc, ccm = gb.m.canc_maa;
  grid.appendChild(chartCard({
    title: 'Cancellations, Great Britain',
    what: 'Share of planned trains cancelled, with part cancellations counted as half.',
    legend: [{ name: 'Each period', color: 'var(--muted-line)' }, { name: '13-period average', color: 'var(--s2)' }],
    source: 'cancellations', period: `${periodShort(cc.s)} to ${periodShort(n)}`,
    data: {
      name: 'gb-cancellations', header: ['Period', 'Period ends', 'Cancelled %', '13-period average %'],
      rows: points(cc).map((p) => [periodShort(p.x), periodEnd(p.x, false), p.y, at(ccm, p.x)]),
    },
    render: (c) => lineChart(c, {
      xType: 'period', zero: true, yFormat: (v) => `${Math.round(v * 100) / 100}%`,
      series: [
        { name: 'Each period', color: 'var(--muted-line)', width: 1.4, points: points(cc), muted: true },
        { name: '13-period average', color: 'var(--s2)', width: 2.4, points: points(ccm) },
      ],
    }),
  }));
  root.appendChild(grid);
}

export { mount };
