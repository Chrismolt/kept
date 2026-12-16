/**
 * Kept — start-up, the render loop, taps, links and the small background jobs.
 * Screens are pure functions of (state, now, ui); the DOM is morphed, never rebuilt.
 */
import { initStore, getState, setState, subscribe, update, DEMO } from './core/store.js';
import { html, raw, patch } from './core/dom.js';
import { now } from './core/time.js';
import { isIOS, isStandalone, can, reduceMotion, chime, haptic } from './core/platform.js';
import { overview } from './domain/schedule.js';
import { decodeSetup, encodeSetup, planPayload, newSetupId, applySetup, handoffPayload, applyHandoff } from './domain/share.js';
import { calendarSig } from './domain/calendar.js';
import { demoState } from './domain/demo.js';
import { icon, refreshSheets, toast, skyAt } from './ui/kit.js';
import { renderToday } from './ui/today.js';
import { renderPlan } from './ui/plan.js';
import { renderHistory, shiftMonth } from './ui/history.js';
import { renderSettings, settingsActions, settingsInputs, settingsChanges } from './ui/settings.js';
import { renderOnboarding, onboardingActions, onboardingInputs, obScreen } from './ui/onboarding.js';
import { editSupp, editSession, addTo, calendarSheet, daySheet, newPlanSheet, installSheet, eventLink } from './ui/sheets.js';
import { markDone, tickItem, skip, finishPartial, clearRecord, feedback } from './ui/ops.js';

const app = document.getElementById('app');
const root = document.documentElement;
const ui = { tab: 'today', open: null, month: null, ob: { i: 0, setup: null } };
const TABS = [['today', 'Today'], ['plan', 'Plan'], ['history', 'History'], ['settings', 'Settings']];
const TITLE = Object.fromEntries(TABS);

const ctx = () => {
  const st = getState();
  const t = now();
  return { st, now: t, ui, ov: st ? overview(st, t) : null, go: render, eventLink };
};

/* ───────────── Rendering ───────────── */
function screen(c) {
  if (ui.tab === 'plan') return renderPlan(c);
  if (ui.tab === 'history') return renderHistory(c);
  if (ui.tab === 'settings') return renderSettings(c);
  return renderToday(c);
}

const tabbar = () => html`<nav class="tabbar" aria-label="Sections" data-key="tabbar" style="--i:${TABS.findIndex(([k]) => k === ui.tab)}">
  <span class="tabbar-glow" aria-hidden="true"></span>
  ${TABS.map(([k, label]) => html`<button type="button" class="tab" data-action="tab" data-tab="${k}" ${k === ui.tab ? raw('aria-current="page"') : ''}>${icon(k)}<span>${label}</span></button>`)}
</nav>`;

