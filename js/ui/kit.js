/**
 * Shared interface pieces: icons, pill pictures, colour, the time-of-day sky,
 * the sun arc, bottom sheets, toasts, confetti and screen-reader announcements.
 */
import { html, raw, patch } from '../core/dom.js';
import { reduceMotion } from '../core/platform.js';
import { clock } from '../core/time.js';
import { toMin } from '../domain/model.js';
import { HANDLED } from '../domain/schedule.js';

/* ───────────────────────── Icons (24-unit grid, stroked) ───────────────────────── */
const P = {
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  plusMinus: '<path d="M12 4.5v8M8 8.5h8M8 17.5h8"/>',
  chevR: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  chevL: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  chevD: '<path d="M5.5 9.5L12 16l6.5-6.5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.1M12 19.1v2.1M5.5 5.5L7 7M17 17l1.5 1.5M2.8 12h2.1M19.1 12h2.1M5.5 18.5L7 17M17 7l1.5-1.5"/>',
  sunrise: '<path d="M2.8 17.5h18.4"/><path d="M7 17.5a5 5 0 0 1 10 0"/><path d="M12 3.2v6M9.3 5.8L12 3.2l2.7 2.6"/><path d="M4.4 12.6l1.6 1M19.6 12.6l-1.6 1"/><path d="M8 21h8"/>',
  sunset: '<path d="M2.8 17.5h18.4"/><path d="M7 17.5a5 5 0 0 1 10 0"/><path d="M12 3.2v6M9.3 6.6L12 9.2l2.7-2.6"/><path d="M4.4 12.6l1.6 1M19.6 12.6l-1.6 1"/><path d="M8 21h8"/>',
  moon: '<path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/>',
  today: '<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 15.2l2 2 4-4.2"/>',
  plan: '<g transform="rotate(-45 12 12)"><rect x="2.8" y="8.2" width="18.4" height="7.6" rx="3.8"/><path d="M12 8.2v7.6"/></g>',
  history: '<rect x="4" y="12" width="3.6" height="8" rx="1.2"/><rect x="10.2" y="5" width="3.6" height="15" rx="1.2"/><rect x="16.4" y="9" width="3.6" height="11" rx="1.2"/>',
  settings: '<path d="M4 7.5h9.5M17.5 7.5H20M4 16.5h2.5M10.5 16.5H20"/><circle cx="15.5" cy="7.5" r="2.2"/><circle cx="8.5" cy="16.5" r="2.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  calendarCheck: '<rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 15.2l2 2 4-4.2"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2.1H4.4z"/><path d="M10 20.8a2.1 2.1 0 0 0 4 0"/>',
  bellRing: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2.1H4.4z"/><path d="M10 20.8a2.1 2.1 0 0 0 4 0"/><path d="M3 8.5a9 9 0 0 1 2.6-4.6M21 8.5a9 9 0 0 0-2.6-4.6"/>',
  share: '<path d="M12 14.5V3.5M8 7l4-3.5L16 7"/><path d="M8.5 10.5H7.2a2.7 2.7 0 0 0-2.7 2.7v4.6a2.7 2.7 0 0 0 2.7 2.7h9.6a2.7 2.7 0 0 0 2.7-2.7v-4.6a2.7 2.7 0 0 0-2.7-2.7h-1.3"/>',
  addSquare: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  bookmark: '<path d="M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v15.5L12 16.6l-5.5 3.9V5A1.5 1.5 0 0 1 8 3.5z"/>',
  dots: '<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  trash: '<path d="M4.5 7h15M10 4h4M6.5 7l1 12.3A1.7 1.7 0 0 0 9.2 21h5.6a1.7 1.7 0 0 0 1.7-1.7l1-12.3"/><path d="M10 11v6M14 11v6"/>',
  pencil: '<path d="M15.3 4.7l4 4L8.8 19.2H4.8v-4z"/><path d="M13.3 6.7l4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.5V12l3 2"/>',
  sprout: '<path d="M12 20.5v-8"/><path d="M12 12.5c0-4.2 3-6.8 7.2-6.8 0 4.2-3 6.8-7.2 6.8z"/><path d="M12 14.8c0-3.1-2.3-5.2-5.6-5.2 0 3.1 2.3 5.2 5.6 5.2z"/>',
  undo: '<path d="M9 6.5L4.5 11 9 15.5"/><path d="M5 11h9.5a5 5 0 0 1 0 10H12"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".7" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.6"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  skip: '<path d="M6 6.2l8 5.8-8 5.8z"/><path d="M17.5 6v12"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.6 4.2v4.3h-4.3"/>',
  person: '<circle cx="12" cy="8.4" r="3.8"/><path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0"/>',
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M10.5 18.5h3"/>',
  sound: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  vibrate: '<rect x="8" y="4" width="8" height="16" rx="2.2"/><path d="M4.8 8.5v7M19.2 8.5v7M2.2 10.5v3M21.8 10.5v3"/>',
  theme: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4a8.6 8.6 0 0 1 0 17.2z" fill="currentColor"/>',
  flame: '<path d="M12 21.2c-3.9 0-6.7-2.7-6.7-6.3 0-3.4 2.4-5.6 3.8-7.6.4 1.6 1.3 2.7 2.4 3.2.3-3.2 1.9-6 3.9-7.7.1 3.1 1.6 4.8 2.6 6.5.6 1.1 1 2.4 1 3.8 0 4.6-3.1 8.1-7 8.1z"/>',
  food: '<path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10"/><path d="M17.5 21V3c-2 1-3.6 3.6-3.6 7.2 0 2 1 3.2 3.6 3.2"/>',
  safari: '<circle cx="12" cy="12" r="8.6"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 11.5a3.5 3.5 0 0 0 1 7z"/>',
  sunHorizon: '<path d="M3 17h18M7.5 17a4.5 4.5 0 0 1 9 0"/>',
  arrowR: '<path d="M4.5 12h14M13.5 6.5L19 12l-5.5 5.5"/>',
};
export const icon = (name, cls = '') => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[name] || ''}</svg>`);

/* ───────────────────────── Colour ───────────────────────── */
const rgb = (h) => {
  const n = parseInt(String(h).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => {
  const A = rgb(a);
  const B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
};
export const lighten = (c, t) => mix(c, '#ffffff', t);
export const darken = (c, t) => mix(c, '#000000', t);
export function luminance(c) {
  const [r, g, b] = rgb(c).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const TONES = {
  sunrise: ['#F09A3E', '#C7741D'],
  sun: ['#E9B423', '#B58A00'],
  sunset: ['#E26D4F', '#C44F33'],
  moon: ['#5865C9', '#4450B8'],
};

/* ───────────────────────── Pill pictures (48-unit) ───────────────────────── */
const ART = {
  capsule(c) {
    const pale = luminance(c) > 0.75;
    const body = pale ? darken(c, 0.06) : c;
    const cap = pale ? '#FFFFFF' : lighten(c, 0.78);
    const edge = darken(body, 0.24);
    return `<g transform="rotate(-38 24 24)">
      <rect x="5" y="16.5" width="38" height="18" rx="9" fill="#000" fill-opacity=".10"/>
      <rect x="5" y="15" width="38" height="18" rx="9" fill="${cap}" stroke="${darken(cap, 0.16)}" stroke-width="1"/>
      <path d="M24.5 15H14a9 9 0 0 0 0 18h10.5z" fill="${body}" stroke="${edge}" stroke-width="1"/>
      <path d="M24.5 15.6v16.8" stroke="${edge}" stroke-opacity=".35" stroke-width="1"/>
      <rect x="9" y="18.2" width="29" height="3.4" rx="1.7" fill="#fff" fill-opacity=".6"/>
      <path d="M8.2 27.5A9 9 0 0 0 14 32.4h20a9 9 0 0 0 5.8-4.9" fill="none" stroke="#000" stroke-opacity=".07" stroke-width="2.4"/>
    </g>`;
  },
  tablet(c) {
    const edge = darken(c, 0.22);
    return `<ellipse cx="24" cy="26.8" rx="16.2" ry="15.2" fill="${edge}"/>
      <circle cx="24" cy="24" r="16" fill="${c}"/>
      <circle cx="24" cy="24" r="12.6" fill="${lighten(c, 0.14)}"/>
      <path d="M13.2 24h21.6" stroke="${edge}" stroke-opacity=".5" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M14.5 17.5a12 12 0 0 1 8.5-6" stroke="#fff" stroke-opacity=".75" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  },
  caplet(c) {
    const edge = darken(c, 0.22);
    return `<g transform="rotate(-24 24 24)">
      <rect x="5" y="16.4" width="38" height="19" rx="9.5" fill="${edge}"/>
      <rect x="5" y="14.5" width="38" height="18.5" rx="9.25" fill="${c}"/>
      <rect x="8.5" y="17" width="31" height="13.4" rx="6.7" fill="${lighten(c, 0.14)}"/>
      <path d="M24 17.6v12.2" stroke="${edge}" stroke-opacity=".5" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M12 20h8.5" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round"/>
    </g>`;
  },
  softgel(c) {
    return `<g transform="rotate(-30 24 24)">
      <ellipse cx="24" cy="25.6" rx="17.5" ry="11.8" fill="#000" fill-opacity=".10"/>
      <ellipse cx="24" cy="24" rx="17.5" ry="11.8" fill="${c}" stroke="${darken(c, 0.22)}" stroke-opacity=".55"/>
      <ellipse cx="25" cy="27.6" rx="14" ry="6.6" fill="${darken(c, 0.2)}" fill-opacity=".28"/>
      <ellipse cx="17.6" cy="19.4" rx="8.4" ry="3.3" fill="#fff" fill-opacity=".8"/>
      <ellipse cx="31.5" cy="28.6" rx="3.2" ry="1.4" fill="#fff" fill-opacity=".4"/>
    </g>`;
  },
  powder(c) {
    return `<path d="M33.5 25.5l9-6.2" stroke="#B4BEC4" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M5.5 24.5h29a14.5 14.5 0 0 1-29 0z" fill="#E6EBEE" stroke="#B4BEC4" stroke-width="1"/>
      <path d="M7 24.5c1.6-6.8 6.8-10 13-10s11.4 3.2 13 10z" fill="${c}"/>
      <path d="M11.8 21.3c2.1-3 4.8-4.2 7.4-4.2" stroke="#fff" stroke-opacity=".6" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M5.5 24.5h29" stroke="#B4BEC4" stroke-width="1.2"/>`;
  },
  drops(c) {
    return `<path d="M24 5.5c7.2 9 12.8 15.6 12.8 22.6a12.8 12.8 0 0 1-25.6 0C11.2 21.1 16.8 14.5 24 5.5z" fill="${c}" stroke="${darken(c, 0.22)}" stroke-opacity=".5"/>
      <path d="M17.2 29.6a7.2 7.2 0 0 0 5.2 6.2" stroke="#fff" stroke-opacity=".75" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  },
  gummy(c) {
    const shape = (fill, dy) => `<g fill="${fill}" transform="translate(0 ${dy})">
      <circle cx="16.6" cy="9.8" r="3.9"/><circle cx="31.4" cy="9.8" r="3.9"/><circle cx="24" cy="15.8" r="8.6"/>
      <ellipse cx="24" cy="31" rx="10.2" ry="11.2"/><circle cx="13.4" cy="25.6" r="3.7"/><circle cx="34.6" cy="25.6" r="3.7"/>
      <circle cx="16.6" cy="40" r="4.1"/><circle cx="31.4" cy="40" r="4.1"/></g>`;
    return `${shape(darken(c, 0.2), 1.3)}${shape(c, 0)}
      <ellipse cx="20.2" cy="12.4" rx="3.1" ry="1.8" fill="#fff" fill-opacity=".65"/>
      <ellipse cx="20.6" cy="27.4" rx="2.6" ry="4.2" fill="#fff" fill-opacity=".35"/>`;
  },
};

/** A pill picture; doses of 2 or 3 are drawn as a small stack. */
export function pillArt(form, color, qty = 1, size = 40) {
  const draw = ART[form] || ART.capsule;
  const n = Math.min(Math.max(qty | 0, 1), 3);
  let g;
  if (n === 1) g = draw(color);
  else {
    const spots = n === 2 ? [[7, -6, 0.8], [-4, 4, 0.86]] : [[9, -9, 0.7], [2, -1, 0.76], [-6, 6, 0.8]];
    g = spots.map(([dx, dy, s]) => `<g transform="translate(${24 + dx} ${24 + dy}) scale(${s}) translate(-24 -24)">${draw(color)}</g>`).join('');
  }
  return `<svg class="pill" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false">${g}</svg>`;
}

