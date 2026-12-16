/**
 * Everything that records a dose, with its feedback (haptic, chime, confetti, toast).
 * Each change offers Undo, so a mis-tap never costs anything.
 */
import { update, getState } from '../core/store.js';
import { now } from '../core/time.js';
import { haptic, chime } from '../core/platform.js';
import { dayKey, overview } from '../domain/schedule.js';
import { findSession, itemsOf, pillCount } from '../domain/model.js';
import { toast, burst, announce, plural } from './kit.js';

const todayKey = (st) => dayKey(now(), st.settings.dayStart);

export function feedback(kind = 'light') {
  const st = getState();
  if (st?.settings.haptics) haptic(kind);
  if (kind === 'success' && st?.settings.sound) chime();
}

function restore(key, sid, prev) {
  update((d) => {
    if (prev) (d.log[key] ||= {})[sid] = prev;
    else if (d.log[key]) {
      delete d.log[key][sid];
      if (!Object.keys(d.log[key]).length) delete d.log[key];
    }
  });
  feedback('light');
}

function centre(el) {
  if (!el?.getBoundingClientRect) return null;
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

function celebrate(st0, s, key, at) {
  const colors = itemsOf(st0, s).map(({ s: p }) => p.color);
  const st = getState();
  // The big finish only when this tap completes a day where every time was taken in full.
  const finished = key === todayKey(st) && overview(st, now()).allKept && !overview(st0, now()).allKept;
  if (at) burst(at[0], at[1], finished ? [...colors, '#1E7A5A', '#F0C24B'] : colors, finished ? { count: 48, power: 1.35 } : {});
  feedback('success');
  return finished;
}

export function markDone(sid, { key, from } = {}) {
  const st0 = getState();
  const s = findSession(st0, sid);
  if (!s) return;
  const k = key || todayKey(st0);
  const prev = st0.log[k]?.[sid] ? structuredClone(st0.log[k][sid]) : null;
  const t = now().getTime();
  const at = centre(from);
  update((d) => {
    const day = (d.log[k] ||= {});
    const old = day[sid]?.it || {};
    day[sid] = { st: 'done', at: t, it: Object.fromEntries(s.items.map((e) => [e.id, old[e.id] || t])) };
  });
  const finished = celebrate(st0, s, k, at);
  announce(`${s.name}: marked as taken.`);
  toast(finished ? 'All kept for today. Well done.' : `${s.name} kept · ${plural(pillCount(st0, s), 'pill')}`, {
    icon: finished ? 'sparkle' : 'check', action: 'Undo', onAction: () => restore(k, sid, prev),
  });
}

export function tickItem(sid, eid, { key, from } = {}) {
  const st0 = getState();
  const s = findSession(st0, sid);
  if (!s) return;
  const k = key || todayKey(st0);
  const wasOn = !!st0.log[k]?.[sid]?.it?.[eid];
  const t = now().getTime();
  const at = centre(from);
  let completed = false;
  update((d) => {
    const day = (d.log[k] ||= {});
    const r = (day[sid] ||= { it: {} });
    r.it ||= {};
    if (wasOn) {
      delete r.it[eid];
      if (r.st) { delete r.st; delete r.at; }
    } else {
      r.it[eid] = t;
      if (r.st === 'skipped') { delete r.st; delete r.at; }
      if (s.items.every((e) => r.it[e.id])) {
        r.st = 'done';
        r.at = t;
        completed = true;
      }
    }
    if (!Object.keys(r.it).length && !r.st) delete day[sid];
    if (!Object.keys(day).length) delete d.log[k];
  });
  if (completed) {
    const finished = celebrate(st0, s, k, at);
    announce(`${s.name}: all taken.`);
    toast(finished ? 'All kept for today. Well done.' : `${s.name} kept`, { icon: finished ? 'sparkle' : 'check' });
  } else {
    feedback('light');
  }
}

export function skip(sid, { key } = {}) {
  const st0 = getState();
  const s = findSession(st0, sid);
  if (!s) return;
  const k = key || todayKey(st0);
  const prev = st0.log[k]?.[sid] ? structuredClone(st0.log[k][sid]) : null;
  update((d) => { (d.log[k] ||= {})[sid] = { st: 'skipped', at: now().getTime() }; });
  feedback('light');
  announce(`${s.name}: skipped.`);
  toast(`${s.name} skipped this time`, { icon: 'skip', action: 'Undo', onAction: () => restore(k, sid, prev) });
}

/** Close a time with only the ticked items taken. */
export function finishPartial(sid, { key } = {}) {
  const st0 = getState();
  const s = findSession(st0, sid);
  if (!s) return;
  const k = key || todayKey(st0);
  const prev = st0.log[k]?.[sid] ? structuredClone(st0.log[k][sid]) : null;
  update((d) => {
    const r = ((d.log[k] ||= {})[sid] ||= { it: {} });
    r.st = 'partial';
    r.at = now().getTime();
  });
  feedback('light');
  toast(`${s.name}: saved the ones you took`, { icon: 'check', action: 'Undo', onAction: () => restore(k, sid, prev) });
}

export function clearRecord(sid, { key } = {}) {
  const st0 = getState();
  const s = findSession(st0, sid);
  const k = key || todayKey(st0);
  const prev = st0.log[k]?.[sid] ? structuredClone(st0.log[k][sid]) : null;
  if (!prev) return;
  restore(k, sid, null);
  toast(`${s?.name || 'That time'} is open again`, { icon: 'undo', action: 'Undo', onAction: () => restore(k, sid, prev) });
}
