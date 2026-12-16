/**
 * Setup links. A whole plan travels inside the link's #fragment, which browsers
 * never send to a server, so no health data is stored or seen anywhere else.
 *
 * Payload (compact on purpose, links stay short):
 *   { k:'kept', v:1, id, n:name,
 *     p:[[name, form, color, note, rx]],          supplements
 *     s:[[name, 'HH:MM', icon, [[p-index, qty]]]], sessions
 *     r:[nagEvery, nagCount],                      repeat alerts
 *     c:calId,                                     optional; sessions may carry their id as a 5th field
 *     h:{…} }                                      optional; moving from Safari to the Home Screen (handoffPayload)
 * Code: 'z' + base64url(deflate-raw(JSON)), or 'j' + base64url(JSON) where compression is missing.
 */
import { b64urlEncode, b64urlDecode, deflate, inflate } from '../core/bytes.js';
import { FORMS, ICONS, emptyState, orderedSessions, sortedSupps } from './model.js';
import { HANDLED, fromKey } from './schedule.js';
import { calendarSig, calendarState } from './calendar.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const ID = /^[A-Za-z0-9_-]{4,24}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SIG = /^[0-9a-z]{0,16}$/; // calendarSig: a 32-bit fingerprint in base 36
const TIP = /^[a-z][A-Za-z]{0,19}$/;
const THEMES = ['system', 'light', 'dark'];
const STATUS = ['', ...HANDLED];

export function newSetupId() {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return (r[0].toString(36) + r[1].toString(36)).slice(0, 10);
}

/** Today's plan as a setup payload. Reuses the plan's setup id so calendar events stay matched. */
export function planPayload(st, id) {
  const supps = sortedSupps(st);
  const index = new Map(supps.map((s, i) => [s.id, i]));
  return {
    k: 'kept',
    v: 1,
    id: id || st.meta.setups.at(-1) || newSetupId(),
    n: st.profile.name || '',
    p: supps.map((s) => [s.name, s.form, s.color, s.note || '', s.rx ? 1 : 0]),
    s: orderedSessions(st).map((s) => [
      s.name, s.time, s.icon,
      s.items.filter((e) => index.has(e.sid)).map((e) => [index.get(e.sid), e.qty]),
      s.id,
    ]),
    r: [st.settings.nagEvery, st.settings.nagCount],
    c: st.meta.calId,
  };
}

/**
 * Moving from Safari to the Home Screen on the same iPhone. The Home Screen app gets storage of
 * its own, so once set up, Safari's Kept keeps this next to the plan in its address (main.js),
 * and the app takes it over when it first opens (applyHandoff): setup done, the reminders'
 * state, settings, tips seen, when each time started, and the ticks of the last `days` days
 * that have any. Links from "Share your plan" never carry it.
 * Moments are whole seconds. Times and items are positions in the plan's s (and in each time's
 * items), so the ids the Home Screen app gives them line up.
 *   a: createdAt          w: [since], one per time      e: [sound, haptics, theme, dayStart, badge]
 *   t: [tip seen]         c: 0 | [addedAt, seq, inSync, sig, [[id, name, 'HH:MM']] removed]
 *   l: [['YYYY-MM-DD', [[time, status, at, [item | [item, ts]]]]]]   (a bare item was ticked at `at`)
 */
export const LOG_DAYS = 62;
const sec = (ms) => Math.round((ms || 0) / 1000);

export function handoffPayload(st, days = LOG_DAYS) {
  const sessions = orderedSessions(st);
  const items = sessions.map((s) => s.items.filter((e) => st.supps[e.sid])); // as in planPayload
  const all = Object.keys(st.log).filter((k) => DAY.test(k)).sort();
  const keys = all.slice(-days);
  // When older ticks stay behind, the history starts at the first day that travels,
  // so the Home Screen app doesn't count those older days as missed.
  const floor = keys.length < all.length ? fromKey(keys[0]).setHours(st.settings.dayStart, 0, 0, 0) : 0;
  const from = (ms) => sec(Math.max(ms || 0, floor));
  const { calendar: cal, settings: set } = st;
  const inSync = calendarState(st) === 'ok';
  return {
    a: from(st.createdAt),
    w: sessions.map((s) => from(s.since)),
    e: [set.sound ? 1 : 0, set.haptics ? 1 : 0, set.theme, set.dayStart, set.badge ? 1 : 0],
    t: Object.keys(st.meta.tipsSeen || {}).filter((k) => st.meta.tipsSeen[k] && TIP.test(k)),
    c: cal.addedAt
      ? [sec(cal.addedAt), cal.seq || 0, inSync ? 1 : 0, inSync ? '' : cal.sig || '', (cal.removed || []).map((x) => [x.id, x.name, x.time])]
      : 0,
    l: keys.map((key) => [key, sessions.flatMap((s, si) => {
      const rec = st.log[key][s.id];
      if (!rec) return [];
      const status = HANDLED.has(rec.st) && rec.at ? rec.st : '';
      const at = status ? sec(rec.at) : 0;
      const ticks = items[si].flatMap((e, j) => {
        const ts = sec(rec.it?.[e.id]);
        if (!ts) return [];
        return ts === at ? [j] : [[j, ts]];
      });
      return status || ticks.length ? [[si, status, at, ticks]] : [];
    })]).filter(([, recs]) => recs.length),
  };
}

