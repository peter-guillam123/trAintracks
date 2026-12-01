// Page building blocks: chart cards (with explainer, source, CSV and table
// view), sortable tables, and small controls.
import { esc } from './data.js';
import { SOURCES, TOPICS, citation, sourceHtml, tableList } from './sources.js';

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

let uid = 0;
export const nextId = (p = 'id') => `${p}-${++uid}`;

export function explainer(key, period) {
  const s = SOURCES[key];
  if (!s) return '';
  const topic = TOPICS[s.topic];
  return `<details class="explain"><summary>About this data and its sources</summary><div class="body">
    <p>${esc(s.what)}</p>
    <dl>${s.measures.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
    <p><strong>Watch out for</strong></p><ul>${s.watch.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    <p><strong>Updated:</strong> ${esc(s.freq)}</p>
    <p><strong>Check it at source.</strong> Each ORR page shows the full table, with buttons to download it as Excel or CSV.</p>
    <ul class="checklist">${tableList(s.tables)}
      ${topic ? `<li><a href="${topic.url}" target="_blank" rel="noopener">ORR: ${esc(topic.name)}</a> (releases and notes)</li>
      <li><a href="${topic.quality}" target="_blank" rel="noopener">ORR's quality report</a>: how the figures are made (PDF)</li>` : ''}
    </ul>
    <div class="cite"><p><strong>Citation</strong></p>
      <p class="cite-text">${esc(citation(key, period))}</p>
      <button class="btn t-copy" type="button">Copy citation</button></div>
    <p><a href="#/guide">Full guide to the data</a></p>
  </div></details>`;
}

export function legend(items) {
  if (!items || !items.length) return '';
  return `<ul class="legend">${items.map((i) =>
    `<li><span class="key ${i.type || ''}" style="background:${i.color}${i.dash ? ';opacity:.6' : ''}"></span>${esc(i.name)}</li>`).join('')}</ul>`;
}

export function toCSV(header, rows) {
  const q = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(q).join(',')).join('\n');
}

export function download(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

async function copy(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const old = btn.textContent;
    btn.textContent = 'Copied';
    setTimeout(() => { btn.textContent = old; }, 1500);
  } catch {
    window.prompt('Copy this source line:', text);
  }
}

function simpleTable(header, rows) {
  return `<div class="table-wrap"><table class="data"><thead><tr>${header.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c, k) => (k === 0 ? `<th scope="row" class="left">${esc(c)}</th>` : `<td>${esc(c ?? '–')}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// opts: title, what, source (key), period (text for citation), legend, caution,
// data: {name, header, rows} (rows already formatted for display/CSV), render(container)
export function chartCard(opts) {
  const id = nextId('chart');
  const card = h(`<section class="card" aria-labelledby="${id}-t">
    <h3 id="${id}-t">${esc(opts.title)}</h3>
    ${opts.what ? `<p class="what">${opts.what}</p>` : ''}
    ${opts.controls ? '<div class="controls slot-controls"></div>' : ''}
    ${legend(opts.legend)}
    ${opts.scale || ''}
    <div class="chart" id="${id}"></div>
    <div class="table-slot" hidden></div>
    ${opts.caution ? `<p class="caution">${opts.caution}</p>` : ''}
    <div class="chart-foot">
      <p class="source">${opts.source ? sourceHtml(opts.source, opts.period, esc) : esc(opts.sourceText || '')}</p>
      ${opts.data ? '<div class="actions"><button class="btn t-table" type="button" aria-expanded="false">Show as table</button><button class="btn t-csv" type="button">Download CSV</button></div>' : ''}
    </div>
    ${opts.source ? explainer(opts.source, opts.period) : ''}
  </section>`);
  if (opts.controls) card.querySelector('.slot-controls').append(...[].concat(opts.controls));
  const chart = card.querySelector('.chart');
  const slot = card.querySelector('.table-slot');
  if (opts.data) {
    const tb = card.querySelector('.t-table');
    tb.addEventListener('click', () => {
      const open = slot.hidden;
      if (open) slot.innerHTML = simpleTable(opts.data.header, opts.data.rows);
      slot.hidden = !open;
      tb.setAttribute('aria-expanded', String(open));
      tb.textContent = open ? 'Hide table' : 'Show as table';
    });
    card.querySelector('.t-csv').addEventListener('click', () =>
      download(`${opts.data.name}.csv`, toCSV(opts.data.header, opts.data.rows)));
  }
  if (opts.source) {
    card.querySelector('.t-copy')?.addEventListener('click', (e) => copy(citation(opts.source, opts.period), e.currentTarget));
  }
  // Render after the card is in the page, so the chart knows its width.
  card._render = () => opts.render && opts.render(chart);
  return card;
}

// Insert cards then render their charts.
export function mount(parent, ...nodes) {
  for (const n of nodes) {
    parent.appendChild(n);
    n.querySelectorAll?.('section.card').forEach((c) => c._render && c._render());
    if (n._render) n._render();
  }
}

// ------------------------------------------------------------ sortable table
// columns [{key, label, fmt(v,row), left, sortable, title}], rows [{...}], sort {key, dir},
// href(row), limit, pinned (rows always first), caption
export function sortableTable(opts) {
  const wrap = h('<div></div>');
  let sort = { ...(opts.sort || {}) };
  let limit = opts.limit || Infinity;
  const render = () => {
    const rows = [...opts.rows];
    if (sort.key) {
      const col = opts.columns.find((c) => c.key === sort.key);
      const val = col?.sortValue || ((r) => r[sort.key]);
      rows.sort((a, b) => {
        const va = val(a), vb = val(b);
        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;
        const c = typeof va === 'string' ? va.localeCompare(vb) : va - vb;
        return sort.dir === 'desc' ? -c : c;
      });
    }
    const shown = rows.slice(0, limit);
    const pinned = opts.pinned || [];
    const cell = (c, r, k) => {
      const v = c.fmt ? c.fmt(r[c.key], r) : esc(r[c.key] ?? '–');
      if (k === 0) {
        const link = opts.href && opts.href(r);
        return `<th scope="row" class="left">${link ? `<a href="${link}">${v}</a>` : v}</th>`;
      }
      return `<td class="${c.left ? 'left' : ''}">${v}</td>`;
    };
    wrap.innerHTML = `<div class="table-wrap"><table class="data">
      ${opts.caption ? `<caption class="sr-only">${esc(opts.caption)}</caption>` : ''}
      <thead><tr>${opts.columns.map((c) => {
        const active = sort.key === c.key;
        const aria = active ? ` aria-sort="${sort.dir === 'desc' ? 'descending' : 'ascending'}"` : '';
        const arrow = active ? (sort.dir === 'desc' ? '▼' : '▲') : '';
        const inner = c.sortable === false ? esc(c.label)
          : `<button class="sort" type="button" data-key="${c.key}" ${c.title ? `title="${esc(c.title)}"` : ''}>${esc(c.label)}<span class="arrow" aria-hidden="true">${arrow}</span></button>`;
        return `<th scope="col" class="${c.left ? 'left' : ''}"${aria}>${inner}</th>`;
      }).join('')}</tr></thead>
      <tbody>${pinned.map((r) => `<tr class="bench">${opts.columns.map((c, k) => cell(c, r, k)).join('')}</tr>`).join('')}
      ${shown.map((r) => `<tr>${opts.columns.map((c, k) => cell(c, r, k)).join('')}</tr>`).join('')}</tbody>
    </table></div>
    ${rows.length > shown.length ? `<p class="more"><button class="btn t-more" type="button">Show ${Math.min(50, rows.length - shown.length)} more (${rows.length - shown.length} left)</button></p>` : ''}`;
    wrap.querySelectorAll('button.sort').forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.key;
      const col = opts.columns.find((c) => c.key === key);
      sort = sort.key === key ? { key, dir: sort.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: col.firstDir || 'desc' };
      render();
      wrap.querySelector(`button.sort[data-key="${key}"]`)?.focus();
      opts.onSort && opts.onSort(sort);
    }));
    wrap.querySelector('.t-more')?.addEventListener('click', () => {
      limit += 50;
      render();
    });
  };
  render();
  wrap.update = (rows) => { opts.rows = rows; limit = opts.limit || Infinity; render(); };
  return wrap;
}

// ------------------------------------------------------------ controls
export function seg(label, options, value, onChange) {
  const id = nextId('seg');
  const node = h(`<div class="control"><span id="${id}">${esc(label)}</span><div class="seg" role="group" aria-labelledby="${id}"></div></div>`);
  const box = node.querySelector('.seg');
  for (const [v, text] of options) {
    const b = h(`<button type="button" aria-pressed="${v === value}">${esc(text)}</button>`);
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      b.setAttribute('aria-pressed', 'true');
      onChange(v);
    });
    box.appendChild(b);
  }
  return node;
}

export function select(label, options, value, onChange) {
  const id = nextId('sel');
  const node = h(`<label class="control" for="${id}">${esc(label)}<select id="${id}"></select></label>`);
  const s = node.querySelector('select');
  for (const o of options) {
    if (o.group) {
      const g = document.createElement('optgroup');
      g.label = o.group;
      for (const [v, t] of o.items) g.appendChild(new Option(t, v, false, v === value));
      s.appendChild(g);
    } else {
      const [v, t] = o;
      s.appendChild(new Option(t, v, false, v === value));
    }
  }
  s.addEventListener('change', () => onChange(s.value));
  return node;
}

// Change arrow with words, so meaning never rests on colour alone.
export function delta(change, { worseIsUp, fmt, unitWord = '' }) {
  if (change == null || !isFinite(change)) return '<span>No comparison</span>';
  if (Math.abs(change) < 1e-9) return '<span>No change</span>';
  const up = change > 0;
  const worse = up === worseIsUp;
  const cls = worse ? (up ? 'up-bad' : 'down-bad') : (up ? 'up-good' : 'down-good');
  return `<span class="${cls}"><span aria-hidden="true">${up ? '▲' : '▼'}</span> ${esc(fmt(change))} ${unitWord} <span class="sr-only">(${worse ? 'worse' : 'better'})</span><span aria-hidden="true">(${worse ? 'worse' : 'better'})</span></span>`;
}

export function errorBox(msg) {
  return h(`<div class="error" role="alert"><strong>Something went wrong.</strong> ${esc(msg)}</div>`);
}
