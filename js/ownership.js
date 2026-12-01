// Who owned each operator when, and the sums for before-and-after comparisons.
// All figures here are our calculations from ORR tables 3138 and 3124.
import { at, meta } from './data.js';

export const OWNER = {
  dft: { label: 'UK government', long: 'UK government (DfT Operator)', color: 'var(--s1)' },
  scotland: { label: 'Scottish Government', long: 'Scottish Government', color: 'var(--s3)' },
  wales: { label: 'Welsh Government', long: 'Welsh Government', color: 'var(--s7)' },
  private: { label: 'Private company', long: 'Private company', color: 'var(--muted-line)' },
};
export const isPublic = (o) => o && o !== 'private';

// The four-week period a date falls in, or null if outside the figures.
export function periodOfDate(iso) {
  const p = meta().periods.find((x) => x.start && x.start <= iso && iso <= x.end);
  return p ? p.i : null;
}

// Changes for one operator, oldest first, each with the period it happened in.
// Scheduled transfers whose date has passed count as done, flagged as not yet
// re-checked, so the page doesn't go stale before the register is updated.
export function allChanges(reg, today = new Date().toISOString().slice(0, 10)) {
  const due = (reg.scheduled || []).filter((s) => s.date <= today)
    .map((s) => ({ ...s, to: 'dft', provisional: true, what: 'Transfer date announced in advance; not yet re-checked since it passed.' }));
  return [...reg.changes.filter((c) => !c.skip), ...due];
}

export function changesFor(reg, id) {
  return allChanges(reg).filter((c) => c.operator === id)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((c) => ({ ...c, period: periodOfDate(c.date) }));
}

export function ownerAt(reg, id, i) {
  let o = reg.start[id] || 'private';
  for (const c of changesFor(reg, id)) if (c.period != null && i >= c.period) o = c.to;
  return o;
}

export function ownerOnDate(reg, id, iso) {
  let o = reg.start[id] || 'private';
  for (const c of changesFor(reg, id)) if (c.date <= iso) o = c.to;
  return o;
}

// Measures this page compares.
export const MEASURES = {
  on_time: { label: 'On Time', unit: 'pts', higherBetter: true, threshold: 1.5, fmt: (v) => `${v.toFixed(1)}%`, weight: 'stops', table: '3138' },
  t3: { label: 'Time to 3', unit: 'pts', higherBetter: true, threshold: 1.5, fmt: (v) => `${v.toFixed(1)}%`, weight: 'stops', table: '3138' },
  canc: { label: 'Cancellations', unit: 'pts', higherBetter: false, threshold: 0.3, fmt: (v) => `${v.toFixed(2)}%`, weight: 'planned', table: '3124' },
};

// The operator's figure for one period.
export function opAt(op, m, i) { return at(op.m[m], i); }

// The rest of the network: Great Britain with this operator taken out,
// weighted by station stops (punctuality) or trains planned (cancellations).
export function restAt(gb, op, m, i) {
  if (m === 'canc') {
    const gs = at(gb.m.canc_score, i), gp = at(gb.m.planned, i);
    const os = at(op.m.canc_score, i), opl = at(op.m.planned, i);
    if ([gs, gp, os, opl].some((v) => v == null) || gp - opl <= 0) return null;
    return ((gs - os) / (gp - opl)) * 100;
  }
  const gv = at(gb.m[m], i), gw = at(gb.m.stops, i), ov = at(op.m[m], i), ow = at(op.m.stops, i);
  if ([gv, gw, ov, ow].some((v) => v == null) || gw - ow <= 0) return null;
  return (gv * gw - ov * ow) / (gw - ow);
}

// Simple average of fn(i) over periods from..to; null if any period is missing.
export function avg(fn, from, to) {
  let t = 0, n = 0;
  for (let i = from; i <= to; i++) {
    const v = fn(i);
    if (v == null) return null;
    t += v; n++;
  }
  return n ? t / n : null;
}

// The year before a handover against the year after, for the operator and the
// rest of the network. The handover period itself is left out.
export function beforeAfter(op, gb, m, h, latest) {
  const f = (i) => opAt(op, m, i), r = (i) => restAt(gb, op, m, i);
  const avail = Math.min(13, latest - h);
  const out = {
    before: avg(f, h - 13, h - 1), restBefore: avg(r, h - 13, h - 1),
    after: avail > 0 ? avg(f, h + 1, h + avail) : null, restAfter: avail > 0 ? avg(r, h + 1, h + avail) : null,
    periodsAfter: Math.max(0, latest - h), complete: latest - h >= 13,
  };
  out.change = out.after != null && out.before != null ? out.after - out.before : null;
  out.restChange = out.restAfter != null && out.restBefore != null ? out.restAfter - out.restBefore : null;
  out.gap = out.change != null && out.restChange != null ? out.change - out.restChange : null;
  return out;
}

export function verdict(res, m) {
  const M = MEASURES[m];
  if (res.before == null) return { key: 'nodata', text: 'No figures for the year before' };
  if (!res.complete) return { key: 'soon', text: `Too soon to tell: ${res.periodsAfter} of 13 periods so far` };
  if (res.gap == null) return { key: 'nodata', text: 'Figures missing' };
  const better = M.higherBetter ? res.gap >= M.threshold : res.gap <= -M.threshold;
  const worse = M.higherBetter ? res.gap <= -M.threshold : res.gap >= M.threshold;
  if (better) return { key: 'better', text: 'Fared better than the rest of the network' };
  if (worse) return { key: 'worse', text: 'Fared worse than the rest of the network' };
  return { key: 'same', text: 'Moved in line with the rest of the network' };
}
