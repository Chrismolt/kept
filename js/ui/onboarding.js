/**
 * First run. With a setup link: plan preview → (Home Screen, in iPhone Safari) → name →
 * times → reminders → hard-to-miss alerts → ready. Without one, it starts from meal times.
 */
import { html } from '../core/dom.js';
import { getState, setState, update } from '../core/store.js';
import { clock, now } from '../core/time.js';
import { isIOS, isStandalone } from '../core/platform.js';
import { emptyState, mealTemplate, orderedSessions, iconForTime, findSession, pillCount } from '../domain/model.js';
import { applySetup } from '../domain/share.js';
import { buildICS, openCalendarFile, calendarSig } from '../domain/calendar.js';
import { icon, skyAt, starsSVG, TONES, plural, burst } from './kit.js';
import { welcomeArt, lockScreenArt, installSteps, settingsArt, sealArt } from './art.js';
import { planSummary, ringsText } from './sheets.js';
import { feedback } from './ops.js';

const INTRO = new Set(['welcome', 'plan']);

export function steps(ui) {
  const st = getState();
  const out = [];
  // The first step stays in the list once done, so the dots keep moving forward.
  const intro = st ? ui.ob.intro : ui.ob.setup ? 'plan' : 'welcome';
  if (intro) out.push(intro);
  if (isIOS && !isStandalone()) out.push('install');
  out.push('name', 'times');
  const hasItems = st ? st.sessions.some((s) => s.items.length) : !!ui.ob.setup;
  if (hasItems) out.push('remind', 'persist');
  out.push('ready');
  return out;
}

/**
 * The screen on show: the step, or the second screen of the Home Screen and reminders steps
 * (once Kept is added, once the calendar file is sent). Called after renderOnboarding, which
 * keeps ui.ob.i in range; main.js starts each new screen at the top of the page.
 */
export function obScreen(ui) {
  const step = steps(ui)[ui.ob.i];
  if (step === 'install' && ui.ob.installed) return 'install-open';
  if (step === 'remind' && ui.ob.calSent) return 'remind-check';
  return step;
}

const dots = (n, i) => html`<div class="ob-dots" aria-hidden="true">${Array.from({ length: n }, (_, k) => html`<i class="${k === i ? 'is-on' : k < i ? 'is-past' : ''}"></i>`)}</div>`;

/* fit: the step must fit on one screen without scrolling (a small sky, buttons at the bottom). */
function frame(ui, list, body, { art = '', back = true, tone = null, fit = false } = {}) {
  const i = Math.min(ui.ob.i, list.length - 1);
  const sky = skyAt(now());
  return html`<div class="ob${fit ? ' ob--fit' : ''}" data-step="${list[i]}" data-key="ob-${list[i]}">
    <div class="ob-sky" style="--sky-top:${tone?.[0] || sky.top};--sky-bot:${tone?.[1] || sky.bot}">
      ${starsSVG(tone ? 0 : sky.night)}
      <div class="ob-top">
        ${back && i > 0 && !INTRO.has(list[i - 1]) ? html`<button type="button" class="ob-back" data-action="obBack" aria-label="Back">${icon('chevL')}</button>` : html`<span></span>`}
        ${dots(list.length, i)}
        <span></span>
      </div>
      <div class="ob-art">${art}</div>
    </div>
    <div class="ob-body">${body}</div>
  </div>`;
}

