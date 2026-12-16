/**
 * Illustrations for onboarding and the how-to guides. Drawn with HTML, CSS and SVG,
 * so they stay sharp, follow dark mode and need no image files. They are schematic
 * on purpose: they show where to tap, not a copy of anyone's screen.
 */
import { html, raw } from '../core/dom.js';
import { clock } from '../core/time.js';
import { icon, pillArt, skyAt, TONES } from './kit.js';

/** Kept's mark, a tick made of two capsules: the same drawing as the app icon (icons/icon.svg). */
export const brandMark = () => raw(`<svg class="mark" viewBox="0 0 1024 1024" aria-hidden="true">
  <path d="M282 546L432 696L587 516" fill="none" stroke="#fff" stroke-width="150" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M587 516L742 336" stroke="#FFC163" stroke-width="150"/><circle cx="742" cy="336" r="75" fill="#FFC163"/>
  <path d="M587.3 463.5L696.7 336.5" stroke="#FFE3AE" stroke-width="30" stroke-linecap="round" opacity=".85"/>
  <path d="M530.2 467.1L643.8 564.9" stroke="#000" stroke-opacity=".12" stroke-width="7"/></svg>`);

/** Floating pills around a soft sun: the welcome picture. */
export function welcomeArt() {
  const pills = [
    ['capsule', '#E9B526', 'a1'], ['tablet', '#E7879F', 'a2'], ['softgel', '#D8432E', 'a3'],
    ['capsule', '#43ADA4', 'a4'], ['caplet', '#A28BDB', 'a5'], ['tablet', '#2E7D50', 'a6'],
  ];
  return html`<div class="art-welcome" aria-hidden="true">
    <div class="art-sun"></div>
    ${pills.map(([f, c, k]) => html`<span class="art-float ${k}">${raw(pillArt(f, c, 1, 56))}</span>`)}
    <div class="art-seal">${brandMark()}</div>
  </div>`;
}

/** A lock screen with a Calendar alert, and the repeat times lighting up below it. */
export function lockScreenArt(st, session) {
  const s = session || { name: 'Breakfast', time: '08:00', icon: 'sunrise' };
  const [h, m] = s.time.split(':').map(Number);
  const at = new Date();
  at.setHours(h, m, 0, 0);
  const sky = skyAt(at);
  const times = [0];
  for (let i = 1; i <= Math.min(st.settings.nagCount, 3); i++) times.push(i * st.settings.nagEvery);
  const label = (mins) => {
    const d = new Date(at.getTime() + mins * 60000);
    return clock(`${d.getHours()}:${d.getMinutes()}`);
  };
  const count = (st.sessions.find((x) => x.id === s.id)?.items || []).reduce((n, e) => n + e.qty, 0) || 7;
  return html`<div class="art-lock" aria-hidden="true">
    <div class="art-phone" style="--sky-top:${sky.top};--sky-bot:${sky.bot}">
      <div class="art-island"></div>
      <div class="art-ls-time">${clock(s.time)}</div>
      <div class="art-note">
        <span class="art-cal">${icon('calendar')}</span>
        <span class="art-note-text"><b>${s.name} pills · ${count} to take</b><span>${clock(s.time)} – Calendar</span></span>
        <span class="art-note-when">now</span>
      </div>
    </div>
    <ol class="art-rings">
      ${times.map((t, i) => html`<li style="--i:${i}">${icon(i ? 'bellRing' : 'bell')}<span>${label(t)}</span></li>`)}
    </ol>
  </div>`;
}

/** Step pictures for "Add to Home Screen" in Safari on iOS 26. */
export function installSteps() {
  const steps = [
    ['Tap the <b>•••</b> button', 'In Safari’s bottom bar, next to the address.', html`<div class="mini mini-bar"><span class="mini-pill">${icon('chevL')}</span><span class="mini-addr">kept</span><span class="mini-pill is-hot">${icon('dots')}</span></div>`],
    ['Tap <b>Share</b>', '', html`<div class="mini mini-menu"><span class="is-hot">${icon('share')} Share</span><span>${icon('bookmark')} Add to Bookmarks</span></div>`],
    ['Tap <b>View More</b>, then <b>Add to Home Screen</b>', 'Keep “Open as Web App” switched on, then tap Add.', html`<div class="mini mini-menu"><span>${icon('dots')} View More</span><span class="is-hot">${icon('addSquare')} Add to Home Screen</span></div>`],
    ['Open <b>Kept</b> from your Home Screen', 'It opens full screen, like an app, and finishes setting up there.', html`<div class="mini mini-home"><span class="mini-icon"></span><span>Kept</span></div>`],
  ];
  return html`<ol class="steps">${steps.map(([t, sub, pic], i) => html`<li class="step">
    <span class="step-n">${i + 1}</span>
    <span class="step-text"><span class="step-title">${raw(t)}</span>${sub ? html`<span class="step-sub">${sub}</span>` : ''}</span>
    <span class="step-pic">${pic}</span></li>`)}</ol>`;
}

/** The iPhone Settings screen to look for, simplified. */
export function settingsArt() {
  return html`<div class="art-settings" aria-hidden="true">
    <div class="as-crumb">${icon('chevL')} Notifications</div>
    <div class="as-title"><span class="art-cal">${icon('calendar')}</span> Calendar</div>
    <div class="as-group">
      <div class="as-row"><span>Allow Notifications</span><span class="as-sw"></span></div>
    </div>
    <div class="as-label">Alerts</div>
    <div class="as-group">
      <div class="as-row as-alerts"><span class="as-a">Lock Screen</span><span class="as-a">Notification Centre</span><span class="as-a is-on">Banners</span></div>
      <div class="as-row is-hot"><span>Banner Style</span><span class="as-val">Persistent ${icon('chevR')}</span></div>
      <div class="as-row"><span>Sounds</span><span class="as-val">${icon('chevR')}</span></div>
    </div>
  </div>`;
}

/** The "all done for today" seal. */
export function sealArt(colors) {
  const c = colors.length ? colors : [TONES.sun[0], TONES.sunrise[0], TONES.moon[0]];
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<circle cx="${(60 + Math.cos(a) * 52).toFixed(1)}" cy="${(60 + Math.sin(a) * 52).toFixed(1)}" r="3" fill="${c[i % c.length]}"/>`;
  }).join('');
  return raw(`<svg class="seal" viewBox="0 0 120 120" aria-hidden="true">
    <g class="seal-dots">${dots}</g>
    <circle cx="60" cy="60" r="40" class="seal-disc"/>
    <path d="M42 61l12 12 25-27" class="seal-check"/></svg>`);
}
