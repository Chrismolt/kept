/** Settings: reminders, feel, the day boundary, your data, and what Kept is. */
import { html, raw } from '../core/dom.js';
import { update, setState, exportJSON, DEMO } from '../core/store.js';
import { now } from '../core/time.js';
import { isIOS, isAndroid, isStandalone, can } from '../core/platform.js';
import { migrate, orderedSessions } from '../domain/model.js';
import { icon, skyAt, starsSVG, toast, confirmSheet, switchInput } from './kit.js';
import { calendarCard } from './plan.js';
import { ringsText, shareSheet, persistentGuide, installSheet } from './sheets.js';

export const VERSION = '1.0.0';

const seg = (label, key, value, opts) => {
  const i = Math.max(0, opts.findIndex(([v]) => v === value));
  return html`<div class="seg" role="radiogroup" aria-label="${label}" style="--n:${opts.length};--i:${i}">
    ${opts.map(([v, text]) => html`<button type="button" role="radio" aria-checked="${v === value}" class="seg-opt ${v === value ? 'is-on' : ''}" data-action="set" data-k="${key}" data-v="${v}">${text}</button>`)}
  </div>`;
};

const row = (ic, color, label, control, sub = '') => html`<div class="row">
  <span class="row-icon" style="--c:${color}">${icon(ic)}</span>
  <span class="row-label">${label}${sub ? html`<small>${sub}</small>` : ''}</span>
  <span class="row-ctl">${control}</span></div>`;

const linkRow = (ic, color, label, action, sub = '', danger = false) => html`<button type="button" class="row row--link ${danger ? 'row--danger' : ''}" data-action="${action}">
  <span class="row-icon" style="--c:${color}">${icon(ic)}</span>
  <span class="row-label">${label}${sub ? html`<small>${sub}</small>` : ''}</span>
  <span class="row-chev">${icon('chevR')}</span></button>`;

export function renderSettings(ctx) {
  const { st } = ctx;
  const s = st.settings;
  const sky = skyAt(now());
  const first = orderedSessions(st).find((x) => x.items.length);
  const canHaptic = isIOS || isAndroid;
  return html`
    <header class="sky sky--short" style="--sky-top:${sky.top};--sky-bot:${sky.bot}" data-key="sky">
      ${starsSVG(sky.night)}
      <div class="sky-inner"><h1 class="sky-title" id="screen-title">Settings</h1></div>
    </header>
    <div class="page" data-key="page-settings">
      <section class="group">
        <h2 class="group-title">You</h2>
        <div class="card list">
          <label class="row">
            <span class="row-icon" style="--c:#5A7FD8">${icon('person')}</span>
            <span class="row-label">Name</span>
            <input class="row-input" data-input="name" value="${st.profile.name}" placeholder="Optional" autocomplete="given-name" autocapitalize="words" maxlength="40" enterkeyhint="done">
          </label>
        </div>
      </section>

      <section class="group">
        <h2 class="group-title">Reminders</h2>
        ${calendarCard(st)}
        <div class="card list">
          ${row('bellRing', '#E8892B', 'Ring again', seg('Ring again', 'nagCount', s.nagCount, [[0, 'Off'], [1, '1×'], [2, '2×'], [3, '3×']]))}
          ${s.nagCount ? row('clock', '#E8892B', 'Every', seg('Every', 'nagEvery', s.nagEvery, [[5, '5'], [10, '10'], [15, '15'], [30, '30']]), 'minutes') : ''}
          <p class="row-note">${first ? html`${first.name} rings at ${ringsText(s, first.time)}.` : html`Each time rings ${ringsText(s)}.`} ${st.calendar.addedAt ? 'After a change, update Calendar.' : ''}</p>
          ${linkRow('bell', '#D9513A', 'Make alerts stay on screen', 'guide', 'Persistent banners')}
          ${isIOS && !isStandalone() ? linkRow('addSquare', '#1E7A5A', 'Put Kept on your Home Screen', 'install') : ''}
          ${can.badge && isStandalone() ? row('phone', '#D9513A', 'Badge on the app icon', switchInput(s.badge, 'data-change="badge"', 'Badge on the app icon'), 'How many times are waiting') : ''}
        </div>
      </section>

      <section class="group">
        <h2 class="group-title">Feel</h2>
        <div class="card list">
          ${row('sound', '#43ADA4', 'Sound when done', switchInput(s.sound, 'data-change="sound"', 'Sound when done'))}
          ${canHaptic ? row('vibrate', '#43ADA4', 'Haptics', switchInput(s.haptics, 'data-change="haptics"', 'Haptics')) : ''}
          ${row('theme', '#5865C9', 'Look', seg('Look', 'theme', s.theme, [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]))}
          <label class="row">
            <span class="row-icon" style="--c:#5865C9">${icon('moon')}</span>
            <span class="row-label">New day starts<small>Late doses still count for the day before</small></span>
            <select class="row-select" data-change="dayStart" aria-label="New day starts">
              ${[0, 1, 2, 3, 4, 5].map((h) => html`<option value="${h}" ${h === s.dayStart ? raw('selected') : ''}>${h === 0 ? 'Midnight' : `${h}:00`}</option>`)}
            </select>
          </label>
        </div>
      </section>

      <section class="group">
        <h2 class="group-title">Your plan & data</h2>
        <div class="card list">
          ${linkRow('share', '#1E7A5A', 'Share your plan', 'share', 'A link that sets up another phone')}
          ${linkRow('download', '#5A7FD8', 'Back up', 'backup', 'Save everything to a file')}
          ${linkRow('upload', '#5A7FD8', 'Restore', 'restore', 'From a backup file')}
          ${linkRow('trash', '#D9513A', 'Start over', 'reset', 'Erase Kept on this phone', true)}
        </div>
        <input type="file" accept="application/json,.json" id="restore-file" data-change="restoreFile" hidden>
      </section>

      <section class="about">
        <p class="about-name">Kept <span>${VERSION}${DEMO ? ' · demo' : ''}</span></p>
        <p>No account, no tracking, no ads. Your plan and history stay on this phone.</p>
        <p>Kept is a reminder, not medical advice. Check doses and timing with your doctor or pharmacist.</p>
      </section>
    </div>`;
}