let shownTab = null;
let lastBadge = -1;
function render() {
  const c = ctx();
  const st = c.st;
  const theme = st?.settings.theme || 'system';
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const onboarding = !st || !st.meta.onboarded;
  root.dataset.mode = onboarding ? 'onboarding' : 'app';
  patch(app, onboarding
    ? renderOnboarding(c)
    : html`<main class="screen screen--${ui.tab}" id="main" data-key="screen-${ui.tab}">${screen(c)}</main>
      ${tabbar()}
      <div class="topbar" aria-hidden="true" data-key="topbar"><span>${TITLE[ui.tab]}</span></div>`);
  app.removeAttribute('aria-busy');
  refreshSheets();
  const meta = document.querySelector('meta[name="theme-color"]');
  const tint = skyAt(c.now).top;
  if (meta && meta.content !== tint) meta.content = tint;
  root.style.setProperty('--sky-top', tint); // shows when the page is pulled down past the top
  if (can.badge && st?.settings.badge && c.ov) {
    const n = c.ov.active.length;
    if (n !== lastBadge) {
      lastBadge = n;
      (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
    }
  }
  // A new screen starts at the top of the page: a tab, or a step of the first run.
  const key = onboarding ? `ob-${obScreen(ui)}` : ui.tab;
  if (key !== shownTab) {
    shownTab = key;
    window.scrollTo(0, 0);
  }
  if (!onboarding && isIOS && !isStandalone()) syncSetupHash();
}

function switchTab(tab) {
  if (tab === ui.tab) {
    window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    return;
  }
  feedback('light');
  ui.tab = tab;
  ui.open = null;
  render(); // the new screen is a new element, so its entrance animation plays
}

/* ───────────── Taps and typing ───────────── */
const actions = {
  tab: (el) => switchTab(el.dataset.tab),
  done: (el) => markDone(el.dataset.id, { from: el }),
  tick: (el) => tickItem(el.dataset.id, el.dataset.eid, { from: el }),
  skip: (el) => skip(el.dataset.id),
  partial: (el) => finishPartial(el.dataset.id),
  undo: (el) => clearRecord(el.dataset.id),
  row: (el) => {
    ui.open = ui.open === el.dataset.id ? null : el.dataset.id;
    render();
    if (ui.open) document.getElementById(`row-${ui.open}`)?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
  },
  editSession: (el) => editSession(el.dataset.id),
  newSession: () => editSession(null),
  editSupp: (el) => editSupp(el.dataset.id),
  newSupp: () => editSupp(null),
  addTo: (el) => addTo(el.dataset.id),
  calendar: () => calendarSheet(),
  install: () => installSheet(),
  dismissTip: (el) => update((d) => { d.meta.tipsSeen[el.dataset.tip] = true; }),
  day: (el) => daySheet(el.dataset.key),
  month: (el) => { shiftMonth(ui, getState(), Number(el.dataset.dir)); render(); },
  ...settingsActions,
  ...onboardingActions,
};
const inputs = { ...settingsInputs, ...onboardingInputs };
const changes = { ...settingsChanges, obTime: onboardingInputs.obTime };

app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || !app.contains(el) || el.disabled) return;
  actions[el.dataset.action]?.(el, ev, ctx());
});
app.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-input]');
  if (el) inputs[el.dataset.input]?.(el, ev, ctx());
});
app.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-change]');
  if (el) changes[el.dataset.change]?.(el, ev, ctx());
});
// Return closes the keyboard in every text field, sheets included (they live outside the main view);
// on a field with data-enter it also moves on (e.g. to the next setup step).
document.addEventListener('keydown', (ev) => {
  const el = ev.target;
  if (ev.key !== 'Enter' || ev.isComposing || !el.matches?.('input:not([type="time"], [type="checkbox"], [type="radio"])')) return;
  ev.preventDefault();
  el.blur();
  if (el.dataset.enter && app.contains(el)) actions[el.dataset.enter]?.(el, ev, ctx());
});

/* ───────────── Links: #setup=… (a whole plan) and #open=… (from a Calendar event) ───────────── */
async function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const code = params.get('setup');
  const open = params.get('open');
  if (code) {
    try {
      const pl = await decodeSetup(code);
      const st = getState();
      if (!st && pl.h && isStandalone()) {
        // First start on the Home Screen, added from Kept in Safari on this iPhone:
        // carry on with everything Safari's Kept had, not just the plan.
        ui.tab = 'today';
        setState(applyHandoff(applySetup(null, pl, now().getTime()), pl.h));
        toast('Everything came along from Safari.', { icon: 'check', ms: 5000 });
      } else if (!st) {
        ui.ob.setup = pl;
        if (pl.h) {
          // Someone else's Safari address: welcome them with the plan alone, and keep only the
          // plan in the address, so a Home Screen app added from here starts its own setup.
          const { h, ...plan } = pl;
          params.set('setup', await encodeSetup(plan));
          history.replaceState(history.state, '', `#${params}`);
        }
      } else if (!st.meta.setups.includes(pl.id)) {
        if (st.meta.onboarded) newPlanSheet(pl);
        else setState(applySetup(st, pl, now().getTime()));
      }
    } catch (err) {
      console.warn(err);
      if (!getState()) toast('That setup link looks cut off. Ask for it again, or start from scratch.', { ms: 7000 });
    }
  }
  if (open && getState()?.meta.onboarded) {
    ui.tab = 'today';
    ui.open = open;
    render();
    document.getElementById(`row-${open}`)?.scrollIntoView({ block: 'center' });
  }
  render();
}

