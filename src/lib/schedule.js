// Core scheduling / progress logic (pure functions, no React).

export const MONTHS = 8;

// 4 status levels requested for weekly measurement
export const STATUS = {
  completed: { label: 'เสร็จ', color: '#15803d', bg: '#dcfce7', bar: '#22c55e' },
  onplan: { label: 'ตามแผน', color: '#1d4ed8', bg: '#dbeafe', bar: '#3b82f6' },
  delayed: { label: 'ล่าช้า', color: '#b45309', bg: '#fef3c7', bar: '#f59e0b' },
  critical: { label: 'วิกฤต', color: '#b91c1c', bg: '#fee2e2', bar: '#ef4444' },
};
export const STATUS_KEYS = Object.keys(STATUS);

const DAY_MS = 86400000;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const num = (v, d = 0) =>
  v === '' || v == null || !Number.isFinite(Number(v)) ? d : Number(v);
const round1 = (v) => Math.round(v * 10) / 10;

// ---------- dates ----------
export function parseISO(s) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}
export function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
export function daysBetween(a, b) {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / DAY_MS);
}
export function fmt(d) {
  return d ? d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '-';
}

// ---------- activity planning ----------
// Planned progress is linear over the activity's calendar days (inclusive).
export function planInfo(act, date) {
  const S = parseISO(act.start);
  const E = parseISO(act.end);
  if (!S || !E) return { D: 1, elapsed: 0, pct: 0 };
  const D = Math.max(1, daysBetween(S, E) + 1);
  const elapsed = clamp(daysBetween(S, date) + 1, 0, D);
  return { D, elapsed, pct: (elapsed / D) * 100 };
}

// Latest cumulative actual % recorded at or before week w (carry-forward).
export function actualAt(progress, id, w) {
  const rec = progress[id];
  if (!rec) return 0;
  for (let i = w; i >= 0; i--) {
    const v = rec[i];
    if (v !== undefined && v !== null && v !== '') return Number(v);
  }
  return 0;
}

// Weekly status of one activity, measured at the end of week w.
// delay = shortfall expressed in plan-days: plannedDays - actualPct * D
export function evaluate(act, progress, start, w, tol) {
  const S = parseISO(act.start);
  const wEnd = addDays(start, 7 * w + 6);
  if (!S || wEnd < S) return { status: null, planned: 0, actual: 0, delay: 0 };
  const { D, elapsed, pct: planned } = planInfo(act, wEnd);
  const actual = actualAt(progress, act.id, w);
  const delayRaw = Math.round(elapsed - (actual / 100) * D);
  let status;
  if (actual >= 100) status = 'completed';
  else if (actual >= planned || delayRaw <= 0) status = 'onplan';
  else if (delayRaw <= tol) status = 'delayed';
  else status = 'critical';
  return { status, planned, actual, delay: Math.max(0, delayRaw) };
}

// Weighted project progress at end of week w.
export function overall(activities, progress, start, w) {
  const totalW = activities.reduce((s, a) => s + (Number(a.weight) || 0), 0);
  if (!totalW) return { planned: 0, actual: 0 };
  const wEnd = addDays(start, 7 * w + 6);
  let pl = 0;
  let ac = 0;
  for (const a of activities) {
    const wt = Number(a.weight) || 0;
    pl += wt * planInfo(a, wEnd).pct;
    ac += wt * actualAt(progress, a.id, w);
  }
  return { planned: pl / totalW, actual: ac / totalW };
}

// State of a recovery plan relative to its committee deadline.
export function recoveryState(deadline, plan, statusDate) {
  const remaining = daysBetween(statusDate, deadline);
  if (plan?.submittedOn) {
    const sub = parseISO(plan.submittedOn);
    return sub <= deadline
      ? { key: 'ontime', label: 'เสนอคณะกรรมการแล้ว (ทันกำหนด)' }
      : { key: 'late', label: 'เสนอแล้ว (เกินกำหนด)' };
  }
  if (remaining < 0) return { key: 'overdue', label: `เกินกำหนด ${-remaining} วัน` };
  if (plan) return { key: 'draft', label: `ร่างแล้ว ยังไม่เสนอ (เหลือ ${remaining} วัน)` };
  return { key: 'pending', label: `ยังไม่มีแผน (เหลือ ${remaining} วัน)` };
}
export const OPEN_RECOVERY = ['draft', 'pending', 'overdue'];