/** The Home Screen app's first start: the plan as applySetup made it, then everything else Safari's Kept had. */
export function applyHandoff(base, h) {
  const st = structuredClone(base);
  const ms = (s) => s * 1000;
  const [sound, haptics, theme, dayStart, badge] = h.e;
  Object.assign(st.settings, { sound: !!sound, haptics: !!haptics, theme, dayStart, badge: !!badge });
  st.createdAt = ms(h.a);
  st.sessions.forEach((s, i) => { if (h.w[i]) s.since = ms(h.w[i]); });
  st.log = {};
  for (const [key, recs] of h.l) {
    for (const [si, status, at, ticks] of recs) {
      const s = st.sessions[si];
      const rec = status ? { st: status, at: ms(at) } : {};
      if (ticks.length) rec.it = Object.fromEntries(ticks.map((x) => (Array.isArray(x) ? [s.items[x[0]].id, ms(x[1])] : [s.items[x].id, ms(at)])));
      if (rec.st || rec.it) (st.log[key] ||= {})[s.id] = rec;
    }
  }
  if (h.c) {
    const [addedAt, seq, inSync, sig, removed] = h.c;
    st.calendar = { addedAt: ms(addedAt), sig, seq, removed: removed.map(([id, name, time]) => ({ id, name, time })) };
    // In step with Calendar back in Safari, so in step here too: same times, same events.
    if (inSync) st.calendar.sig = calendarSig(st);
  }
  st.meta.onboarded = true;
  st.meta.tipsSeen = Object.fromEntries(h.t.map((k) => [k, true]));
  return st;
}

export async function encodeSetup(payload) {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream === 'function') {
    try { return 'z' + b64urlEncode(await deflate(json)); } catch { /* fall back */ }
  }
  return 'j' + b64urlEncode(json);
}

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/** Checks every field; anything unexpected rejects the whole link. */
export function validate(pl) {
  const bad = (why) => { throw new Error(`Invalid setup: ${why}`); };
  if (!pl || pl.k !== 'kept' || pl.v !== 1) bad('kind');
  if (typeof pl.id !== 'string' || !ID.test(pl.id)) bad('id');
  if (!Array.isArray(pl.p) || pl.p.length > 60) bad('supplements');
  if (!Array.isArray(pl.s) || pl.s.length < 1 || pl.s.length > 12) bad('times');
  const p = pl.p.map((x) => {
    if (!Array.isArray(x)) bad('supplement');
    const [name, form, color, note, rx] = x;
    const n = clean(name, 60);
    if (!n) bad('name');
    if (!(form in FORMS)) bad('form');
    if (typeof color !== 'string' || !COLOR.test(color)) bad('color');
    return [n, form, color.toUpperCase(), clean(note, 120), rx ? 1 : 0];
  });
  const seen = new Set();
  const s = pl.s.map((x) => {
    if (!Array.isArray(x)) bad('time');
    const [name, time, icon, items, sid] = x;
    const n = clean(name, 30);
    if (!n) bad('time name');
    if (typeof time !== 'string' || !TIME.test(time)) bad('clock');
    if (!ICONS.includes(icon)) bad('icon');
    if (!Array.isArray(items) || items.length > 40) bad('items');
    const its = items.map((it) => {
      if (!Array.isArray(it) || !int(it[0], 0, p.length - 1) || !int(it[1], 1, 20)) bad('item');
      return [it[0], it[1]];
    });
    const keep = typeof sid === 'string' && ID.test(sid) && !seen.has(sid);
    if (keep) seen.add(sid);
    return keep ? [n, time, icon, its, sid] : [n, time, icon, its];
  });
  let r = [15, 2];
  if (Array.isArray(pl.r) && int(pl.r[0], 5, 120) && int(pl.r[1], 0, 6)) r = [pl.r[0], pl.r[1]];
  const c = typeof pl.c === 'string' && ID.test(pl.c) ? pl.c : null;
  const out = { k: 'kept', v: 1, id: pl.id, n: clean(pl.n, 40), p, s, r, c };
  if (pl.h !== undefined) {
    // Anything off here drops only the move-over part: the plan itself still works.
    try { out.h = validHandoff(pl.h, s); } catch (err) { console.warn(err); }
  }
  return out;
}

const secs = (v) => Number.isInteger(v) && v >= 1e9 && v < 5e9; // 2001 to 2128, in seconds
const flag = (v) => v === 0 || v === 1;