export const settingsActions = {
  set: (el) => {
    const k = el.dataset.k;
    const val = el.dataset.v;
    const v = k === 'theme' ? val : Number(val);
    update((x) => { x.settings[k] = v; });
  },
  guide: () => persistentGuide(),
  install: () => installSheet(),
  share: () => shareSheet(),
  backup: () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kept-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('Backup saved', { icon: 'download' });
  },
  restore: () => document.getElementById('restore-file')?.click(),
  reset: async (_el, _ev, ctx) => {
    const ok = await confirmSheet({
      title: 'Erase Kept on this phone?',
      body: 'Your plan and history are deleted from this phone. Reminders already in Calendar stay there until you delete them in Calendar.',
      yes: 'Erase everything', danger: true,
    });
    if (!ok) return;
    setState(null);
    ctx.ui.ob = { i: 0, setup: null };
    ctx.ui.tab = 'today';
    ctx.go();
  },
};

export const settingsInputs = {
  name: (el) => update((x) => { x.profile.name = el.value.slice(0, 40); }),
};

export const settingsChanges = {
  sound: (el) => update((x) => { x.settings.sound = el.checked; }),
  haptics: (el) => update((x) => { x.settings.haptics = el.checked; }),
  dayStart: (el) => update((x) => { x.settings.dayStart = Number(el.value); }),
  badge: async (el) => {
    let on = el.checked;
    if (on && 'Notification' in window && Notification.permission !== 'granted') {
      try { on = (await Notification.requestPermission()) === 'granted'; } catch { on = false; }
      if (!on) toast('Badges need notification permission.');
    }
    update((x) => { x.settings.badge = on; });
  },
  restoreFile: async (el, _ev, ctx) => {
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const next = migrate(data?.app === 'kept' ? data.state : null);
      if (!next || !Array.isArray(next.sessions)) throw new Error('not a Kept backup');
      const ok = await confirmSheet({ title: 'Replace everything with this backup?', body: 'Your current plan and history on this phone are replaced.', yes: 'Restore' });
      if (!ok) return;
      setState(next);
      ctx.go();
      toast('Backup restored', { icon: 'check' });
    } catch {
      toast('That file isn’t a Kept backup.');
    }
  },
};

