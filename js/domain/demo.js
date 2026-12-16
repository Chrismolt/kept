/** A sample plan with six weeks of believable history, for ?demo previews only. */
import { emptyState } from './model.js';
import { ymd, addDays, sessionAt, dayKey } from './schedule.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function demoState(now = new Date()) {
  const st = emptyState();
  const days = 45;
  const start = addDays(now, -days);
  st.createdAt = start.getTime();
  st.profile.name = 'Sam';
  st.meta.onboarded = true;
  st.meta.calId = 'c-demo';
  const supps = [
    ['d3', 'Vitamin D3', 'softgel', '#E9B526', 'With breakfast'],
    ['om', 'Omega-3', 'softgel', '#F0892B', 'With food'],
    ['pb', 'Probiotic', 'capsule', '#F3F0E8', ''],
    ['fe', 'Iron', 'tablet', '#D8432E', 'Not with coffee'],
    ['vc', 'Vitamin C', 'gummy', '#F0892B', ''],
    ['mg', 'Magnesium', 'capsule', '#A28BDB', ''],
    ['zn', 'Zinc', 'caplet', '#8A8F98', ''],
  ];
  for (const [id, name, form, color, note] of supps) st.supps[id] = { id, name, form, color, note, rx: false };
  st.sessions = [
    { id: 'morning', name: 'Breakfast', time: '07:30', icon: 'sunrise', since: st.createdAt,
      items: [{ id: 'e1', sid: 'd3', qty: 1 }, { id: 'e2', sid: 'om', qty: 2 }, { id: 'e3', sid: 'pb', qty: 1 }] },
    { id: 'lunch', name: 'Lunch', time: '12:45', icon: 'sun', since: st.createdAt,
      items: [{ id: 'e4', sid: 'fe', qty: 1 }, { id: 'e5', sid: 'vc', qty: 2 }] },
    { id: 'night', name: 'Bedtime', time: '21:30', icon: 'moon', since: st.createdAt,
      items: [{ id: 'e6', sid: 'mg', qty: 2 }, { id: 'e7', sid: 'zn', qty: 1 }] },
  ];
  const rnd = seeded(7);
  const today = dayKey(now, st.settings.dayStart);
  for (let d = new Date(start); ymd(d) < today; d = addDays(d, 1)) {
    const key = ymd(d);
    const day = {};
    for (const s of st.sessions) {
      const r = rnd();
      const odds = s.id === 'lunch' ? 0.8 : 0.93;
      const at = sessionAt(key, s.time, 3).getTime() + Math.round(rnd() * 40 - 5) * 60000;
      if (r < odds) day[s.id] = { st: 'done', at, it: Object.fromEntries(s.items.map((e) => [e.id, at])) };
      else if (r < odds + 0.03) day[s.id] = { st: 'skipped', at };
      else if (r < odds + 0.06) day[s.id] = { st: 'partial', at, it: { [s.items[0].id]: at } };
    }
    if (Object.keys(day).length) st.log[key] = day;
  }
  // Today: breakfast already done.
  const t = sessionAt(today, '07:30', 3);
  if (now > t) {
    const at = t.getTime() + 6 * 60000;
    st.log[today] = { morning: { st: 'done', at, it: { e1: at, e2: at, e3: at } } };
  }
  st.calendar = { addedAt: st.createdAt, sig: '', seq: 1, removed: [] };
  return st;
}
