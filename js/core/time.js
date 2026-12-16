/** Clock and human-friendly time formatting. */
const params = new URLSearchParams(location.search);

// Preview helper: ?at=13:05 (or a full ISO date) pins the clock, for demos and screenshots.
let offset = 0;
const pinned = params.get('at');
if (pinned) {
  const base = new Date();
  let target = null;
  if (/^\d{1,2}:\d{2}$/.test(pinned)) {
    const [h, m] = pinned.split(':').map(Number);
    target = new Date(base);
    target.setHours(h, m, 0, 0);
  } else if (!Number.isNaN(Date.parse(pinned))) {
    target = new Date(pinned);
  }
  if (target) offset = target.getTime() - base.getTime();
}
export const now = () => new Date(Date.now() + offset);

const pad = (n) => String(n).padStart(2, '0');
const locale = navigator.language || 'en-GB';

let cycle = 'h23';
try { cycle = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle || 'h23'; } catch { /* keep 24h */ }
export const uses12h = cycle === 'h12' || cycle === 'h11';

/** "08:00" → "8:00" (or "8:00 AM" where the phone uses a 12-hour clock). */
export function clock(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (uses12h) return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
  return `${h}:${pad(m)}`;
}
export const clockOf = (d) => clock(`${d.getHours()}:${d.getMinutes()}`);
export const hhmmOf = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** 75 → "1 h 15 min" */
export function duration(mins) {
  const m = Math.max(0, Math.round(mins));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

const fmt = (opts) => { try { return new Intl.DateTimeFormat(locale, opts); } catch { return new Intl.DateTimeFormat('en-GB', opts); } };
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fDay = fmt({ day: 'numeric', month: 'short' });
const fMonth = fmt({ month: 'long', year: 'numeric' });
const fWeekday = fmt({ weekday: 'narrow' });
export const longDate = (d) => fLong.format(d);
export const shortDate = (d) => fDay.format(d);
export const monthTitle = (d) => fMonth.format(d);
export const weekdayLetter = (d) => fWeekday.format(d);

export function greeting(d) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 23) return 'Good evening';
  return 'Hello';
}

/** First day of the week for this locale: 1 = Monday … 7 = Sunday. */
export function firstWeekday() {
  try {
    const loc = new Intl.Locale(locale);
    const info = typeof loc.getWeekInfo === 'function' ? loc.getWeekInfo() : loc.weekInfo;
    if (info?.firstDay) return info.firstDay;
  } catch { /* fall through */ }
  return /^en-(US|CA)|^(ja|ko|zh|he|pt-BR)/.test(locale) ? 7 : 1;
}
