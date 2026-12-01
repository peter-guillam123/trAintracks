import { load, meta, periodShort, periodEnd, fyLabel, fmt, esc, pctChange } from '../data.js';
import { h, chartCard, sortableTable, mount } from '../ui.js';
import { lineChart } from '../charts.js';

const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s7)'];

export default async function station(root, { arg }) {
  const index = await load('stations.json');
  const st = index.stations.find((s) => s.id === arg);
  if (!st) {
    root.appendChild(h('<div><h1>Station not found</h1><p><a href="#/stations">Back to all stations</a></p></div>'));
    return;
  }
  const hasPerf = st.yt3 != null || st.yss != null;
  let detail = null;
  try { detail = await load(`station/${st.id}.json`); } catch { detail = null; }

  const years = index.usage_years;
  const u = st.u || [];
  const latestU = u.length ? u[u.length - 1] : null;
  const i2018 = years.indexOf(2018);
  const d = st.d || {};
  const ticketsTotal = (d.full || 0) + (d.reduced || 0) + (d.season || 0);

  root.appendChild(h(`<div>
    <p class="crumbs"><a href="#/stations">Stations</a></p>
    <h1>${esc(st.n)}${st.c ? ` <span style="color:var(--ink-2);font-weight:500">(${esc(st.c)})</span>` : ''}</h1>
    <p class="lede">${[st.la, st.r].filter(Boolean).map(esc).join(', ')}${d.owner ? `. Run by ${esc(d.owner)}` : ''}.</p>
  </div>`));

  const facts = [];
  if (st.yt3 != null) facts.push(['Time to 3, latest 13 periods', `${fmt.pct(st.yt3)}${st.pt3 != null ? ` (${fmt.pp(st.yt3 - st.pt3)} on the year before)` : ''}`]);
  if (st.ycx != null) facts.push(['Cancelled, latest 13 periods', `${fmt.pct(st.ycx, 1)}${st.pcx != null ? ` (${fmt.pp(st.ycx - st.pcx)})` : ''}`]);
  if (st.yss != null) facts.push(['Scheduled stops, latest 13 periods', fmt.num(st.yss)]);
  if (latestU != null) facts.push([`Entries and exits, ${fyLabel(years[years.length - 1])}`, `${fmt.big(latestU)}${d.rank ? ` (ranked ${fmt.num(d.rank)} in Great Britain)` : ''}`]);
  if (u.length > 1 && u[u.length - 2] != null) facts.push(['Change on the year before', fmt.change(pctChange(latestU, u[u.length - 2]), 1)]);
  if (i2018 >= 0 && u[i2018]) facts.push(['Against 2018-19', fmt.change(pctChange(latestU, u[i2018]))]);
  if (ticketsTotal) facts.push(['Season-ticket journeys', fmt.pct((d.season / ticketsTotal) * 100, 0)]);
  if (d.interchanges) facts.push(['People changing trains here', fmt.big(d.interchanges)]);
  root.appendChild(h(`<dl class="facts">${facts.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`));
  if (hasPerf && st.yss != null && st.yss < 20000) {
    root.appendChild(h('<p class="caution">This station has fewer than 20,000 scheduled stops a year, so a few bad days can move its percentages a lot.</p>'));
  }

  const grid = h('<div class="grid two section"></div>');
  mount(root, grid);
  const start = index.start;
  if (detail) {
    const xs = detail.t3.map((_, k) => start + k);
    grid.appendChild(chartCard({
      title: 'Trains within three minutes, by period',
      what: 'Share of recorded stops at this station less than three minutes late.',
      source: 'stations', period: `${periodShort(start)} to ${periodShort(index.end)}`,
      data: { name: `${st.id}-punctuality`, header: ['Period', 'Period ends', 'Time to 3 %', 'Cancelled %', 'Scheduled stops'],
        rows: xs.map((x, k) => [periodShort(x), periodEnd(x, false), detail.t3[k], detail.cx[k], detail.ss[k]]) },
      render: (c) => lineChart(c, {
        xType: 'period', yFormat: (v) => `${Math.round(v)}%`,
        series: [{ name: 'Time to 3', color: 'var(--s1)', points: xs.map((x, k) => ({ x, y: detail.t3[k] })) }],
      }),
    }));
    grid.appendChild(chartCard({
      title: 'Stops cancelled, by period',
      what: 'Share of scheduled stops at this station that did not happen.',
      source: 'stations', period: `${periodShort(start)} to ${periodShort(index.end)}`,
      data: { name: `${st.id}-cancellations`, header: ['Period', 'Cancelled %'], rows: xs.map((x, k) => [periodShort(x), detail.cx[k]]) },
      render: (c) => lineChart(c, {
        xType: 'period', zero: true, yFormat: (v) => `${Math.round(v * 10) / 10}%`,
        series: [{ name: 'Cancelled', color: 'var(--s2)', points: xs.map((x, k) => ({ x, y: detail.cx[k] })) }],
      }),
    }));

    // By operator
    const ops = Object.entries(detail.ops || {}).map(([name, s]) => {
      const n = s.ss.length;
      let w = 0, t3 = 0, cx = 0, ok = true;
      for (let k = n - 13; k < n; k++) {
        if (k < 0 || s.ss[k] == null || s.t3[k] == null) { ok = false; continue; }
        w += s.ss[k]; t3 += s.t3[k] * s.ss[k]; cx += (s.cx[k] || 0) * s.ss[k];
      }
      return { name, s, stops: w || null, t3: w ? t3 / w : null, cx: w ? cx / w : null, partial: !ok };
    }).filter((o) => o.stops).sort((a, b) => (b.stops || 0) - (a.stops || 0));
    if (ops.length > 1) {
      const top = ops.slice(0, 4);
      grid.appendChild(chartCard({
        title: 'Trains within three minutes, by operator',
        what: `The ${top.length === ops.length ? '' : `${top.length} busiest `}operators calling here, period by period.`,
        legend: top.map((o, k) => ({ name: o.name, color: COLORS[k] })),
        source: 'stations', period: `${periodShort(start)} to ${periodShort(index.end)}`,
        data: { name: `${st.id}-by-operator`, header: ['Period', ...top.map((o) => `${o.name} Time to 3 %`)],
          rows: xs.map((x, k) => [periodShort(x), ...top.map((o) => o.s.t3[k])]) },
        render: (c) => lineChart(c, {
          xType: 'period', yFormat: (v) => `${Math.round(v)}%`,
          series: top.map((o, k) => ({ name: o.name, color: COLORS[k], points: xs.map((x, j) => ({ x, y: o.s.t3[j] })) })),
        }),
      }));
    }
    if (ops.length) {
      const card = h(`<section class="card"><h3>Operators calling here, latest 13 periods</h3>
        <p class="what">Our averages of ORR's period figures (table 3130b), weighted by scheduled stops.</p></section>`);
      card.appendChild(sortableTable({
        columns: [
          { key: 'name', label: 'Operator', firstDir: 'asc' },
          { key: 'stops', label: 'Scheduled stops', fmt: (v) => fmt.num(v) },
          { key: 't3', label: 'Time to 3', fmt: (v) => fmt.pct(v), firstDir: 'asc' },
          { key: 'cx', label: 'Cancelled', fmt: (v) => fmt.pct(v, 1) },
        ],
        rows: ops, sort: { key: 'stops', dir: 'desc' }, caption: 'Operators calling at this station',
      }));
      grid.appendChild(card);
    }
  } else if (!hasPerf) {
    grid.appendChild(h('<p class="empty">ORR has no punctuality figures for this station. It may have closed, or have no regular services.</p>'));
  }

  // Footfall history
  if (u.some((v) => v != null)) {
    const breaks = index.usage_breaks || [];
    root.appendChild(h('<div class="section"></div>'));
    const card = chartCard({
      title: 'Entries and exits each year',
      what: 'ORR\'s estimates, built from ticket sales, for each year April to March.',
      source: 'usage', period: `${fyLabel(years[0])} to ${fyLabel(years[years.length - 1])}`,
      caution: breaks.length ? `ORR marks a break in the series in ${breaks.map(fyLabel).join(', ')}, when its method changed. Take care comparing across it.` : null,
      data: { name: `${st.id}-footfall`, header: ['Year', 'Entries and exits'], rows: years.map((y, k) => [fyLabel(y), u[k]]) },
      render: (c) => lineChart(c, {
        xType: 'year', zero: true, yFormat: (v) => fmt.big(v),
        series: [{ name: 'Entries and exits', color: 'var(--s1)', points: years.map((y, k) => ({ x: y, y: u[k] })) }],
        annotations: [{ x: 2020, label: 'Covid' }, ...breaks.map((b) => ({ x: b, label: 'Method change' }))],
        tipTitle: (x) => `${fyLabel(x)} (April ${x} to March ${x + 1})`,
      }),
    });
    mount(root.lastChild, card);
  }
}

export { meta };