export const pillTile = (s, qty = 1, cls = '') => html`<span class="tile ${cls}" style="--c:${s.color}">${raw(pillArt(s.form, s.color, qty))}${qty > 3 ? html`<b class="tile-n">×${qty}</b>` : ''}</span>`;

/* ───────────────────────── The sky ───────────────────────── */
const SKY = [
  [0, '#0b1230', '#1a2350'], [300, '#101a42', '#29346a'], [375, '#2c3f7c', '#e9a07e'],
  [450, '#3b74c2', '#f6cfa4'], [600, '#2f7ccb', '#bfe0f6'], [780, '#2575c8', '#b7dcf6'],
  [960, '#3271bd', '#f4dcb2'], [1080, '#38499a', '#f0956b'], [1170, '#1f2a64', '#a95f78'],
  [1260, '#0f1740', '#2a3068'], [1440, '#0b1230', '#1a2350'],
];
export function skyAt(d) {
  const m = d.getHours() * 60 + d.getMinutes();
  const i = SKY.findIndex(([t]) => t > m);
  const [t1, a1, b1] = SKY[i - 1];
  const [t2, a2, b2] = SKY[i];
  const f = (m - t1) / (t2 - t1);
  const night = m < 300 || m > 1260 ? 1 : m < 375 ? 1 - (m - 300) / 75 : m > 1170 ? (m - 1170) / 90 : 0;
  return { top: mix(a1, a2, f), bot: mix(b1, b2, f), night };
}

