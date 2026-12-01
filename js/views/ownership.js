import { load, at, meta, periodShort, periodEnd, fmt, esc } from '../data.js';
import { h, chartCard, seg, select, sortableTable, mount } from '../ui.js';
import { lineChart, barChart, showTip, hideTip } from '../charts.js';
import { setParams } from '../app.js';
import { OWNER, isPublic, MEASURES, allChanges, changesFor, ownerAt, ownerOnDate, opAt, restAt, avg, beforeAfter, verdict } from '../ownership.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const monthYear = (iso) => { const [y, m] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const VERDICT_COLOR = { better: 'var(--dp2)', worse: 'var(--dn2)', same: 'var(--muted-line)' };

export default async function ownership(root, { params }) {
  const [data, reg] = await Promise.all([load('operators.json'), load('reference/ownership.json')]);
  const latest = meta().latest_period;
  const today = new Date().toISOString().slice(0, 10);
  const byId = Object.fromEntries(data.operators.map((o) => [o.id, o]));
  const gb = byId.great_britain;
  const contracted = data.operators.filter((o) => o.kind === 'contracted');
  const inScopeNote = Object.fromEntries(reg.not_in_scope.flatMap((n) => n.operators.map((id) => [id, n.note])));

  // Every move into public hands that falls inside ORR's figures.
  const handovers = allChanges(reg).filter((c) => isPublic(c.to))
    .map((c) => ({ ...c, op: byId[c.operator], period: changesFor(reg, c.operator).find((x) => x.date === c.date).period }))
    .filter((c) => c.op && c.period != null)
    .sort((a, b) => a.date.localeCompare(b.date));

  const state = {
    m: MEASURES[params.get('m')] ? params.get('m') : 'on_time',
    op: byId[params.get('op')] ? params.get('op') : 'southeastern',
  };

  root.appendChild(h(`<div>
    <h1>Public ownership</h1>
    <p class="lede">When each train company passed into public hands, and whether its punctuality and cancellations changed afterwards compared with the rest of the network. Since 2018 the UK, Scottish and Welsh governments have taken over ${handovers.length} operators; the rest of the DfT's contracts are due to follow by the end of 2027.</p>
    <div class="caution"><strong>What this can and can't tell you.</strong> It shows what changed after each handover, not why. New owners often arrived alongside new timetables, new trains, strikes or Covid. To strip out things that hit everyone, each operator is compared with the rest of the network over the same months, using the year before and the year after the handover so the seasons balance out. All the comparisons are our calculations from ORR's figures.</div>
  </div>`));

  // ---------- timeline ----------
  const T0 = '2014-04-01', T1 = '2027-12-31';
  const pos = (iso) => Math.max(0, Math.min(100, ((Date.parse(iso) - Date.parse(T0)) / (Date.parse(T1) - Date.parse(T0))) * 100));
  const scheduled = Object.fromEntries(reg.scheduled.filter((s) => s.date > today).map((s) => [s.operator, s]));
  const firstPublic = (id) => (handovers.find((c) => c.operator === id) || {}).date || (scheduled[id] ? `9${scheduled[id].date}` : '99');
  const rows = [...contracted].sort((a, b) => firstPublic(a.id).localeCompare(firstPublic(b.id)) || a.name.localeCompare(b.name));
  const years = [];
  for (let y = 2015; y <= 2027; y++) years.push(y);
  const tl = h(`<section class="card section" aria-labelledby="tl-h">
    <h3 id="tl-h">Who has run each service since 2014</h3>
    <p class="what">Each bar runs from April 2014, when ORR's punctuality figures start, to the end of 2027. Select an operator to see its figures below.</p>
    <ul class="legend">
      ${['dft', 'scotland', 'wales', 'private'].map((k) => `<li><span class="key box" style="background:${OWNER[k].color}"></span>${OWNER[k].label}</li>`).join('')}
      <li><span class="key box tl-due-key"></span>Transfer announced</li>
    </ul>
    <div class="tl">
      <div class="tl-head" aria-hidden="true"><span></span><div class="tl-axis">${years.map((y) => `<span class="${y % 5 ? 'minor' : ''}" style="left:${pos(`${y}-01-01`)}%">${y}</span>`).join('')}</div></div>
      <ol class="tl-rows"></ol>
    </div>
  </section>`);
  const list = tl.querySelector('.tl-rows');
  for (const o of rows) {
    const ch = changesFor(reg, o.id);
    const segs = [];
    let from = T0, owner = reg.start[o.id] || 'private';
    for (const c of ch) { segs.push([from, c.date, owner]); from = c.date; owner = c.to; }
    const due = scheduled[o.id];
    if (due) { segs.push([from, due.date, owner]); segs.push([due.date, T1, 'due']); } else segs.push([from, T1, owner]);
    const summary = ch.length
      ? ch.map((c) => `${OWNER[c.to].label} from ${day(c.date)}`).join('; ')
      : (due ? `Private; transfer to the UK government announced for ${day(due.date)}` : 'Private throughout');
    const li = h(`<li class="tl-row${o.id === state.op ? ' sel' : ''}">
      <a class="tl-name" href="#/ownership?op=${o.id}&m=${state.m}" data-op="${o.id}">${esc(o.name)}${inScopeNote[o.id] ? '<sup aria-hidden="true">*</sup>' : ''}</a>
      <div class="tl-track" aria-hidden="true">
        ${segs.map(([a, b, w]) => `<span class="tl-seg ${w === 'due' ? 'due' : ''}" data-tip="${esc(w === 'due' ? `Due to pass to the UK government on ${day(a)}` : `${OWNER[w].label}: ${day(a) === day(T0) ? 'from before April 2014' : `from ${day(a)}`}`)}" style="left:${pos(a)}%;width:${Math.max(0.3, pos(b) - pos(a))}%;${w === 'due' ? '' : `background:${OWNER[w].color}`}"></span>`).join('')}
        <span class="tl-today" style="left:${pos(today)}%"></span>
      </div>
      <span class="sr-only">${esc(summary)}</span>
    </li>`);
    li.querySelectorAll('.tl-seg').forEach((s) => {
      s.addEventListener('pointermove', (e) => showTip(`<div class="t-head">${esc(o.name)}</div>${esc(s.dataset.tip)}`, e.clientX, e.clientY));
      s.addEventListener('pointerleave', hideTip);
    });
    list.appendChild(li);
  }
  tl.appendChild(h(`<p class="map-hint">The thin line marks today. <sup>*</sup>${esc('London Overground, the Elizabeth line and Merseyrail run under contracts to local transport bodies but are operated by private companies, so they count as private here. Open access operators such as Grand Central, Hull Trains and Lumo are left out.')}</p>`));
  root.appendChild(tl);

  // ---------- measure picker ----------
  const controls = h('<div class="controls"></div>');
  controls.append(seg('Compare', Object.entries(MEASURES).map(([k, m]) => [k, m.label]), state.m, (v) => { state.m = v; update(); }));
  root.appendChild(controls);
  const holder = h('<div></div>');
  root.appendChild(holder);

  // ---------- register with sources ----------
  const regCard = h(`<section class="card section" aria-labelledby="reg-h">
    <h3 id="reg-h">Handover dates and where they come from</h3>
    <p class="what">Every date was checked against the government's own announcement, linked here. ORR's tables do not record ownership, so this list is kept by hand; it was last checked on ${esc(day(reg.checked))}.</p>
  </section>`);
  const regRows = [...allChanges(reg), ...reg.scheduled.filter((s) => s.date > today).map((s) => ({ ...s, to: 'dft', due: true }))]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((c) => ({
      id: c.operator, name: byId[c.operator]?.name || c.operator, date: c.date,
      to: c.due ? 'Due to pass to the UK government' : `${isPublic(c.to) ? `To the ${OWNER[c.to].label}` : 'To a private company'}${c.provisional ? ' (announced date; not yet re-checked)' : ''}`,
      what: c.what || '', src: c.source,
    }));
  regCard.appendChild(sortableTable({
    columns: [
      { key: 'name', label: 'Operator', firstDir: 'asc' },
      { key: 'date', label: 'Date', fmt: (v) => esc(day(v)), firstDir: 'asc' },
      { key: 'to', label: 'Change', left: true, sortable: false },
      { key: 'src', label: 'Source', left: true, sortable: false, fmt: (s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a><br><small>${esc(s.publisher)}, ${esc(day(s.published))}. "${esc(s.quote)}"</small>` },
    ],
    rows: regRows, sort: { key: 'date', dir: 'asc' }, href: (r) => `#/ownership?op=${r.id}&m=${state.m}`,
    caption: 'Dates each operator changed hands, with sources',
  }));
  regCard.appendChild(h(`<p class="map-hint">${esc(reg.not_in_scope[0].note)}</p>`));
  root.appendChild(regCard);

  function update() {
    setParams({ m: state.m === 'on_time' ? null : state.m, op: state.op });
    tl.querySelectorAll('.tl-name').forEach((a) => { a.href = `#/ownership?op=${a.dataset.op}&m=${state.m}`; });
    const M = MEASURES[state.m];
    const source = state.m === 'canc' ? 'cancellations' : 'punctuality';
    const improvement = (gap) => (gap == null ? null : (M.higherBetter ? gap : -gap));

    // ---- each handover, before and after
    const results = handovers.map((c) => {
      const r = beforeAfter(c.op, gb, state.m, c.period, latest);
      return { c, r, v: verdict(r, state.m) };
    });
    const complete = results.filter((x) => x.v.key !== 'soon' && x.v.key !== 'nodata');
    const label = (c) => `${c.op.name} (${monthYear(c.date)})`;
    const barCard = chartCard({
      title: `${M.label}: the year after each handover, against the rest of the network`,
      what: `Each operator's change in ${M.label} from the year before its handover to the year after, minus the change across the rest of the network over the same months. Right of the line: it fared better than everyone else (${M.higherBetter ? 'rose more or fell less' : 'cancellations fell more or rose less'}). Bars within ${M.threshold} points either side count as "in line". Hover for the actual figures.`,
      source, period: `to ${periodShort(latest)}`,
      caution: results.some((x) => x.v.key === 'soon') ? `Too soon to judge: ${results.filter((x) => x.v.key === 'soon').map((x) => x.c.op.name).join(', ')}. They have had less than a year in public hands within ORR's figures.` : null,
      data: {
        name: `ownership-before-after-${state.m}`,
        header: ['Operator', 'Public from', `${M.label} year before`, `${M.label} year after`, 'Change (pts)', 'Rest of network: year before', 'Rest of network: year after', 'Rest of network change (pts)', 'Difference (pts)', 'Reading'],
        rows: results.map(({ c, r, v }) => [c.op.name, c.date, rd(r.before), rd(r.after), rd(r.change), rd(r.restBefore), rd(r.restAfter), rd(r.restChange), rd(r.gap), v.text]),
      },
      render: (el) => barChart(el, {
        rows: complete.map(({ c, r, v }) => ({ label: label(c), value: improvement(r.gap), color: VERDICT_COLOR[v.key], sub: `${v.text}. ${M.label} went from ${M.fmt(r.before)} to ${M.fmt(r.after)}; the rest of the network from ${M.fmt(r.restBefore)} to ${M.fmt(r.restAfter)}.` }))
          .sort((a, b) => b.value - a.value),
        format: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(state.m === 'canc' ? 2 : 1)} pts`,
        valueName: 'Improvement relative to the rest', label: 'Improvement relative to the rest of the network after each handover',
      }),
    });

    const tableCard = h(`<section class="card"><h3>The figures behind it</h3>
      <p class="what">Averages of ORR's period figures for the 13 periods before and after each handover (the handover period itself is left out). "Rest of network" is Great Britain with that operator taken out, weighted by ${M.weight === 'stops' ? 'station stops' : 'trains planned'}.</p></section>`);
    tableCard.appendChild(sortableTable({
      columns: [
        { key: 'name', label: 'Operator', firstDir: 'asc' },
        { key: 'date', label: 'Public from', fmt: (v) => esc(day(v)), firstDir: 'asc' },
        { key: 'before', label: 'Year before', fmt: (v) => (v == null ? '–' : esc(M.fmt(v))) },
        { key: 'after', label: 'Year after', fmt: (v, r) => (v == null ? '–' : `${esc(M.fmt(v))}${r.partial ? '*' : ''}`) },
        { key: 'change', label: 'Change', fmt: pts },
        { key: 'restChange', label: 'Rest of network change', fmt: pts },
        { key: 'improvement', label: 'Better than the rest by', fmt: (v) => (v == null ? '–' : `<span class="${v > M.threshold ? 'up-good' : v < -M.threshold ? 'up-bad' : ''}">${pts(v)}</span>`) },
        { key: 'verdict', label: 'Reading', left: true, sortable: false },
      ],
      rows: results.map(({ c, r, v }) => ({ id: c.operator, name: c.op.name, date: c.date, before: r.before, after: r.after, partial: !r.complete, change: r.change, restChange: r.restChange, improvement: improvement(r.gap), verdict: esc(v.text) })),
      sort: { key: 'date', dir: 'asc' }, href: (r) => `#/ownership?op=${r.id}&m=${state.m}`, caption: 'Before and after each handover',
    }));
    tableCard.appendChild(h(`<p class="map-hint">* Fewer than 13 periods so far. ${state.m === 'canc' ? 'ORR\'s cancellation figures start in April 2019, so LNER\'s 2018 handover has no "year before".' : ''} ${handovers.filter((c) => c.caution).map((c) => `${esc(c.op.name)}: ${esc(c.caution)}`).join(' ')}</p>`));

    // ---- all handovers lined up
    const K = 13;
    const gapAt = (op, i) => {
      const a = avg((j) => opAt(op, state.m, j), i - 12, i), b = avg((j) => restAt(gb, op, state.m, j), i - 12, i);
      return a == null || b == null ? null : improvement(a - b);
    };
    const lines = handovers.map((c) => ({
      name: label(c), color: 'var(--muted-line)', width: 1.3, muted: true,
      points: Array.from({ length: 2 * K + 1 }, (_, n) => { const k = n - K; return { x: k, y: c.period + k <= latest ? gapAt(c.op, c.period + k) : null }; }),
    }));
    // Only operators with figures for the whole span go into the average, so the
    // same operators are in it at every point and it cannot drift as some drop out.
    const full = lines.filter((l) => l.points.every((p) => p.y != null));
    const mean = Array.from({ length: 2 * K + 1 }, (_, n) => {
      const vals = full.map((l) => l.points[n].y);
      return { x: n - K, y: full.length >= 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : null, n: vals.length };
    });
    const eventCard = chartCard({
      title: `All handovers lined up: ${M.label} against the rest of the network`,
      what: `Each grey line is one operator, lined up so that 0 is the period it passed into public hands. The line shows how far its ${M.label} sat ${M.higherBetter ? 'above' : 'below'} the rest of the network (above zero is better), averaged over the 13 periods up to each point, so +13 covers exactly the first year in public hands. The blue line averages the ${full.length} operators with figures for the whole two years (${esc(full.map((l) => l.name.replace(/ \(.*\)$/, '')).join(', '))}), so the same operators are in it throughout.`,
      legend: [{ name: 'Each operator', color: 'var(--muted-line)' }, { name: 'Average', color: 'var(--s1)' }],
      source, period: `to ${periodShort(latest)}`,
      data: {
        name: `ownership-lined-up-${state.m}`,
        header: ['Periods from handover', ...lines.map((l) => l.name), 'Average', 'Operators in average'],
        rows: mean.map((p, n) => [p.x, ...lines.map((l) => rd(l.points[n].y)), rd(p.y), p.n]),
      },
      render: (el) => lineChart(el, {
        xType: 'num', xMin: -K, xMax: K, endLabels: false, xTicks: [-13, -6, 0, 6, 13],
        xTickLabel: (x) => (x === 0 ? '0' : `${x > 0 ? '+' : '−'}${Math.abs(x)}`),
        yFormat: (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(state.m === 'canc' ? 1 : 0)}`,
        series: [...lines, { name: 'Average', color: 'var(--s1)', width: 2.8, points: mean }],
        annotations: [{ x: 0, label: 'Handover' }],
        tipTitle: (x) => (x === 0 ? 'Handover period' : `${Math.abs(x)} period${Math.abs(x) === 1 ? '' : 's'} ${x < 0 ? 'before' : 'after'} the handover`),
      }),
    });

    // ---- one operator in detail
    const op = byId[state.op];
    const ch = changesFor(reg, op.id);
    const opSeries = op.m[state.m];
    const s0 = opSeries ? opSeries.s : latest;
    const xs = []; for (let i = s0; i <= latest; i++) xs.push(i);
    const own13 = xs.map((i) => ({ x: i, y: avg((j) => opAt(op, state.m, j), i - 12, i) }));
    const rest13 = xs.map((i) => ({ x: i, y: avg((j) => restAt(gb, op, state.m, j), i - 12, i) }));
    const pick = select('Operator', [{ group: 'Taken into public hands', items: handovers.map((c) => [c.operator, c.op.name]) },
      { group: 'Others', items: contracted.filter((o) => !handovers.some((c) => c.operator === o.id)).map((o) => [o.id, o.name]) }], state.op, (v) => {
      state.op = v;
      tl.querySelectorAll('.tl-row').forEach((r) => r.classList.toggle('sel', r.querySelector('.tl-name').dataset.op === v));
      update();
    });
    const due = reg.scheduled.find((s) => s.operator === op.id && s.date > today);
    const ownNow = ownerOnDate(reg, op.id, today);
    const story = ch.length
      ? ch.map((c) => `${OWNER[c.to].label} from ${day(c.date)} (<a href="${esc(c.source.url)}" target="_blank" rel="noopener">source</a>).`).join(' ')
      : `${OWNER[ownNow].label} throughout ORR's figures.${due ? ` Due to pass to the UK government on ${day(due.date)} (<a href="${esc(due.source.url)}" target="_blank" rel="noopener">source</a>).` : ''}${inScopeNote[op.id] ? ` ${esc(inScopeNote[op.id])}` : ''}`;
    const detailCard = chartCard({
      title: `${op.name}: ${M.label} against the rest of the network`,
      what: `${story} Lines are 13-period averages; the thin line is each period. Dotted lines mark changes of owner.`,
      controls: [pick],
      legend: [{ name: 'Each period', color: 'var(--muted-line)' }, { name: `${op.name}, 13-period average`, color: 'var(--s1)' }, { name: 'Rest of the network, 13-period average', color: 'var(--bench)' }],
      source, period: `${periodShort(s0)} to ${periodShort(latest)}`,
      caution: ch.find((c) => c.caution)?.caution || null,
      data: {
        name: `ownership-${op.id}-${state.m}`,
        header: ['Period', 'Period ends', 'Owner', M.label, `${M.label}, 13-period average`, 'Rest of network, 13-period average'],
        rows: xs.map((i, n) => [periodShort(i), periodEnd(i, false), OWNER[ownerAt(reg, op.id, i)].label, opAt(op, state.m, i), rd(own13[n].y), rd(rest13[n].y)]),
      },
      render: (el) => lineChart(el, {
        xType: 'period', zero: state.m === 'canc',
        yFormat: (v) => (state.m === 'canc' ? `${v.toFixed(1)}%` : `${Math.round(v)}%`),
        series: [
          { name: 'Each period', color: 'var(--muted-line)', width: 1.2, muted: true, noLabel: true, points: xs.map((i) => ({ x: i, y: opAt(op, state.m, i) })) },
          { name: op.name, color: 'var(--s1)', width: 2.4, points: own13 },
          { name: 'Rest of network', color: 'var(--bench)', width: 2, points: rest13 },
        ],
        annotations: ch.filter((c) => c.period != null).map((c) => ({ x: c.period, label: isPublic(c.to) ? 'Public' : 'Private' })),
      }),
    });

    // ---- public against private as owned at the time
    const pubXs = []; for (let i = state.m === 'canc' ? gb.m.canc.s : gb.m.on_time.s; i <= latest; i++) pubXs.push(i);
    const pooled = (i, wantPublic) => {
      let num = 0, den = 0;
      for (const o of data.operators) {
        if (o.kind === 'national' || isPublic(ownerAt(reg, o.id, i)) !== wantPublic) continue;
        if (state.m === 'canc') {
          const s = at(o.m.canc_score, i), p = at(o.m.planned, i);
          if (s == null || p == null) continue;
          num += s; den += p;
        } else {
          const v = at(o.m[state.m], i), w = at(o.m.stops, i);
          if (v == null || w == null) continue;
          num += v * w; den += w;
        }
      }
      return den ? (state.m === 'canc' ? (num / den) * 100 : num / den) : null;
    };
    const share = (i) => {
      let pub = 0, all = 0;
      for (const o of data.operators) {
        if (o.kind === 'national') continue;
        const w = at(o.m[M.weight], i);
        if (w == null) continue;
        all += w;
        if (isPublic(ownerAt(reg, o.id, i))) pub += w;
      }
      return all ? (pub / all) * 100 : null;
    };
    const pub13 = pubXs.map((i) => ({ x: i, y: avg((j) => pooled(j, true), i - 12, i) }));
    const priv13 = pubXs.map((i) => ({ x: i, y: avg((j) => pooled(j, false), i - 12, i) }));
    const groupCard = chartCard({
      title: `Publicly owned against private operators, as owned at the time: ${M.label}`,
      what: 'Each line pools every operator in that group in each period, then averages over 13 periods. Operators move from one line to the other on the day they change hands.',
      legend: [{ name: 'Publicly owned at the time', color: 'var(--s1)' }, { name: 'Private at the time', color: 'var(--s2)' }],
      source, period: `${periodShort(pubXs[0])} to ${periodShort(latest)}`,
      caution: 'Handle with care. The two groups keep changing as operators move across, so a jump in either line can just mean a big operator switched sides. For like-for-like answers use the before-and-after comparison above.',
      data: {
        name: `ownership-groups-${state.m}`, header: ['Period', 'Public: 13-period average', 'Private: 13-period average', `Share of ${M.weight === 'stops' ? 'station stops' : 'trains planned'} on public operators %`],
        rows: pubXs.map((i, n) => [periodShort(i), rd(pub13[n].y), rd(priv13[n].y), rd(share(i))]),
      },
      render: (el) => lineChart(el, {
        xType: 'period', zero: state.m === 'canc', yFormat: (v) => (state.m === 'canc' ? `${v.toFixed(1)}%` : `${Math.round(v)}%`),
        series: [{ name: 'Public', color: 'var(--s1)', points: pub13 }, { name: 'Private', color: 'var(--s2)', points: priv13 }],
      }),
    });
    const shareCard = chartCard({
      title: `Share of ${M.weight === 'stops' ? 'station stops' : 'trains planned'} run by publicly owned operators`,
      what: 'How much of the railway was in public hands in each period, by our count from ORR\'s figures and the handover dates on this page.',
      source, period: `${periodShort(pubXs[0])} to ${periodShort(latest)}`,
      data: { name: `ownership-share-${state.m}`, header: ['Period', 'Share on public operators %'], rows: pubXs.map((i) => [periodShort(i), rd(share(i))]) },
      render: (el) => lineChart(el, { xType: 'period', zero: true, yMax: 100, yFormat: (v) => `${Math.round(v)}%`, series: [{ name: 'Public share', color: 'var(--s1)', points: pubXs.map((i) => ({ x: i, y: share(i) })) }] }),
    });

    holder.replaceChildren();
    const g1 = h('<div class="grid two"></div>');
    const g3 = h('<div class="grid two section"></div>');
    tableCard.classList.add('section');
    detailCard.classList.add('section');
    mount(holder, g1, tableCard, detailCard, g3);
    mount(g1, barCard, eventCard);
    mount(g3, groupCard, shareCard);
  }
  update();
}

function rd(v) { return v == null ? null : +v.toFixed(3); }
function pts(v) { return v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`; }

export { fmt };
