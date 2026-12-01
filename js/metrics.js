// The operator measures, shared by several views.
import { fmt, at } from './data.js';

export const METRICS = {
  on_time: { label: 'On Time', short: 'On Time', fmt: (v) => fmt.pct(v), worseIsUp: false, maa: 'on_time_maa', source: 'punctuality', unit: 'pts',
    what: 'Share of station stops reached early or less than a minute late.' },
  t3: { label: 'Time to 3', short: 'Time to 3', fmt: (v) => fmt.pct(v), worseIsUp: false, maa: 't3_maa', source: 'punctuality', unit: 'pts',
    what: 'Share of station stops reached less than three minutes late.' },
  t15: { label: 'Time to 15', short: 'Time to 15', fmt: (v) => fmt.pct(v), worseIsUp: false, maa: 't15_maa', source: 'punctuality', unit: 'pts',
    what: 'Share of station stops reached less than 15 minutes late.' },
  canc: { label: 'Cancellations', short: 'Cancelled', fmt: (v) => fmt.pct(v, 2), worseIsUp: true, maa: 'canc_maa', source: 'cancellations', unit: 'pts',
    what: 'Share of planned trains cancelled (part cancellations count as half).' },
  lateness: { label: 'Average passenger lateness', short: 'Lateness', fmt: (v) => fmt.mins(v), worseIsUp: true, maa: null, source: 'lateness', unit: 'min',
    what: 'Average minutes late per passenger, as estimated by ORR.' },
  ppm: { label: 'PPM (old measure)', short: 'PPM', fmt: (v) => fmt.pct(v), worseIsUp: false, maa: null, source: 'ppm', unit: 'pts',
    what: 'The pre-2019 headline measure: trains within 5 minutes (10 for long distance) of their final arrival time.' },
};

// 13-period average: ORR's own where published, otherwise a simple mean we work out.
export function yearValue(op, key, i) {
  const m = METRICS[key];
  if (m.maa && op.m[m.maa]) return { v: at(op.m[m.maa], i), ours: false };
  const s = op.m[key];
  let total = 0;
  for (let k = i - 12; k <= i; k++) {
    const v = at(s, k);
    if (v == null) return { v: null, ours: true };
    total += v;
  }
  return { v: total / 13, ours: true };
}

export function yearSeries(op, key) {
  const m = METRICS[key];
  if (m.maa && op.m[m.maa]) return op.m[m.maa];
  const s = op.m[key];
  if (!s) return null;
  const v = s.v.map((_, j) => {
    if (j < 12) return null;
    const w = s.v.slice(j - 12, j + 1);
    return w.some((x) => x == null) ? null : w.reduce((a, b) => a + b, 0) / 13;
  });
  return { s: s.s, v };
}

export const KIND_LABEL = { national: 'National', contracted: 'Contracted operators', 'open access': 'Open access operators' };