const STARS = [[18, 22, 1.1], [44, 54, .8], [72, 16, 1.3], [98, 70, .7], [126, 30, 1], [152, 58, .8], [178, 12, 1.2], [205, 44, .9],
  [232, 22, 1.1], [258, 64, .7], [284, 34, 1.2], [312, 14, .8], [336, 52, 1], [360, 26, .9], [60, 92, .7], [300, 96, .8], [190, 88, .7]];
export const starsSVG = (night) => raw(`<svg class="stars" viewBox="0 0 380 110" preserveAspectRatio="xMidYMin slice" aria-hidden="true" style="opacity:${night.toFixed(2)}">${STARS.map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" style="--d:${(i % 5) * 0.7}s"/>`).join('')}</svg>`);

/* ───────────────────────── The sun arc on Today ───────────────────────── */
export function arcSVG(ov, now, st) {
  const CX = 170, CY = 118, RX = 146, RY = 96, T0 = 300, T1 = 1380;
  const ds = (st.settings.dayStart || 3) * 60;
  const norm = (m) => (m < ds ? m + 1440 : m);
  const pos = (m) => {
    const f = Math.max(0, Math.min(1, (norm(m) - T0) / (T1 - T0)));
    const a = Math.PI * (1 - f);
    return [CX + RX * Math.cos(a), CY - RY * Math.sin(a)];
  };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [sx, sy] = pos(nowMin);
  const night = skyAt(now).night > 0.5;
  const f2 = (n) => n.toFixed(1);
  const markers = ov.list.map((x) => {
    const [mx, my] = pos(toMin(x.s.time));
    const kind = x.st.kind;
    const done = HANDLED.has(kind);
    const tone = TONES[x.s.icon]?.[0] || '#fff';
    const glyph = done
      ? (kind === 'skipped' ? '<path d="M-4 0h8" class="mk-glyph"/>' : '<path d="M-4.6 .3l3 3 6.4-6.6" class="mk-glyph"/>')
      : '';
    return `<g class="mk mk--${kind}" style="--tone:${tone}" transform="translate(${f2(mx)} ${f2(my)})">
      ${kind === 'due' || kind === 'late' ? '<circle r="15" class="mk-halo"/>' : ''}
      <circle r="10.5" class="mk-dot"/>${glyph}
      <text y="27" class="mk-label">${clock(x.s.time)}</text></g>`;
  }).join('');
  const body = night
    ? `<g transform="translate(${f2(sx)} ${f2(sy)})" class="arc-moon"><circle r="15" class="glow"/><path d="M5.5 3.5A8 8 0 1 1-3.5-6.3a6.2 6.2 0 0 0 9 9.8z"/></g>`
    : `<g transform="translate(${f2(sx)} ${f2(sy)})" class="arc-sun"><circle r="22" class="glow2"/><circle r="15" class="glow"/><circle r="8.5" class="core"/></g>`;
  return raw(`<svg class="arc" viewBox="0 0 340 146" aria-hidden="true">
    <path d="M6 ${CY}H334" class="arc-horizon"/>
    <path d="M${CX - RX} ${CY}A${RX} ${RY} 0 0 1 ${CX + RX} ${CY}" class="arc-track"/>
    <path d="M${CX - RX} ${CY}A${RX} ${RY} 0 0 1 ${f2(sx)} ${f2(sy)}" class="arc-done"/>
    ${body}${markers}</svg>`);
}

/** Start an entrance transition now: read layout once so the start state is set, then switch. */
function slideIn(el) {
  void el.getBoundingClientRect();
  el.classList.add('is-in');
}

/* ───────────────────────── Bottom sheets ───────────────────────── */
const layer = () => document.getElementById('layer');
const openSheets = new Set();
export const refreshSheets = () => openSheets.forEach((s) => s.refresh());
export const topSheet = () => [...openSheets].at(-1) || null;
export const closeAllSheets = () => [...openSheets].forEach((s) => s.close());

/**
 * A native <dialog> bottom sheet. render(api) returns markup; it is re-run (morphed)
 * whenever the app state changes, so sheets stay live. Buttons use data-sa="name".
 */
export function sheet({ label, render, onAction, onInput, onChange, onClose, cls = '', data = {} }) {
  const dlg = document.createElement('dialog');
  dlg.className = `sheet ${cls}`;
  dlg.setAttribute('aria-label', label || 'Panel');
  dlg.innerHTML = '<div class="sheet-grip" tabindex="-1" autofocus><span></span></div><div class="sheet-body"></div>';
  const body = dlg.querySelector('.sheet-body');
  let closing = false;
  const api = {
    el: dlg,
    body,
    data,
    refresh() { if (!closing) patch(body, render(api)); },
    close(result) {
      if (closing) return;
      closing = true;
      // Leaves the open set at once, so a toast or confetti that follows lands on the
      // page (or the sheet beneath), not inside this one as it slides away.
      openSheets.delete(api);
      dlg.classList.remove('is-in');
      dlg.classList.add('is-out');
      const finish = () => {
        if (dlg.open) dlg.close();
        dlg.remove();
        onClose?.(result, api);
      };
      if (reduceMotion()) finish();
      else setTimeout(finish, 240);
    },
  };
  dlg.addEventListener('click', (ev) => {
    if (ev.target === dlg) {
      const r = dlg.getBoundingClientRect();
      if (ev.clientY < r.top || ev.clientY > r.bottom || ev.clientX < r.left || ev.clientX > r.right) { api.close(); return; }
    }
    const t = ev.target.closest('[data-sa]');
    if (t && dlg.contains(t) && !t.disabled) onAction?.(t.dataset.sa, t, ev, api);
  });
  dlg.addEventListener('input', (ev) => onInput?.(ev.target, ev, api));
  dlg.addEventListener('change', (ev) => onChange?.(ev.target, ev, api));
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); api.close(); });

  // Drag the grip (or the sheet's header) down to dismiss.
  let startY = null;
  let dy = 0;
  let t0 = 0;
  dlg.addEventListener('pointerdown', (ev) => {
    if (!ev.target.closest('.sheet-grip, .sheet-head') || ev.target.closest('button, input, select, textarea, a, label')) return;
    startY = ev.clientY;
    dy = 0;
    t0 = performance.now();
    dlg.setPointerCapture?.(ev.pointerId);
    dlg.classList.add('is-drag');
  });
  dlg.addEventListener('pointermove', (ev) => {
    if (startY == null) return;
    dy = Math.max(0, ev.clientY - startY);
    dlg.style.setProperty('--drag', `${dy}px`);
  });
  const end = () => {
    if (startY == null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    startY = null;
    dlg.classList.remove('is-drag');
    if (dy > 110 || (dy > 30 && v > 0.6)) api.close();
    else dlg.style.removeProperty('--drag');
  };
  dlg.addEventListener('pointerup', end);
  dlg.addEventListener('pointercancel', end);

  layer().append(dlg);
  api.refresh();
  dlg.showModal();
  openSheets.add(api);
  slideIn(dlg);
  return api;
}

/** A small confirm sheet. Resolves true / false. */
export function confirmSheet({ title, body, yes = 'OK', no = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    sheet({
      label: title,
      cls: 'sheet--small',
      render: () => html`<div class="sheet-head"><h2 class="sheet-title">${title}</h2></div>
        ${body ? html`<p class="sheet-text">${body}</p>` : ''}
        <div class="sheet-actions">
          <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'} btn--lg" data-sa="yes">${yes}</button>
          <button type="button" class="btn btn--plain" data-sa="no">${no}</button>
        </div>`,
      onAction: (a, _el, _ev, api) => { answer = a === 'yes'; api.close(); },
      onClose: () => resolve(answer),
    });
  });
}

/* ───────────────────────── Toasts, confetti, announcements ───────────────────────── */
let currentToast = null;
export function toast(msg, { action, onAction, ms, icon: ic = null } = {}) {
  ms ??= action ? 7000 : 4200; // time to reach Undo, even when distracted
  currentToast?.kill(true);
  const host = topSheet()?.el || layer();
  const el = document.createElement('div');
  el.className = `toast${host === layer() ? '' : ' toast--sheet'}`;
  el.setAttribute('role', 'status');
  el.innerHTML = String(html`${ic ? icon(ic) : ''}<span class="toast-msg">${msg}</span>${action ? html`<button type="button" class="toast-act">${action}</button>` : ''}`);
  host.append(el);
  slideIn(el);
  let timer = null;
  const kill = (now) => {
    clearTimeout(timer);
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), now ? 0 : 260);
    if (currentToast?.el === el) currentToast = null;
  };
  el.querySelector('.toast-act')?.addEventListener('click', () => { kill(); onAction?.(); });
  timer = setTimeout(kill, ms);
  currentToast = { el, kill };
  return currentToast;
}

export function burst(x, y, colors, { count = 28, power = 1 } = {}) {
  if (reduceMotion() || !colors.length) return;
  const sheetEl = topSheet()?.el;
  const host = sheetEl || layer();
  const box = document.createElement('div');
  box.className = 'burst';
  box.setAttribute('aria-hidden', 'true');
  const r = sheetEl ? sheetEl.getBoundingClientRect() : { left: 0, top: 0 };
  box.style.left = `${x - r.left}px`;
  box.style.top = `${y - r.top}px`;
  if (sheetEl) box.style.position = 'absolute';
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = `bp bp${i % 3}`;
    p.style.background = colors[i % colors.length];
    box.append(p);
    const ang = ((-90 + (Math.random() - 0.5) * 160) * Math.PI) / 180;
    const dist = (80 + Math.random() * 130) * power;
    const dx = Math.cos(ang) * dist;
    const dy = Math.sin(ang) * dist;
    const rot = (Math.random() - 0.5) * 900;
    p.animate([
      { transform: 'translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(.6)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${rot / 2}deg) scale(1)`, opacity: 1, offset: 0.5 },
      { transform: `translate(-50%, -50%) translate(${dx * 1.2}px, ${dy + 190}px) rotate(${rot}deg) scale(.9)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 600, easing: 'cubic-bezier(.12,.75,.3,1)', fill: 'forwards' });
  }
  host.append(box);
  setTimeout(() => box.remove(), 1900);
}

export function announce(msg) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 60);
}

/** A native switch on iOS 17.4+, a styled one elsewhere (see .sw in ui.css). */
export const switchInput = (on, attrs, label) => html`<input type="checkbox" class="sw" switch ${raw(attrs)} ${on ? raw('checked') : ''} aria-label="${label}">`;

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
