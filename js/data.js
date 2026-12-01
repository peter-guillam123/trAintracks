// Loading the tidy JSON files and small helpers for reading them.

const cache = new Map();
const MAX_STATION_FILES = 40; // keep memory low on phones

export async function load(name) {
  if (cache.has(name)) return cache.get(name);
  const p = fetch(`data/${name}`).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${name} (${r.status})`);
    return r.json();
  });
  cache.set(name, p);
  p.catch(() => cache.delete(name));
  if (name.startsWith('station/')) {
    const stationKeys = [...cache.keys()].filter((k) => k.startsWith('station/'));
    if (stationKeys.length > MAX_STATION_FILES) cache.delete(stationKeys[0]);
  }
  return p;
}

// A series is {s: first period index, v: [values]}.
export function at(series, i) {
  if (!series) return null;
  const j = i - series.s;
  return j >= 0 && j < series.v.length ? series.v[j] : null;
}

export function lastIndex(series) {
  if (!series) return null;
  for (let j = series.v.length - 1; j >= 0; j--) if (series.v[j] != null) return series.s + j;
  return null;
}

export function points(series, from = -Infinity, to = Infinity) {
  if (!series) return [];
  const out = [];
  series.v.forEach((v, j) => {
    const i = series.s + j;
    if (i >= from && i <= to) out.push({ x: i, y: v });
  });
  return out;
}

export function sumWindow(series, end, n = 13) {
  let total = 0;
  for (let i = end - n + 1; i <= end; i++) {
    const v = at(series, i);
    if (v == null) return null;
    total += v;
  }
  return total;
}

// ---------- periods ----------
// Period index 0 = period 1 of April 2010 to March 2011. Thirteen a year.
let META = null;
export function setMeta(m) { META = m; }
export function meta() { return META; }

export const FIRST_YEAR = 2010;
export function fyOf(i) { return FIRST_YEAR + Math.floor(i / 13); }
export function pOf(i) { return (i % 13) + 1; }
export function fyLabel(y) { return `${y}-${String(y + 1).slice(2)}`; }
export function periodShort(i) { return `P${pOf(i)} ${fyLabel(fyOf(i))}`; }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function periodDates(i) {
  if (!META) return null;
  const p = META.periods.find((x) => x.i === i);
  return p && p.start ? p : null;
}

function d(iso, long = false) {
  const [y, m, day] = iso.split('-').map(Number);
  return `${day} ${(long ? MONTHS_LONG : MONTHS)[m - 1]} ${y}`;
}

// "P7 2026-27 (14 Sep to 11 Oct 2026)"
export function periodLong(i) {
  const p = periodDates(i);
  if (!p) return periodShort(i);
  const [ys] = p.start.split('-');
  const [ye] = p.end.split('-');
  const start = ys === ye ? d(p.start).replace(/ \d{4}$/, '') : d(p.start);
  return `${periodShort(i)} (${start} to ${d(p.end)})`;
}

export function periodEnd(i, long = true) {
  const p = periodDates(i);
  return p ? d(p.end, long) : periodShort(i);
}

export function periodRange(i) {
  const p = periodDates(i);
  return p ? `${d(p.start)} to ${d(p.end)}` : periodShort(i);
}

// ---------- formatting ----------
export const fmt = {
  pct: (v, dp = 1) => (v == null ? '–' : `${v.toFixed(dp)}%`),
  pp: (v, dp = 1) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dp)} pts`),
  num: (v, dp = 0) => (v == null ? '–' : v.toLocaleString('en-GB', { maximumFractionDigits: dp, minimumFractionDigits: dp })),
  mins: (v, dp = 2) => (v == null ? '–' : `${v.toFixed(dp)} min`),
  big: (v) => {
    if (v == null) return '–';
    const a = Math.abs(v);
    if (a >= 1e9) return `${(v / 1e9).toFixed(1)}bn`;
    if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}m`;
    if (a >= 1e4) return `${Math.round(v / 1e3)}k`;
    return v.toLocaleString('en-GB', { maximumFractionDigits: 0 });
  },
  change: (v, dp = 0) => (v == null || !isFinite(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dp)}%`),
};

export function pctChange(a, b) {
  return a == null || b == null || b === 0 ? null : ((a - b) / b) * 100;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function slug(s) {
  return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