// ---------- full calculation ----------
export function computeAll(data) {
  const { project: p, activities = [], progress = {}, milestones = [], recoveries = [] } = data;
  const start = parseISO(p.start);
  const thr = num(p.thresholdPct, 10);
  const tol = num(p.delayTolerance, 5);
  const recDays = num(p.recoveryDays, 7);

  const end = addDays(new Date(start.getFullYear(), start.getMonth() + MONTHS, 1), -1);
  const N = Math.ceil((daysBetween(start, end) + 1) / 7);
  const statusDate = parseISO(p.statusDate) || new Date();
  const statusWeek = clamp(Math.floor(daysBetween(start, statusDate) / 7), 0, N - 1);

  const weeks = Array.from({ length: N }, (_, w) => ({
    index: w,
    start: addDays(start, 7 * w),
    end: addDays(start, 7 * w + 6),
  }));

  const months = Array.from({ length: MONTHS }, (_, i) => {
    const first = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const e = new Date(start.getFullYear(), start.getMonth() + i + 1, 0);
    return {
      index: i,
      end: e,
      label: first.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' }),
      weekIndex: clamp(Math.floor(daysBetween(start, e) / 7), 0, N - 1),
    };
  });

  // Per-activity weekly status (only up to the status week)
  const counts = weeks.map(() => ({ completed: 0, onplan: 0, delayed: 0, critical: 0 }));
  const statusGrid = {};
  for (const a of activities) {
    statusGrid[a.id] = weeks.map((wk) => {
      if (wk.index > statusWeek) return null;
      const ev = evaluate(a, progress, start, wk.index, tol);
      if (ev.status) counts[wk.index][ev.status]++;
      return ev;
    });
  }

  // Project S-curve series + breach detection
  const series = weeks.map((wk) => {
    const o = overall(activities, progress, start, wk.index);
    const measured = wk.index <= statusWeek;
    const gap = o.planned - o.actual;
    return {
      label: `W${wk.index + 1}`,
      date: fmt(wk.end),
      planned: round1(o.planned),
      actual: measured ? round1(o.actual) : null,
      gap: measured ? round1(gap) : null,
      threshold: round1(o.planned - thr),
      breach: measured && gap > thr,
    };
  });

  // Recovery-plan episodes: first week of each breach period
  const episodes = [];
  series.forEach((s, w) => {
    if (w > statusWeek) return;
    if (s.breach && !(w > 0 && series[w - 1].breach)) {
      const deadline = addDays(weeks[w].end, recDays);
      const plan = recoveries.find((r) => r.week === w) || null;
      episodes.push({
        week: w,
        label: `W${w + 1}`,
        gap: s.gap,
        measuredOn: weeks[w].end,
        deadline,
        plan,
        state: recoveryState(deadline, plan, statusDate),
      });
    }
  });

  // Milestones: monthly, target = cumulative actual %
  // Milestones are a dynamic list. Each item may carry its own `date`;
  // without one, item i defaults to the end of month i (legacy monthly layout).
  const msList = milestones.length ? milestones : Array.from({ length: MONTHS }, () => ({}));
  const milestoneRows = msList.map((ms, i) => {
    const date =
      parseISO(ms.date) || new Date(start.getFullYear(), start.getMonth() + i + 1, 0);
    const weekIndex = clamp(Math.floor(daysBetween(start, date) / 7), 0, N - 1);
    const target = num(ms.targetPct, ((i + 1) / msList.length) * 100);
    const o = overall(activities, progress, start, weekIndex);
    const measured = weekIndex <= statusWeek;
    let state;
    if (measured && o.actual >= target) state = 'achieved';
    else if (measured && weekIndex < statusWeek) state = 'missed';
    else state = 'pending';
    return {
      index: i,
      name: ms.name || `Milestone ${i + 1}`,
      targetPct: target,
      date,
      dateISO: toISO(date),
      weekIndex,
      planned: round1(o.planned),
      actual: measured ? round1(o.actual) : null,
      state,
    };
  });

  const activityRows = activities.map((a) => ({
    ...a,
    ev: evaluate(a, progress, start, statusWeek, tol),
  }));

  const cur = series[statusWeek];
  const current = {
    week: statusWeek,
    date: weeks[statusWeek].end,
    planned: cur.planned,
    actual: cur.actual,
    gap: cur.gap,
    breach: cur.breach,
    counts: counts[statusWeek],
  };

  return {
    start,
    end,
    N,
    statusDate,
    statusWeek,
    weeks,
    months,
    series,
    statusGrid,
    counts,
    current,
    episodes,
    milestoneRows,
    activityRows,
    totalWeight: activities.reduce((s, a) => s + (Number(a.weight) || 0), 0),
    thr,
    tol,
    recDays,
  };
}