/** Checks the Safari-to-Home-Screen part against the plan it came with. */
function validHandoff(h, s) {
  const bad = (why) => { throw new Error(`Invalid move-over: ${why}`); };
  if (!h || typeof h !== 'object' || Array.isArray(h)) bad('kind');
  if (!secs(h.a)) bad('created');
  if (!Array.isArray(h.w) || h.w.length !== s.length || !h.w.every((v) => v === 0 || secs(v))) bad('since');
  const e = h.e;
  if (!Array.isArray(e) || e.length !== 5 || !flag(e[0]) || !flag(e[1]) || !THEMES.includes(e[2]) || !int(e[3], 0, 5) || !flag(e[4])) bad('settings');
  if (!Array.isArray(h.t) || h.t.length > 12 || !h.t.every((k) => typeof k === 'string' && TIP.test(k))) bad('tips');
  let c = 0;
  if (h.c !== 0) {
    if (!Array.isArray(h.c) || h.c.length !== 5) bad('calendar');
    const [addedAt, seq, inSync, sig, removed] = h.c;
    if (!secs(addedAt) || !int(seq, 0, 1e6) || !flag(inSync) || typeof sig !== 'string' || !SIG.test(sig)) bad('calendar');
    if (!Array.isArray(removed) || removed.length > 24) bad('removed');
    c = [addedAt, seq, inSync, sig, removed.map((x) => {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !ID.test(x[0]) || typeof x[2] !== 'string' || !TIME.test(x[2])) bad('removed');
      return [x[0], clean(x[1], 30), x[2]];
    })];
  }
  if (!Array.isArray(h.l) || h.l.length > 400) bad('log');
  const l = h.l.map((day) => {
    if (!Array.isArray(day) || typeof day[0] !== 'string' || !DAY.test(day[0]) || !Array.isArray(day[1]) || day[1].length > s.length) bad('day');
    return [day[0], day[1].map((r) => {
      if (!Array.isArray(r) || r.length !== 4 || !int(r[0], 0, s.length - 1)) bad('record');
      const [si, status, at, ticks] = r;
      const n = s[si][3].length;
      if (!STATUS.includes(status) || !(status ? secs(at) : at === 0) || !Array.isArray(ticks) || ticks.length > n) bad('record');
      return [si, status, at, ticks.map((x) => {
        if (Array.isArray(x) && x.length === 2 && int(x[0], 0, n - 1) && secs(x[1])) return [x[0], x[1]];
        if (at > 0 && int(x, 0, n - 1)) return x;
        return bad('tick');
      })];
    })];
  });
  return { a: h.a, w: [...h.w], e: [...e], t: [...h.t], c, l };
}

export async function decodeSetup(code) {
  if (typeof code !== 'string' || code.length < 8 || code.length > 30000) throw new Error('Invalid setup: length');
  const body = b64urlDecode(code.slice(1));
  let bytes;
  if (code[0] === 'z') bytes = await inflate(body);
  else if (code[0] === 'j') bytes = body;
  else throw new Error('Invalid setup: format');
  return validate(JSON.parse(new TextDecoder().decode(bytes)));
}

export function setupLink(code) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = `setup=${code}`;
  return url.href;
}

/**
 * Put a setup into the state. Ids are derived from the setup id, so the same link
 * opened in Safari and in the Home Screen app produces the same calendar events.
 * Times with the same name as an existing time keep their identity (and calendar event).
 */
export function applySetup(base, pl, at = Date.now()) {
  const st = base ? structuredClone(base) : emptyState();
  const tag = pl.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 6);
  if (!st.sessions.length && !st.calendar.addedAt) st.meta.calId = pl.c || `c-${tag}`;
  const previous = new Map(st.sessions.map((s) => [s.name.trim().toLowerCase(), s]));
  st.supps = {};
  pl.p.forEach(([name, form, color, note, rx], i) => {
    const id = `p-${tag}-${i}`;
    st.supps[id] = { id, name, form, color, note, rx: !!rx };
  });
  st.sessions = pl.s.map(([name, time, icon, items, linkId], i) => {
    const key = name.trim().toLowerCase();
    const prev = previous.get(key);
    previous.delete(key);
    return {
      id: prev?.id || linkId || `s-${tag}-${i}`,
      name,
      time,
      icon,
      since: prev?.since ?? at,
      items: items.map(([pi, qty], j) => ({ id: `e-${tag}-${i}-${j}`, sid: `p-${tag}-${pi}`, qty })),
    };
  });
  if (st.calendar.addedAt) {
    for (const s of previous.values()) st.calendar.removed.push({ id: s.id, name: s.name, time: s.time });
  }
  if (pl.n && !st.profile.name) st.profile.name = pl.n;
  st.settings.nagEvery = pl.r[0];
  st.settings.nagCount = pl.r[1];
  st.meta.setups = [...new Set([...(st.meta.setups || []), pl.id])];
  return st;
}
