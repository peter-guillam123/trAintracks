import { load, meta, periodShort, fyLabel, fmt, esc, pctChange } from '../data.js';
import { h, chartCard, seg, select, sortableTable, mount, nextId } from '../ui.js';
import { dotMap } from '../charts.js';
import { setParams } from '../app.js';

export const BUSY = 20000; // scheduled stops in a year: about 55 a day

const SEQ = ['var(--q2)', 'var(--q3)', 'var(--q4)', 'var(--q5)', 'var(--q6)', 'var(--q7)'];
const DIV = ['var(--dn3)', 'var(--dn2)', 'var(--dn1)', 'var(--d0)', 'var(--dp1)', 'var(--dp2)', 'var(--dp3)'];

function binner(edges, colors) {
  return (v) => {
    let k = 0;
    while (k < edges.length && v >= edges[k]) k++;
    return colors[k];
  };
}

// Each map measure: value, colour bins and a key.
const MAP = {
  t3: {
    label: 'Time to 3', short: 'Time to 3 (year)', v: (s) => s.yt3,
    color: binner([70, 80, 85, 90, 95], [...SEQ].reverse()),
    key: [['under 70%', SEQ[5]], ['70–80%', SEQ[4]], ['80–85%', SEQ[3]], ['85–90%', SEQ[2]], ['90–95%', SEQ[1]], ['95% or more', SEQ[0]]],
    note: 'Darker means fewer trains within three minutes.', fmt: (v) => fmt.pct(v),
    order: (a, b) => b.v - a.v,
  },
  cx: {
    label: 'Cancellations', short: 'Cancelled (year)', v: (s) => s.ycx,
    color: binner([1, 2, 3, 5, 8], SEQ),
    key: [['under 1%', SEQ[0]], ['1–2%', SEQ[1]], ['2–3%', SEQ[2]], ['3–5%', SEQ[3]], ['5–8%', SEQ[4]], ['8% or more', SEQ[5]]],
    note: 'Darker means more stops cancelled.', fmt: (v) => fmt.pct(v, 1),
    order: (a, b) => a.v - b.v,
  },
  t3_change: {
    label: 'Change in Time to 3', short: 'Change in Time to 3', v: (s) => (s.yt3 != null && s.pt3 != null ? s.yt3 - s.pt3 : null),
    color: binner([-5, -2, -0.5, 0.5, 2, 5], DIV),
    key: [['down 5+ pts', DIV[0]], ['down 2–5', DIV[1]], ['down 0.5–2', DIV[2]], ['little change', DIV[3]], ['up 0.5–2', DIV[4]], ['up 2–5', DIV[5]], ['up 5+ pts', DIV[6]]],
    note: 'Latest 13 periods against the 13 before. Red is worse, blue is better.', fmt: (v) => fmt.pp(v),
    order: (a, b) => Math.abs(a.v) - Math.abs(b.v),
  },
  usage: {
    label: 'Entries and exits', short: 'Footfall', v: (s) => (s.u ? s.u[s.u.length - 1] : null),
    color: binner([1e4, 1e5, 1e6, 1e7], [SEQ[0], SEQ[2], SEQ[3], SEQ[4], SEQ[5]]),
    key: [['under 10k', SEQ[0]], ['10k–100k', SEQ[2]], ['100k–1m', SEQ[3]], ['1m–10m', SEQ[4]], ['10m or more', SEQ[5]]],
    note: 'Latest financial year. Darker and bigger means busier.', fmt: (v) => fmt.big(v),
    order: (a, b) => a.v - b.v, size: true,
  },
  usage_change: {
    label: 'Change in entries and exits', short: 'Footfall change', v: (s) => (s.u ? pctChange(s.u[s.u.length - 1], s.u[s.u.length - 2]) : null),
    color: binner([-15, -5, -1, 1, 5, 15], DIV),
    key: [['down 15%+', DIV[0]], ['down 5–15%', DIV[1]], ['down 1–5%', DIV[2]], ['about the same', DIV[3]], ['up 1–5%', DIV[4]], ['up 5–15%', DIV[5]], ['up 15%+', DIV[6]]],
    note: 'Latest year against the year before.', fmt: (v) => fmt.change(v),
    order: (a, b) => Math.abs(a.v) - Math.abs(b.v),
  },
  usage_vs_2018: {
    label: 'Entries and exits against 2018-19', short: 'vs 2018-19', v: null,
    color: binner([-40, -20, -5, 5, 20, 40], DIV),
    key: [['down 40%+', DIV[0]], ['down 20–40%', DIV[1]], ['down 5–20%', DIV[2]], ['about the same', DIV[3]], ['up 5–20%', DIV[4]], ['up 20–40%', DIV[5]], ['up 40%+', DIV[6]]],
    note: 'Latest year against April 2018 to March 2019, the last full year before Covid.', fmt: (v) => fmt.change(v),
    order: (a, b) => Math.abs(a.v) - Math.abs(b.v),
  },
};

