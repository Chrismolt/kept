/**
 * Reminders through the phone's own Calendar.
 *
 * A web page cannot ring the phone when it is closed, but Calendar can. Each time of day
 * becomes one repeating event with several alerts: on time, then every few minutes after.
 * Tested on iOS 26: positive alert offsets work, each repeat replaces the previous banner,
 * and re-adding an event with the same UID and a newer DTSTAMP updates it in place.
 */
import { orderedSessions, itemsOf, unit, pillCount } from './model.js';
import { dayKey, sessionAt, addDays, ymd } from './schedule.js';
import { b64urlEncode, fingerprint } from '../core/bytes.js';

export function alarmOffsets(settings) {
  const out = [0];
  for (let i = 1; i <= settings.nagCount; i++) out.push(i * settings.nagEvery);
  return out;
}

/** No emoji here: iOS 26 shows a leading emoji as a broken "?" box in Calendar. */
export const eventTitle = (st, s) => `${s.name} pills · ${pillCount(st, s)} to take`;

const scheduled = (st) => orderedSessions(st).filter((s) => s.items.length && itemsOf(st, s).length);

/** Changes whenever anything that appears in the calendar changes. */
export function calendarSig(st) {
  return fingerprint(JSON.stringify([
    scheduled(st).map((s) => [s.id, s.name, s.time, itemsOf(st, s).map(({ e, s: p }) => [p.name, p.form, p.note, e.qty])]),
    st.settings.nagEvery,
    st.settings.nagCount,
  ]));
}

/** 'none' (never added) | 'ok' | 'stale' (plan changed since it was added) */
export function calendarState(st) {
  if (!st.calendar.addedAt) return 'none';
  if (st.calendar.sig !== calendarSig(st) || st.calendar.removed?.length) return 'stale';
  return 'ok';
}

const pad = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const text = (v) => String(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545 line folding: at most 75 bytes per line, never splitting a character. */
const enc = new TextEncoder();
function fold(line) {
  if (enc.encode(line).length <= 75) return line;
  const parts = [];
  let cur = '';
  let len = 0;
  let limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (len + n > limit) {
      parts.push(cur);
      cur = '';
      len = 0;
      limit = 74; // continuation lines start with a space
    }
    cur += ch;
    len += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export const eventUid = (st, sessionId) => `kept-${st.meta.calId}-${sessionId}@kept.app`;

function describe(st, s, link) {
  const lines = itemsOf(st, s).map(({ e, s: p }) => `• ${p.name} — ${e.qty} ${unit(p.form, e.qty)}${p.note ? ` (${p.note})` : ''}`);
  lines.push('', link ? `Tick them off in Kept: ${link}` : 'Tick them off in Kept on your Home Screen.');
  return lines.join('\n');
}

/**
 * Build the .ics text.
 *  link    — a URL that opens this session in Kept (only useful from Safari, see main.js)
 *  remove  — sessions to send as "delete me" updates: same UID, no alerts
 */
export function buildICS(st, { now = new Date(), link = null, remove = [] } = {}) {
  const ds = st.settings.dayStart;
  const today = dayKey(now, ds);
  const stamp = utc(now);
  const seq = (st.calendar.seq || 0) + 1;
  const offsets = alarmOffsets(st.settings);
  const out = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kept//Kept reminders 1.0//EN',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Kept',
  ];
  const event = (id, title, start, body, alarms, url) => {
    const end = new Date(start.getTime() + 15 * 60000);
    out.push('BEGIN:VEVENT', `UID:${eventUid(st, id)}`, `DTSTAMP:${stamp}`, `SEQUENCE:${seq}`,
      `DTSTART:${local(start)}`, `DTEND:${local(end)}`, 'RRULE:FREQ=DAILY',
      `SUMMARY:${text(title)}`, `DESCRIPTION:${text(body)}`);
    if (url) out.push(`URL:${url}`);
    out.push('TRANSP:TRANSPARENT', 'CATEGORIES:Health');
    for (const m of alarms) {
      out.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(title)}`, `TRIGGER:${m ? `PT${m}M` : 'PT0S'}`, 'END:VALARM');
    }
    out.push('END:VEVENT');
  };
  for (const s of scheduled(st)) {
    // Start at the next occurrence, so adding them never sets off an alert for a time already past.
    let start = sessionAt(today, s.time, ds);
    if (start < now) start = sessionAt(ymd(addDays(start, 1)), s.time, 0);
    const url = link ? link(s) : null;
    event(s.id, eventTitle(st, s), start, describe(st, s, url), offsets, url);
  }
  for (const r of remove) {
    const start = sessionAt(today, r.time, ds);
    event(r.id, `${r.name} pills (no longer needed)`, start,
      'Kept no longer uses this time. Tap “Delete Event” to remove it.', [], null);
  }
  out.push('END:VCALENDAR');
  return out.map(fold).join('\r\n') + '\r\n';
}

/**
 * Hand the file to the phone. With the service worker in control, navigating to a
 * virtual .ics URL makes iOS show its native "Add to Calendar" sheet over the app.
 * Elsewhere the file downloads, and the computer's calendar app opens it.
 */
export function openCalendarFile(ics) {
  if (navigator.serviceWorker?.controller) {
    const d = b64urlEncode(enc.encode(ics));
    location.href = new URL(`calendar/kept-reminders.ics?d=${d}`, document.baseURI).href;
    return 'sheet';
  }
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kept-reminders.ics';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'download';
}