export function renderOnboarding(ctx) {
  const { ui } = ctx;
  const st = getState();
  const list = steps(ui);
  // Once the plan exists, the first step (which would start over) is behind you.
  ui.ob.i = Math.max(st && INTRO.has(list[0]) ? 1 : 0, Math.min(ui.ob.i, list.length - 1));
  const step = list[ui.ob.i];
  const name = st?.profile.name;

  if (step === 'welcome') {
    return frame(ui, list, html`
      <h1 class="ob-title">Every dose, kept.</h1>
      <p class="ob-text">Gentle reminders that keep coming back until you’ve taken your pills. One tap when you’re done.</p>
      <div class="ob-actions">
        <button type="button" class="btn btn--primary btn--xl" data-action="obStart">${icon('arrowR')}<span>Get started</span></button>
      </div>
      <p class="fine center">${icon('lock')} No account. Everything stays on this phone.</p>`, { art: welcomeArt(), back: false });
  }

  if (step === 'plan') {
    const pl = ui.ob.setup;
    const pills = pl.s.reduce((n, s) => n + s[3].reduce((a, [, q]) => a + q, 0), 0);
    return frame(ui, list, html`
      <h1 class="ob-title">Your plan is ready</h1>
      <p class="ob-text">Someone set up Kept for you: ${plural(pl.s.length, 'time')} a day, ${plural(pl.p.length, 'supplement')}, ${plural(pills, 'pill')}. You can change anything later.</p>
      ${planSummary(pl)}
      <div class="ob-actions">
        <button type="button" class="btn btn--primary btn--xl" data-action="obUse">${icon('check')}<span>Use this plan</span></button>
      </div>
      <p class="fine center">${icon('lock')} No account. Everything stays on this phone.</p>`, { art: welcomeArt(), back: false });
  }

  if (step === 'install') {
    return frame(ui, list, html`
      <h1 class="ob-title">${ui.ob.installed ? 'Now open Kept from your Home Screen' : 'Put Kept on your Home Screen'}</h1>
      ${ui.ob.installed
        ? html`<p class="ob-text">Find the new Kept icon and open it. Setup continues there, with your plan already in place. You can close this Safari tab.</p>
          <div class="ob-actions"><button type="button" class="btn btn--plain" data-action="obNext">Continue in Safari instead</button></div>`
        : html`<p class="ob-text">Kept works best from the Home Screen: one tap to open, full screen, and badges.</p>
          ${installSteps()}
          <div class="ob-actions">
            <button type="button" class="btn btn--primary btn--xl" data-action="obInstalled">${icon('check')}<span>Done, it’s on my Home Screen</span></button>
            <button type="button" class="btn btn--plain" data-action="obNext">Continue in Safari instead</button>
          </div>`}`, { art: html`<div class="art-home art-home--small" aria-hidden="true"><span class="art-home-icon"></span><span>Kept</span></div>`, fit: true });
  }

  if (step === 'name') {
    return frame(ui, list, html`
      <h1 class="ob-title">What should Kept call you?</h1>
      <p class="ob-text">Just for the greeting. Leave it empty if you like.</p>
      <label class="field"><span class="sr-only">Your name</span>
        <input class="input input--big" data-input="obName" data-enter="obNext" value="${name || ''}" placeholder="Your first name" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" maxlength="40"></label>
      <div class="ob-actions">
        <button type="button" class="btn btn--primary btn--xl" data-action="obNext">${icon('arrowR')}<span>${name ? 'Continue' : 'Skip'}</span></button>
      </div>`, { art: html`<div class="art-hello" aria-hidden="true">${icon('person')}</div>` });
  }

  if (step === 'times') {
    const sessions = orderedSessions(st);
    return frame(ui, list, html`
      <h1 class="ob-title">When do you take them?</h1>
      <p class="ob-text">Reminders go off at these times. Pick when you usually sit down to eat.</p>
      <div class="ob-times">${sessions.map((s) => {
        const [c, d] = TONES[s.icon] || TONES.sun;
        return html`<label class="ob-time" style="--tone:${c};--tone-d:${d}" data-key="obt-${s.id}">
          <span class="ob-time-icon">${icon(s.icon)}</span>
          <span class="ob-time-name">${s.name}<small>${plural(pillCount(st, s), 'pill')}</small></span>
          <input class="input input--time" type="time" value="${s.time}" data-change="obTime" data-input="obTime" data-id="${s.id}" aria-label="${s.name} time">
        </label>`;
      })}</div>
      <div class="ob-actions">
        <button type="button" class="btn btn--primary btn--xl" data-action="obNext">${icon('arrowR')}<span>These are right</span></button>
      </div>`, { art: html`<div class="art-clock" aria-hidden="true">${icon('clock')}</div>` });
  }

  if (step === 'remind') {
    const first = orderedSessions(st).find((s) => s.items.length);
    return frame(ui, list, ui.ob.calSent
      ? html`
        <h1 class="ob-title">Did they get added?</h1>
        <p class="ob-text">${ui.ob.calMode === 'download' ? 'Open the file that downloaded, kept-reminders.ics, to add them to your calendar.' : 'Your iPhone showed a Calendar window. If you tapped Add All, you’re set.'}</p>
        <div class="ob-actions">
          <button type="button" class="btn btn--primary btn--xl" data-action="obCalYes">${icon('check')}<span>Yes, they’re in Calendar</span></button>
          <button type="button" class="btn btn--soft" data-action="obCal">${icon('refresh')}<span>Try again</span></button>
          <button type="button" class="btn btn--plain" data-action="obNext">Skip for now</button>
        </div>`
      : html`
        <h1 class="ob-title">Reminders that come back</h1>
        <p class="ob-text">Kept puts your times in the iPhone Calendar, so your phone rings ${ringsText(st.settings)}, even when Kept is closed.</p>
        <div class="ob-actions">
          <button type="button" class="btn btn--primary btn--xl" data-action="obCal">${icon('calendar')}<span>Add to Calendar</span></button>
          <button type="button" class="btn btn--plain" data-action="obNext">Not now</button>
        </div>
        <p class="fine center">${navigator.serviceWorker?.controller ? 'Your iPhone asks first: tap “Add All”.' : 'This downloads a calendar file.'}</p>`,
      { art: lockScreenArt(st, first) });
  }

  if (step === 'persist') {
    return frame(ui, list, html`
      <h1 class="ob-title">Make them hard to miss</h1>
      <ol class="howto">
        <li>Open <b>Settings</b>, tap <b>Notifications</b>, then <b>Calendar</b>.</li>
        <li>Check <b>Allow Notifications</b> is on.</li>
        <li>Tap <b>Banner Style</b> and choose <b>Persistent</b>.</li>
      </ol>
      <p class="ob-text small">Banners then stay on screen until you swipe them away.</p>
      <div class="ob-actions">
        <button type="button" class="btn btn--primary btn--xl" data-action="obNext">${icon('check')}<span>Done</span></button>
        <button type="button" class="btn btn--plain" data-action="obNext">I’ll do it later</button>
      </div>`, { art: settingsArt() });
  }

  // ready
  const colors = st ? [...new Set(Object.values(st.supps).map((p) => p.color))] : [];
  return frame(ui, list, html`
    <h1 class="ob-title">You’re all set${name ? `, ${name}` : ''}</h1>
    <p class="ob-text">At each time, Kept shows exactly what to take. When you’ve taken them, tap <b>Took them all</b>. That’s it.</p>
    <div class="ob-actions">
      <button type="button" class="btn btn--primary btn--xl" data-action="obFinish">${icon('arrowR')}<span>Open Kept</span></button>
    </div>`, { art: html`<div class="art-ready">${sealArt(colors)}</div>`, back: false, tone: ['#1E7A5A', '#7FD1A8'] });
}

