// Router: each tab is a view module that draws into <main>.
import { load, setMeta, periodEnd, pOf, fyOf, fyLabel, esc } from './data.js';
import { errorBox } from './ui.js';
import { hideTip } from './charts.js';

const routes = {
  '': () => import('./views/overview.js'),
  operators: () => import('./views/operators.js'),
  operator: () => import('./views/operator.js'),
  delays: () => import('./views/delays.js'),
  network: () => import('./views/network.js'),
  stations: () => import('./views/stations.js'),
  station: () => import('./views/station.js'),
  ownership: () => import('./views/ownership.js'),
  usage: () => import('./views/usage.js'),
  guide: () => import('./views/guide.js'),
  about: () => import('./views/about.js'),
};
const tabFor = { '': 'overview', operator: 'operators', station: 'stations' };

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || '', arg: parts[1] || null, params: new URLSearchParams(query) };
}

// Update query parameters without re-rendering the whole view.
export function setParams(updates, { replace = true } = {}) {
  const { name, arg, params } = parseHash();
  for (const [k, v] of Object.entries(updates)) {
    if (v == null || v === '') params.delete(k); else params.set(k, v);
  }
  const q = params.toString();
  const hash = `#/${[name, arg].filter(Boolean).map(encodeURIComponent).join('/')}${q ? `?${q}` : ''}`;
  history[replace ? 'replaceState' : 'pushState'](null, '', hash);
}

let renderSeq = 0;
let lastView = null;
async function render() {
  const seq = ++renderSeq;
  hideTip();
  const { name, arg, params } = parseHash();
  const loader = routes[name] || routes[''];
  const tab = tabFor[name] ?? name;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.tab === (routes[name] ? tab : 'overview')) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const main = document.getElementById('main');
  try {
    const mod = await loader();
    if (seq !== renderSeq) return;
    const view = document.createElement('div');
    await mod.default(view, { arg, params });
    if (seq !== renderSeq) return;
    main.replaceChildren(view);
    view.querySelectorAll('section.card').forEach((c) => c._render && c._render());
    const key = `${name}/${arg}`;
    if (key !== lastView) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
    lastView = key;
    const h1 = view.querySelector('h1');
    document.title = h1 && name ? `${h1.textContent} · trAintracks` : 'trAintracks';
  } catch (e) {
    console.error(e);
    main.replaceChildren(errorBox(e.message || String(e)));
  }
}

// ---------- the "how up to date" panel ----------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const isoDay = (iso) => day(new Date(iso));

// ORR says its four-weekly tables appear up to 15 working days after a period ends.
function dueBy(endIso) {
  const d = new Date(`${endIso}T00:00:00Z`);
  let n = 0;
  while (n < 15) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return d;
}

function renderFreshness(m) {
  const el = document.getElementById('freshness');
  const i = m.latest_period;
  const pText = `period ${pOf(i)} of ${fyLabel(fyOf(i))}`;
  const short = (iso) => { const d = new Date(iso); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`; };
  const items = [
    `Added here <b>${esc(short(m.latest_period_added))}</b> · last checked <b>${esc(short(m.checked))}</b> (we check every Wednesday)`,
  ];
  if (m.next_period && m.next_period.end) {
    const due = dueBy(m.next_period.end);
    const late = Date.now() > due.getTime() + 86400000;
    const xmas = due.getUTCMonth() === 0 && due.getUTCDate() <= 10;
    const endText = short(`${m.next_period.end}T00:00:00Z`).replace(/ \d{4}$/, '');
    items.push(late
      ? `Next: period ${pOf(m.next_period.i)} (to ${esc(endText)}) is due from ORR now and should appear at the next weekly check`
      : `Next: period ${pOf(m.next_period.i)} (to ${esc(endText)}), due from ORR by about <b>${esc(short(due.toISOString()))}</b>${xmas ? ', Christmas permitting' : ''}`);
  }
  items.push(`Stations: punctuality to ${esc(periodEnd(m.station_latest_period, false))}; footfall to March ${m.usage_latest_year + 1}`);
  el.innerHTML = `<p class="fresh-kicker" id="fresh-head">How up to date</p>
    <p class="fresh-main">Figures up to ${esc(periodEnd(i))}<small>The latest four weeks from ORR: ${esc(pText)}</small></p>
    <ul class="fresh-list">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
}

async function start() {
  try {
    const m = await load('meta.json');
    setMeta(m);
    renderFreshness(m);
  } catch (e) {
    document.getElementById('main').replaceChildren(errorBox('Could not load the data files. ' + e.message));
    return;
  }
  window.addEventListener('hashchange', render);
  render();
}

start();
