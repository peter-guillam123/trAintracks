// Router: each tab is a view module that draws into <main>.
import { load, setMeta, periodLong, periodEnd } from './data.js';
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

async function start() {
  try {
    const m = await load('meta.json');
    setMeta(m);
    document.getElementById('fresh').textContent =
      `ORR figures to ${periodEnd(m.latest_period)} (${periodLong(m.latest_period).split(' (')[0]}). Checked for updates weekly.`;
  } catch (e) {
    document.getElementById('main').replaceChildren(errorBox('Could not load the data files. ' + e.message));
    return;
  }
  window.addEventListener('hashchange', render);
  render();
}

start();