/**
 * In iPhone Safari, once set up, keep this Kept in the address, so "Add to Home Screen"
 * (which keeps the address but not Safari's storage) carries it across: the latest plan with
 * the same calendar ids, and the move-over part (setup done, reminders, settings, recent ticks),
 * so the Home Screen app opens where Safari left off. The fragment never reaches any server.
 */
const MAX_CODE = 6000; // characters; a long history sends fewer days of ticks
let hashTimer = null;
function syncSetupHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(async () => {
    const st = getState();
    if (!st || !st.sessions.length) return;
    if (!st.meta.setups.length) {
      update((d) => { d.meta.setups.push(newSetupId()); });
      return; // the update re-renders and comes back here
    }
    const plan = planPayload(st);
    let code = await encodeSetup({ ...plan, h: handoffPayload(st) });
    for (const days of [14, 3]) {
      if (code.length <= MAX_CODE) break;
      code = await encodeSetup({ ...plan, h: handoffPayload(st, days) });
    }
    const next = `#setup=${code}`;
    if (location.hash !== next) history.replaceState(history.state, '', next);
  }, 500);
}

/* ───────────── Clock: statuses move on by themselves ───────────── */
let lastActive = null;
function tick() {
  if (document.hidden) return;
  render();
  const c = ctx();
  if (!c.st?.meta.onboarded || !c.ov) return;
  const ids = new Set(c.ov.active.map((x) => x.s.id));
  if (lastActive) {
    for (const x of c.ov.active) {
      if (!lastActive.has(x.s.id) && x.st.kind === 'due') {
        toast(`Time for your ${x.s.name} pills`, { icon: 'bellRing', ms: 8000, action: 'Show', onAction: () => switchTab('today') });
        if (c.st.settings.sound) chime();
        if (c.st.settings.haptics) haptic('success');
      }
    }
  }
  lastActive = ids;
}

/* ───────────── Start ───────────── */
function boot() {
  initStore();
  if (DEMO && !getState()) {
    const st = demoState(now());
    st.calendar.sig = calendarSig(st);
    setState(st);
  }
  // Android and computers install Kept from the web app manifest. iPhone and iPad get none: with
  // one, Safari put an earlier address of the page on the Home Screen icon, not the current one
  // that syncSetupHash keeps. The Apple tags in index.html give the icon its name and picture.
  if (!isIOS) document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'manifest.webmanifest' }));
  root.classList.toggle('native-switch', 'switch' in HTMLInputElement.prototype);
  root.classList.toggle('ios', isIOS);
  root.classList.toggle('standalone', isStandalone());
  subscribe(render);
  render();
  readHash();
  const c = ctx();
  lastActive = new Set(c.ov ? c.ov.active.map((x) => x.s.id) : []);
  setInterval(tick, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('pageshow', tick);
  window.addEventListener('focus', tick);
  window.addEventListener('hashchange', readHash);

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      root.classList.toggle('is-scrolled', window.scrollY > 72);
      ticking = false;
    });
  }, { passive: true });

  if (window.visualViewport) {
    const vv = window.visualViewport;
    const onVV = () => root.style.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
    vv.addEventListener('resize', onVV);
    vv.addEventListener('scroll', onVV);
  }

  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker', err));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had) toast('Kept was updated', { icon: 'sparkle', action: 'Reload', onAction: () => location.reload(), ms: 8000 });
    });
  }
}

boot();
