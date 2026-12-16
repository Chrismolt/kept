/**
 * Time logic: which day it is for the person, where each session stands,
 * and the history numbers (streaks, how often each time was kept).
 */
import { toMin, orderedSessions, itemsOf } from './model.js';

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** The person's day for a moment. Before dayStart (03:00) still belongs to the evening before. */
export function dayKey(date, dayStart = 3) {
  const d = new Date(date);
  if (d.getHours() < dayStart) d.setDate(d.getDate() - 1);
  return ymd(d);
}

/** The real moment a session happens on a day. Times before dayStart fall after midnight. */
export function sessionAt(key, hhmm, dayStart = 3) {
  const d = fromKey(key);
  const m = toMin(hhmm);
  if (m < dayStart * 60) d.setDate(d.getDate() + 1);
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d;
}

export const HANDLED = new Set(['done', 'partial', 'skipped']);
export const SOON = 60; // minutes before a session when it counts as "soon"
export const LATE = 30; // minutes after a session when "due" becomes "late"

const tickedCount = (rec) => (rec?.it ? Object.keys(rec.it).length : 0);

/**
 * Where one session stands on a day.
 * kind: done | partial | skipped | missed | future | upcoming | soon | due | late | none
 * 'none' means the session did not exist yet at that time (set up later that day).
 */
export function statusOf(st, key, s, now) {
  const ds = st.settings.dayStart;
  const rec = st.log[key]?.[s.id];
  const ticked = tickedCount(rec);
  const at = sessionAt(key, s.time, ds);
  if (rec?.st && HANDLED.has(rec.st)) return { kind: rec.st, at, done: rec.at, ticked };
  const today = dayKey(now, ds);
  if (!ticked && at.getTime() < (s.since || 0)) return { kind: 'none', at, ticked };
  if (key < today) return { kind: ticked ? 'partial' : 'missed', at, ticked };
  if (key > today) return { kind: 'future', at, ticked };
  const mins = Math.round((now - at) / 60000); // positive = late, negative = ahead
  const kind = mins < -SOON ? 'upcoming' : mins < 0 ? 'soon' : mins <= LATE ? 'due' : 'late';
  return { kind, at, mins, ticked };
}

/** Everything the Today screen needs, in one pass. */
export function overview(st, now) {
  const key = dayKey(now, st.settings.dayStart);
  const list = orderedSessions(st)
    .map((s) => ({ s, items: itemsOf(st, s), st: statusOf(st, key, s, now) }))
    .filter((x) => x.items.length > 0);
  const open = list.filter((x) => !HANDLED.has(x.st.kind) && x.st.kind !== 'none');
  // Most recent first: at dinner, dinner leads and a forgotten lunch waits behind it.
  const active = open.filter((x) => x.st.kind === 'due' || x.st.kind === 'late').sort((a, b) => b.st.at - a.st.at);
  const next = open.find((x) => x.st.kind === 'soon' || x.st.kind === 'upcoming') || null;
  let taken = 0;
  let total = 0;
  for (const x of list) {
    const rec = st.log[key]?.[x.s.id];
    for (const { e } of x.items) {
      total += e.qty;
      if (x.st.kind === 'done' || rec?.it?.[e.id]) taken += e.qty;
    }
  }
  const handled = list.filter((x) => HANDLED.has(x.st.kind));
  const counted = list.filter((x) => x.st.kind !== 'none');
  const kept = counted.filter((x) => x.st.kind === 'done');
  return {
    key,
    list,
    open,
    active,
    next,
    taken,
    total,
    handled: handled.length,
    counted: counted.length,
    kept: kept.length,
    // Every time dealt with (taken, partly taken or skipped): the day is closed.
    allDone: counted.length > 0 && open.length === 0,
    // Every time taken in full. Only this is "kept"; a skip closes the day without it.
    allKept: counted.length > 0 && kept.length === counted.length,
    fresh: list.length > 0 && counted.length === 0,
  };
}

/** The final word on one session for one day, for statistics. null = not expected. */
export function outcome(st, key, s, now, today = dayKey(now, st.settings.dayStart)) {
  if (!s.items.length || key > today) return null;
  const rec = st.log[key]?.[s.id];
  if (rec?.st) return rec.st;
  const ticked = tickedCount(rec) > 0;
  if (!ticked && sessionAt(key, s.time, st.settings.dayStart).getTime() < (s.since || 0)) return null;
  if (key < today) return ticked ? 'partial' : 'missed';
  return 'open';
}

export function dayResult(st, key, now) {
  const today = dayKey(now, st.settings.dayStart);
  const r = { key, exp: 0, done: 0, partial: 0, skipped: 0, missed: 0, open: 0 };
  for (const s of st.sessions) {
    const o = outcome(st, key, s, now, today);
    if (!o) continue;
    r.exp++;
    r[o]++;
  }
  r.complete = r.exp > 0 && r.missed === 0 && r.open === 0;
  r.perfect = r.complete && r.done === r.exp;
  return r;
}

/** The first day worth looking at: when the plan was set up. */
export function firstKey(st) {
  const since = Math.min(st.createdAt || Date.now(), ...st.sessions.map((s) => s.since || Date.now()));
  return dayKey(new Date(since), st.settings.dayStart);
}

/** Days in a row with nothing forgotten. Today joins the run once every time today is handled. */
export function streak(st, now) {
  const today = dayKey(now, st.settings.dayStart);
  const first = firstKey(st);
  let n = dayResult(st, today, now).complete ? 1 : 0;
  let d = addDays(fromKey(today), -1);
  for (let i = 0; i < 3650 && ymd(d) >= first; i++, d = addDays(d, -1)) {
    const r = dayResult(st, ymd(d), now);
    if (r.exp === 0) continue;
    if (!r.complete) break;
    n++;
  }
  return n;
}

export function bestStreak(st, now) {
  const today = dayKey(now, st.settings.dayStart);
  let best = 0;
  let run = 0;
  let d = fromKey(firstKey(st));
  for (let i = 0; i < 3650 && ymd(d) <= today; i++, d = addDays(d, 1)) {
    const r = dayResult(st, ymd(d), now);
    if (r.exp === 0) continue;
    if (r.complete) best = Math.max(best, ++run);
    else if (ymd(d) !== today) run = 0;
  }
  return best;
}

/** How much was taken over the last `days` days, overall and per session. */
export function adherence(st, now, days = 30) {
  const today = dayKey(now, st.settings.dayStart);
  const first = firstKey(st);
  const out = { exp: 0, got: 0, pct: null, per: {} };
  let d = fromKey(today);
  for (let i = 0; i < days && ymd(d) >= first; i++, d = addDays(d, -1)) {
    const key = ymd(d);
    for (const s of st.sessions) {
      const o = outcome(st, key, s, now, today);
      if (!o || o === 'open') continue;
      const p = (out.per[s.id] ||= { exp: 0, got: 0 });
      const v = o === 'done' ? 1 : o === 'partial' ? 0.5 : 0;
      out.exp++; out.got += v;
      p.exp++; p.got += v;
    }
  }
  if (out.exp) out.pct = out.got / out.exp;
  for (const p of Object.values(out.per)) p.pct = p.exp ? p.got / p.exp : null;
  return out;
}
