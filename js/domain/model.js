/**
 * The data model: one plain, versioned JSON object, so it can move to a server
 * later without changing shape.
 *
 *  supps     { [id]: { id, name, form, color, note, rx } }        what is taken
 *  sessions  [ { id, name, time:'HH:MM', icon, since, items:[{ id, sid, qty }] } ]
 *  log       { 'YYYY-MM-DD': { [sessionId]: { st, at, it:{ [entryId]: ms } } } }
 *            st is 'done' | 'partial' | 'skipped', or absent while ticking items one by one.
 */
export const SCHEMA = 1;

export const FORMS = {
  capsule: { label: 'Capsule', one: 'capsule', many: 'capsules' },
  tablet: { label: 'Tablet', one: 'tablet', many: 'tablets' },
  caplet: { label: 'Caplet', one: 'caplet', many: 'caplets' },
  softgel: { label: 'Softgel', one: 'softgel', many: 'softgels' },
  powder: { label: 'Powder', one: 'scoop', many: 'scoops' },
  drops: { label: 'Drops', one: 'drop', many: 'drops' },
  gummy: { label: 'Gummy', one: 'gummy', many: 'gummies' },
};
export const FORM_KEYS = Object.keys(FORMS);
export const unit = (form, qty) => {
  const f = FORMS[form] || FORMS.capsule;
  return qty === 1 ? f.one : f.many;
};

export const SWATCHES = [
  '#E9B526', '#F0892B', '#D8432E', '#E7879F', '#A28BDB', '#5A7FD8',
  '#43ADA4', '#7DAF4B', '#2E7D50', '#C29A6B', '#8A8F98', '#F3F0E8',
];

export const ICONS = ['sunrise', 'sun', 'sunset', 'moon'];
export const ICON_NAMES = { sunrise: 'Morning', sun: 'Midday', sunset: 'Evening', moon: 'Night' };

export const toMin = (hhmm) => {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function iconForTime(hhmm) {
  const h = toMin(hhmm) / 60;
  if (h >= 4 && h < 11) return 'sunrise';
  if (h >= 11 && h < 16) return 'sun';
  if (h >= 16 && h < 21) return 'sunset';
  return 'moon';
}

export function uid(prefix = 'x') {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}-${r[0].toString(36)}${r[1].toString(36).slice(0, 4)}`;
}

export const DEFAULT_SETTINGS = {
  nagEvery: 15,      // minutes between repeat alerts
  nagCount: 2,       // how many repeats after the first alert
  sound: true,
  haptics: true,
  theme: 'system',   // 'system' | 'light' | 'dark'
  dayStart: 3,       // the day rolls over at 03:00, so a late-night dose still counts for "today"
  badge: false,
};

export function emptyState() {
  return {
    v: SCHEMA,
    createdAt: Date.now(),
    profile: { name: '' },
    supps: {},
    sessions: [],
    log: {},
    settings: { ...DEFAULT_SETTINGS },
    calendar: { addedAt: 0, sig: '', seq: 0, removed: [] },
    meta: { onboarded: false, setups: [], calId: uid('c'), tipsSeen: {} },
  };
}

/** Bring any saved state up to the current shape. */
export function migrate(s) {
  if (!s || typeof s !== 'object') return null;
  const base = emptyState();
  const out = { ...base, ...s };
  out.profile = { ...base.profile, ...(s.profile || {}) };
  out.settings = { ...base.settings, ...(s.settings || {}) };
  out.calendar = { ...base.calendar, ...(s.calendar || {}) };
  out.meta = { ...base.meta, ...(s.meta || {}) };
  out.meta.tipsSeen = { ...(out.meta.tipsSeen || {}) };
  out.supps = s.supps && typeof s.supps === 'object' ? s.supps : {};
  out.sessions = (Array.isArray(s.sessions) ? s.sessions : []).map((x) => ({
    icon: iconForTime(x.time),
    since: out.createdAt,
    items: [],
    ...x,
  }));
  out.log = s.log && typeof s.log === 'object' ? s.log : {};
  out.v = SCHEMA;
  return out;
}

export function newSession(name, time, at = Date.now()) {
  return { id: uid('s'), name, time, icon: iconForTime(time), since: at, items: [] };
}

/** The usual starting point: three meals. */
export function mealTemplate(at = Date.now()) {
  return [
    newSession('Breakfast', '08:00', at),
    newSession('Lunch', '12:30', at),
    newSession('Dinner', '19:00', at),
  ];
}

/** Sessions in the order they happen across the person's day (which starts at dayStart). */
export function orderedSessions(st) {
  const start = (st.settings?.dayStart ?? 3) * 60;
  return [...st.sessions].sort((a, b) => ((toMin(a.time) - start + 1440) % 1440) - ((toMin(b.time) - start + 1440) % 1440));
}

/** A session's items joined with their supplements: [{ e: entry, s: supplement }]. */
export function itemsOf(st, session) {
  return (session?.items || []).map((e) => ({ e, s: st.supps[e.sid] })).filter((x) => x.s);
}

export const pillCount = (st, session) => itemsOf(st, session).reduce((n, { e }) => n + e.qty, 0);

export const sessionsUsing = (st, sid) => orderedSessions(st).filter((s) => s.items.some((e) => e.sid === sid));

export function sortedSupps(st) {
  // Order of first appearance through the day, then anything not scheduled.
  const seen = new Map();
  orderedSessions(st).forEach((s, si) => s.items.forEach((e, ei) => {
    if (!seen.has(e.sid)) seen.set(e.sid, si * 100 + ei);
  }));
  return Object.values(st.supps).sort((a, b) => (seen.get(a.id) ?? 1e9) - (seen.get(b.id) ?? 1e9) || a.name.localeCompare(b.name));
}

export const findSession = (st, id) => st.sessions.find((s) => s.id === id);