export const onboardingActions = {
  obBack: (_el, _ev, ctx) => { ctx.ui.ob.i = Math.max(0, ctx.ui.ob.i - 1); ctx.ui.ob.calSent = false; ctx.go(); },
  obNext: (_el, _ev, ctx) => { ctx.ui.ob.i++; ctx.ui.ob.calSent = false; ctx.go(); },
  obStart: (_el, _ev, ctx) => {
    const st = emptyState();
    st.sessions = mealTemplate(now().getTime());
    setState(st);
    ctx.ui.ob.intro = 'welcome';
    ctx.ui.ob.i = 1;
    ctx.go();
  },
  obUse: (_el, _ev, ctx) => {
    setState(applySetup(null, ctx.ui.ob.setup, now().getTime()));
    ctx.ui.ob.intro = 'plan';
    ctx.ui.ob.i = 1;
    feedback('success');
    ctx.go();
  },
  obInstalled: (_el, _ev, ctx) => { ctx.ui.ob.installed = true; ctx.go(); },
  obCal: (_el, _ev, ctx) => {
    const st = getState();
    ctx.ui.ob.calMode = openCalendarFile(buildICS(st, { now: new Date(), link: ctx.eventLink }));
    setTimeout(() => { ctx.ui.ob.calSent = true; ctx.go(); }, 700);
  },
  obCalYes: (_el, _ev, ctx) => {
    update((x) => {
      x.calendar.addedAt = Date.now();
      x.calendar.sig = calendarSig(x);
      x.calendar.seq = (x.calendar.seq || 0) + 1;
    });
    feedback('success');
    ctx.ui.ob.i++;
    ctx.ui.ob.calSent = false;
    ctx.go();
  },
  obFinish: (el, _ev, ctx) => {
    const r = el.getBoundingClientRect();
    const st = getState();
    const sawGuide = steps(ctx.ui).includes('persist');
    update((x) => {
      x.meta.onboarded = true;
      if (sawGuide) x.meta.tipsSeen.persist = true;
      if (isStandalone()) x.meta.tipsSeen.install = true;
    });
    burst(r.left + r.width / 2, r.top, [...new Set(Object.values(st.supps).map((p) => p.color)), '#1E7A5A', '#F0C24B'], { count: 44, power: 1.3 });
    feedback('success');
    ctx.ui.tab = 'today';
    ctx.go();
  },
};

export const onboardingInputs = {
  obName: (el) => update((x) => { x.profile.name = el.value.slice(0, 40); }),
  obTime: (el) => {
    if (!el.value) return;
    update((x) => {
      const s = findSession(x, el.dataset.id);
      if (!s) return;
      s.time = el.value;
      s.icon = iconForTime(el.value);
    });
  },
};