export default async function stations(root, { params }) {
  const data = await load('stations.json');
  const years = data.usage_years;
  const i2018 = years.indexOf(2018);
  MAP.usage_vs_2018.v = (s) => (s.u && i2018 >= 0 ? pctChange(s.u[s.u.length - 1], s.u[i2018]) : null);
  const lastYear = years[years.length - 1];

  const sortParam = params.get('sort');
  const state = {
    metric: MAP[params.get('map')] ? params.get('map') : (MAP[sortParam] ? sortParam : 't3'),
    region: params.get('region') || '',
    busy: params.get('busy') !== 'all',
    q: params.get('q') || '',
    sort: sortParam || 't3',
    dir: params.get('dir') || null,
  };
  if (state.metric === 'cx' && !params.get('map')) state.metric = 'cx';

  const regions = [...new Set(data.stations.map((s) => s.r).filter(Boolean))].sort();
  root.appendChild(h(`<div>
    <h1>Stations</h1>
    <p class="lede">Punctuality and cancellations at all ${data.stations.length.toLocaleString('en-GB')} stations in ORR's figures, plus how many people use each one. Punctuality runs to ${esc(periodShort(data.end))}; footfall to the year ending March ${lastYear + 1}. Select a station for its history and the operators that call there.</p>
  </div>`));

  // ---- find a station (searches every station, whatever the filters)
  const searchId = nextId('q');
  const finder = h(`<section class="finder card" aria-labelledby="${searchId}-l">
    <label id="${searchId}-l" for="${searchId}" class="finder-label">Find a station</label>
    <input type="search" id="${searchId}" placeholder="Type a name or three-letter code, such as Leeds or LDS" value="${esc(state.q)}" autocomplete="off" aria-describedby="${searchId}-n">
    <p class="finder-note" id="${searchId}-n" aria-live="polite">Searches all ${data.stations.length.toLocaleString('en-GB')} stations. The map zooms to the ones that match.</p>
    <ul class="finder-results"></ul>
  </section>`);
  const input = finder.querySelector('input');
  const note = finder.querySelector('.finder-note');
  const results = finder.querySelector('.finder-results');
  root.appendChild(finder);

  const norm = (x) => x.toLowerCase().replace(/[’'.]/g, '').replace(/[-&]/g, ' ').replace(/\s+/g, ' ').trim();
  const weight = (s) => (s.u ? s.u[s.u.length - 1] || 0 : 0);
  function matches(q) {
    const nq = norm(q);
    if (!nq) return [];
    const scored = [];
    for (const s of data.stations) {
      const n = norm(s.n);
      const code = (s.c || '').toLowerCase();
      let rank = null;
      if (n === nq || code === nq) rank = 0;
      else if (n.startsWith(nq)) rank = 1;
      else if (n.split(' ').some((w) => w.startsWith(nq))) rank = 2;
      else if (n.includes(nq)) rank = 3;
      if (rank != null) scored.push([rank, -weight(s), s]);
    }
    return scored.sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
  }

  const controls = h('<div class="controls"></div>');
  controls.append(
    seg('Map and table show', Object.entries(MAP).map(([k, m]) => [k, m.short]), state.metric, (v) => {
      state.metric = v;
      state.sort = v;
      state.dir = null;
      update();
    }),
    select('Region', [['', 'All of Great Britain'], ...regions.map((r) => [r, r])], state.region, (v) => { state.region = v; update(); }),
    seg('Stations', [['busy', 'Busy only'], ['all', 'All']], state.busy ? 'busy' : 'all', (v) => { state.busy = v === 'busy'; update(); }),
  );
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { state.q = input.value.trim(); update(); }, 220);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const m = matches(input.value.trim());
    if (m.length && (m.length === 1 || norm(m[0].n) === norm(input.value) || (m[0].c || '').toLowerCase() === input.value.trim().toLowerCase())) {
      location.hash = `#/station/${m[0].id}`;
    }
  });
  root.appendChild(controls);
  root.appendChild(h(`<p class="note" style="color:var(--ink-2);font-size:.9rem">"Busy only" keeps stations with at least ${BUSY.toLocaleString('en-GB')} scheduled stops a year (about 55 a day), where the percentages are steadier. Year figures are our averages of ORR's latest 13 periods, weighted by scheduled stops.</p>`));

  const holder = h('<div class="map-wrap"></div>');
  root.appendChild(holder);
  let mapCard, tableCard, table;
  const mapView = {}; // zoom and position, kept while you change measure
  let lastFocus = null;
  const MAX_HIGHLIGHT = 60;

  function filtered() {
    if (state.q) return matches(state.q);
    return data.stations.filter((s) => (!state.region || s.r === state.region)
      && (!state.busy || (s.yss != null && s.yss >= BUSY)));
  }

  function rowOf(s) {
    const latestU = s.u ? s.u[s.u.length - 1] : null;
    return {
      id: s.id, name: s.n, code: s.c || '', region: s.r || '',
      t3: s.yt3 ?? null, t3_change: MAP.t3_change.v(s), cx: s.ycx ?? null,
      usage: latestU, usage_change: MAP.usage_change.v(s), usage_vs_2018: MAP.usage_vs_2018.v(s),
    };
  }

  function update() {
    setParams({
      map: state.metric === 't3' ? null : state.metric, region: state.region || null, busy: state.busy ? null : 'all',
      q: state.q || null, sort: state.sort === 't3' ? null : state.sort, dir: state.dir,
    });
    const m = MAP[state.metric];
    const list = filtered();
    const found = state.q ? list : [];
    const hl = new Set(found.length <= MAX_HIGHLIGHT ? found.map((s) => s.id) : []);

    // search feedback and quick links
    if (!state.q) {
      note.textContent = `Searches all ${data.stations.length.toLocaleString('en-GB')} stations. The map zooms to the ones that match.`;
      results.replaceChildren();
    } else {
      note.textContent = !found.length ? `No station matches "${state.q}". Try part of the name.`
        : `${found.length.toLocaleString('en-GB')} station${found.length === 1 ? ' matches' : 's match'}${hl.size ? `. The map has zoomed to ${found.length === 1 ? 'it' : 'them'}` : '. Type more to narrow it down'}. Press Enter to open the top match.`;
      results.innerHTML = found.slice(0, 8).map((s) => `<li><a href="#/station/${s.id}">${esc(s.n)}${s.c ? ` <span>${esc(s.c)}</span>` : ''}</a></li>`).join('');
    }

    // where the map should look
    const focus = `${state.q}|${state.region}`;
    let fit = null;
    if (focus !== lastFocus) {
      mapView.fitted = false;
      if (hl.size) fit = 'highlight';
      else if (state.region) fit = 'points';
      else if (lastFocus !== null) Object.assign(mapView, { k: 1, tx: 0, ty: 0 });
      lastFocus = focus;
    }

    const base = data.stations.filter((s) => (!state.region || s.r === state.region) && (!state.busy || (s.yss != null && s.yss >= BUSY)));
    const shown = new Set(base.map((s) => s.id));
    const mapStations = base.concat(found.filter((s) => !shown.has(s.id)));
    const pts = mapStations.map((s) => {
      const v = m.v(s);
      let r = 1;
      if (m.size && v) r = Math.max(0.7, Math.min(3.2, 0.5 + Math.log10(v) / 2.6));
      return { x: s.x, y: s.y, v, id: s.id, label: s.n, r, s, weight: weight(s) };
    });
    mapCard = chartCard({
      title: `${m.label}${state.region ? `, ${state.region}` : ''}`,
      what: `${esc(m.note)} Grey dots have no figure. Hover for a station, or select it to open its page.`,
      scale: `<div class="scale" aria-hidden="true">${m.key.map(([t2, c]) => `<span><span class="ramp"><span style="background:${c}"></span></span> ${esc(t2)}</span>`).join('')}</div>`,
      source: state.metric.startsWith('usage') ? 'usage' : 'stations',
      period: state.metric.startsWith('usage') ? `${fyLabel(lastYear)}` : `13 periods to ${periodShort(data.end)}`,
      render: (c) => {
        c.classList.add('dotmap');
        dotMap(c, {
          points: pts, color: m.color, order: m.order, highlight: hl, view: mapView, fit,
          label: `Map of ${pts.length} stations coloured by ${m.label}. The same figures are in the table.`,
          tipHtml: (p) => `<div class="t-head">${esc(p.label)}</div><div class="t-row"><span>${esc(m.label)}</span><b>${esc(p.v == null ? 'no figure' : m.fmt(p.v))}</b></div>${p.s.r ? `<div class="t-row"><span>${esc(p.s.r)}</span></div>` : ''}`,
          onPick: (p) => { location.hash = `#/station/${p.id}`; },
        });
      },
    });
    const cols = [
      { key: 'name', label: 'Station', firstDir: 'asc' },
      { key: 'region', label: 'Region', left: true, firstDir: 'asc' },
      { key: 't3', label: 'Time to 3', fmt: (v) => fmt.pct(v), firstDir: 'asc' },
      { key: 't3_change', label: 'change (pts)', fmt: (v) => (v == null ? '–' : `<span class="${v < -0.5 ? 'up-bad' : v > 0.5 ? 'up-good' : ''}">${fmt.pp(v).replace(' pts', '')}</span>`), firstDir: 'asc' },
      { key: 'cx', label: 'Cancelled', fmt: (v) => fmt.pct(v, 1), firstDir: 'desc' },
      { key: 'usage', label: `Entries and exits ${fyLabel(lastYear)}`, fmt: (v) => fmt.big(v), firstDir: 'desc' },
      { key: 'usage_change', label: 'change', fmt: (v) => fmt.change(v), firstDir: 'desc' },
      { key: 'usage_vs_2018', label: 'vs 2018-19', fmt: (v) => fmt.change(v), firstDir: 'asc' },
    ];
    const col = cols.find((c) => c.key === state.sort) || cols[2];
    table = sortableTable({
      columns: cols, rows: list.map(rowOf), limit: 25,
      // while searching, keep best matches first until a column is chosen
      sort: state.q && !state.dir ? {} : { key: col.key, dir: state.dir || col.firstDir || 'desc' },
      href: (r) => `#/station/${r.id}`,
      caption: 'Stations',
      onSort: (s) => { state.sort = s.key; state.dir = s.dir; setParams({ sort: s.key, dir: s.dir }); },
    });
    tableCard = h(`<section class="card"><h3>${list.length.toLocaleString('en-GB')} station${list.length === 1 ? '' : 's'}${state.q ? ` matching "${esc(state.q)}" (filters set aside while searching)` : ''}</h3>
      <p class="what">Sort by any column. Time to 3 and cancellations are for the 13 periods to ${esc(periodShort(data.end))}; "change" compares with the 13 before. Footfall is ORR's estimate of entries and exits.</p></section>`);
    tableCard.appendChild(table);
    const dl = h('<p class="more"><button class="btn" type="button">Download these stations as CSV</button></p>');
    dl.querySelector('button').addEventListener('click', async () => {
      const { toCSV, download } = await import('../ui.js');
      const rows = list.map(rowOf);
      download('stations.csv', toCSV(['Station', 'Code', 'Region', `Time to 3 % (13 periods to ${periodShort(data.end)})`, 'Change on year before (pts)', 'Cancelled %', `Entries and exits ${fyLabel(lastYear)}`, 'Change on year before %', `Change on 2018-19 %`],
        rows.map((r) => [r.name, r.code, r.region, r.t3, r.t3_change != null ? +r.t3_change.toFixed(1) : null, r.cx, r.usage, r.usage_change != null ? +r.usage_change.toFixed(1) : null, r.usage_vs_2018 != null ? +r.usage_vs_2018.toFixed(1) : null])));
    });
    tableCard.appendChild(dl);
    holder.replaceChildren();
    mount(holder, mapCard, tableCard);
  }
  update();
}
