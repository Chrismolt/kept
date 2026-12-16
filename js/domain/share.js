/**
 * Setup links. A whole plan travels inside the link's #fragment, which browsers
 * never send to a server, so no health data is stored or seen anywhere else.
 *
 * Payload (compact on purpose, links stay short):
 *   { k:'kept', v:1, id, n:name,
 *     p:[[name, form, color, note, rx]],          supplements
 *     s:[[name, 'HH:MM', icon, [[p-index, qty]]]], sessions
 *     r:[nagEvery, nagCount],                      repeat alerts
 *     c:calId }                                    optional; sessions may carry their id as a 5th field
 * Code: 'z' + base64url(deflate-raw(JSON)), or 'j' + base64url(JSON) where compression is missing.
 */
import { b64urlEncode, b64urlDecode, deflate, inflate } from '../core/bytes.js';
import { FORMS, ICONS, emptyState, orderedSessions, sortedSupps } from './model.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const ID = /^[A-Za-z0-9_-]{4,24}$/;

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
  return { k: 'kept', v: 1, id: pl.id, n: clean(pl.n, 40), p, s, r, c };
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
