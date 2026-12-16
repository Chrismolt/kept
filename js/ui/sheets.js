/** Every bottom sheet: editing, the calendar flow, guides, a day's record, sharing. */
import { html, raw } from '../core/dom.js';
import { getState, update } from '../core/store.js';
import { clock, clockOf, now, longDate } from '../core/time.js';
import { isIOS, isStandalone, can } from '../core/platform.js';
import {
  FORMS, FORM_KEYS, SWATCHES, ICONS, ICON_NAMES, unit, uid, orderedSessions, findSession,
  iconForTime, newSession, sortedSupps, pillCount,
} from '../domain/model.js';
import { buildICS, openCalendarFile, calendarSig, calendarState, alarmOffsets } from '../domain/calendar.js';
import { planPayload, encodeSetup, setupLink, applySetup } from '../domain/share.js';
import { fromKey, outcome, dayKey } from '../domain/schedule.js';
import { sheet, confirmSheet, toast, icon, pillArt, pillTile, TONES, plural, switchInput } from './kit.js';
import { lockScreenArt, installSteps, settingsArt } from './art.js';
import { markDone, skip, clearRecord } from './ops.js';

const SWATCH_NAMES = ['Yellow', 'Orange', 'Red', 'Pink', 'Lavender', 'Blue', 'Teal', 'Green', 'Deep green', 'Tan', 'Grey', 'White'];
const toneStyle = (ic) => `--tone:${(TONES[ic] || TONES.sun)[0]};--tone-d:${(TONES[ic] || TONES.sun)[1]}`;

const head = (title, { cancel = false, done = null, doneOff = false } = {}) => html`<div class="sheet-head">
  ${cancel ? html`<button type="button" class="link-btn" data-sa="cancel">Cancel</button>` : html`<span></span>`}
  <h2 class="sheet-title">${title}</h2>
  ${done ? html`<button type="button" class="link-btn link-btn--strong" data-sa="save" ${doneOff ? raw('disabled') : ''}>${done}</button>`
    : html`<button type="button" class="sheet-x" data-sa="close" aria-label="Close">${icon('close')}</button>`}
</div>`;

export function ringsText(settings, time = null) {
  const offs = alarmOffsets(settings);
  if (!time) return offs.length === 1 ? 'once, on time' : `on time, then again ${offs.slice(1).map((m) => `${m}`).join(' and ')} minutes later`;
  const [h, m] = time.split(':').map(Number);
  const times = offs.map((o) => {
    const d = new Date(2000, 0, 1, h, m + o);
    return clockOf(d);
  });
  return times.length === 1 ? times[0] : `${times.slice(0, -1).join(', ')} and ${times.at(-1)}`;
}

/* ───────────── Supplement ───────────── */
export function editSupp(id, { forSession = null } = {}) {
  const st = getState();
  const existing = id ? st.supps[id] : null;
  const d = existing
    ? { ...existing, note: existing.note || '' }
    : { id: uid('p'), name: '', form: 'capsule', color: SWATCHES[0], note: '', rx: false };
  const doses = {};
  for (const s of st.sessions) doses[s.id] = s.items.find((e) => e.sid === d.id)?.qty || 0;
  if (!existing && forSession) doses[forSession] = 1;

  const save = (api) => {
    const name = d.name.trim().slice(0, 60);
    if (!name) return;
    update((x) => {
      x.supps[d.id] = { id: d.id, name, form: d.form, color: d.color, note: d.note.trim().slice(0, 120), rx: !!d.rx };
      for (const s of x.sessions) {
        const q = doses[s.id] || 0;
        const i = s.items.findIndex((e) => e.sid === d.id);
        if (q > 0 && i >= 0) s.items[i].qty = q;
        else if (q > 0) s.items.push({ id: uid('e'), sid: d.id, qty: q });
        else if (i >= 0) s.items.splice(i, 1);
      }
    });
    api.close();
    toast(existing ? `${name} saved` : `${name} added`, { icon: 'check' });
  };

  sheet({
    label: existing ? `Edit ${existing.name}` : 'New supplement',
    cls: 'sheet--tall',
    render: () => {
      const sessions = orderedSessions(getState());
      return html`${head(existing ? 'Edit' : 'New supplement', { cancel: true, done: existing ? 'Done' : 'Add', doneOff: !d.name.trim() })}
        <div class="supp-hero" style="--c:${d.color}" data-key="hero">${raw(pillArt(d.form, d.color, 1, 108))}</div>
        <label class="field"><span class="field-label">Name</span>
          <input class="input" name="name" value="${d.name}" placeholder="e.g. Magnesium" autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="60"></label>
        <div class="field"><span class="field-label" id="lb-form">Shape</span>
          <div class="forms" role="radiogroup" aria-labelledby="lb-form">${FORM_KEYS.map((f) => html`<button type="button" role="radio" aria-checked="${d.form === f}" class="form-opt ${d.form === f ? 'is-on' : ''}" data-sa="form" data-v="${f}">${raw(pillArt(f, d.color, 1, 34))}<span>${FORMS[f].label}</span></button>`)}</div></div>
        <div class="field"><span class="field-label" id="lb-col">Colour</span>
          <div class="swatches" role="radiogroup" aria-labelledby="lb-col">${SWATCHES.map((c, i) => html`<button type="button" role="radio" aria-checked="${d.color === c}" aria-label="${SWATCH_NAMES[i]}" class="swatch ${d.color === c ? 'is-on' : ''}" style="--c:${c}" data-sa="color" data-v="${c}"></button>`)}</div></div>
        <div class="field"><span class="field-label">When you take it</span>
          ${sessions.length ? html`<div class="doses">${sessions.map((s) => {
            const q = doses[s.id] || 0;
            return html`<div class="dose ${q ? 'is-on' : ''}" style="${toneStyle(s.icon)}" data-key="dose-${s.id}">
              <span class="dose-icon">${icon(s.icon)}</span>
              <span class="dose-name">${s.name}<small>${clock(s.time)}</small></span>
              <span class="stepper">
                <button type="button" data-sa="dose" data-id="${s.id}" data-d="-1" aria-label="One less at ${s.name}" ${q ? '' : raw('disabled')}>${icon('minus')}</button>
                <output aria-live="polite">${q ? html`${q} <small>${unit(d.form, q)}</small>` : html`<small>none</small>`}</output>
                <button type="button" data-sa="dose" data-id="${s.id}" data-d="1" aria-label="One more at ${s.name}" ${q >= 20 ? raw('disabled') : ''}>${icon('plus')}</button>
              </span></div>`;
          })}</div>` : html`<p class="field-hint">Add a time of day first, on the Plan screen.</p>`}</div>
        <label class="field"><span class="field-label">Note <small>optional</small></span>
          <input class="input" name="note" value="${d.note}" placeholder="e.g. With food" maxlength="120" autocomplete="off" enterkeyhint="done"></label>
        <label class="field field--switch"><span class="field-label">Prescription medicine<small>Shows a small Rx mark</small></span>${switchInput(d.rx, 'name="rx"', 'Prescription medicine')}</label>
        ${existing ? html`<button type="button" class="btn btn--danger-plain" data-sa="delete">${icon('trash')}<span>Delete ${existing.name}</span></button>` : ''}`;
    },
    onAction: async (a, el, _ev, api) => {
      if (a === 'cancel') api.close();
      else if (a === 'save') save(api);
      else if (a === 'form') { d.form = el.dataset.v; api.refresh(); }
      else if (a === 'color') { d.color = el.dataset.v; api.refresh(); }
      else if (a === 'dose') {
        doses[el.dataset.id] = Math.max(0, Math.min(20, (doses[el.dataset.id] || 0) + Number(el.dataset.d)));
        api.refresh();
      } else if (a === 'delete') {
        const ok = await confirmSheet({ title: `Delete ${existing.name}?`, body: 'It comes off every time of day. Your history stays.', yes: 'Delete', danger: true });
        if (!ok) return;
        update((x) => {
          delete x.supps[d.id];
          for (const s of x.sessions) s.items = s.items.filter((e) => e.sid !== d.id);
        });
        api.close();
        toast(`${existing.name} deleted`, { icon: 'trash' });
      }
    },
    onInput: (t, _ev, api) => {
      if (t.name === 'name' || t.name === 'note') { d[t.name] = t.value; api.refresh(); }
    },
    onChange: (t, _ev, api) => {
      if (t.name === 'rx') { d.rx = t.checked; api.refresh(); }
    },
  });
}

/* ───────────── Time of day ───────────── */
export function editSession(id) {
  const st = getState();
  const existing = id ? findSession(st, id) : null;
  const d = existing
    ? { name: existing.name, time: existing.time, icon: existing.icon, iconSet: true }
    : { name: '', time: '21:00', icon: iconForTime('21:00'), iconSet: false };
  sheet({
    label: existing ? `Edit ${existing.name}` : 'New time of day',
    cls: 'sheet--tall',
    render: () => {
      const s = getState().settings;
      return html`${head(existing ? 'Edit time' : 'New time', { cancel: true, done: existing ? 'Done' : 'Add', doneOff: !d.name.trim() || !d.time })}
        <div class="time-hero" style="${toneStyle(d.icon)}"><span class="time-hero-icon">${icon(d.icon)}</span><span class="time-hero-t">${clock(d.time || '00:00')}</span></div>
        <label class="field"><span class="field-label">Name</span>
          <input class="input" name="name" value="${d.name}" placeholder="e.g. Breakfast, Bedtime" autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="30"></label>
        <label class="field"><span class="field-label">Time</span>
          <input class="input input--time" type="time" name="time" value="${d.time}" required></label>
        <div class="field"><span class="field-label" id="lb-ic">Symbol</span>
          <div class="icon-opts" role="radiogroup" aria-labelledby="lb-ic">${ICONS.map((ic) => html`<button type="button" role="radio" aria-checked="${d.icon === ic}" class="icon-opt ${d.icon === ic ? 'is-on' : ''}" style="${toneStyle(ic)}" data-sa="icon" data-v="${ic}">${icon(ic)}<span>${ICON_NAMES[ic]}</span></button>`)}</div></div>
        <p class="field-hint">${icon('bell')} Rings at ${ringsText(s, d.time || '00:00')}.</p>
        ${existing ? html`<button type="button" class="btn btn--danger-plain" data-sa="delete">${icon('trash')}<span>Delete ${existing.name}</span></button>` : ''}`;
    },
    onAction: async (a, el, _ev, api) => {
      if (a === 'cancel') api.close();
      else if (a === 'icon') { d.icon = el.dataset.v; d.iconSet = true; api.refresh(); }
      else if (a === 'save') {
        const name = d.name.trim().slice(0, 30);
        if (!name || !d.time) return;
        update((x) => {
          if (existing) {
            const s = findSession(x, existing.id);
            Object.assign(s, { name, time: d.time, icon: d.icon });
          } else {
            const s = newSession(name, d.time, now().getTime());
            s.icon = d.icon;
            x.sessions.push(s);
          }
        });
        api.close();
        toast(existing ? `${name} saved` : `${name} added`, { icon: 'check' });
      } else if (a === 'delete') {
        const ok = await confirmSheet({ title: `Delete ${existing.name}?`, body: 'Its pills stay in your list, and your history stays.', yes: 'Delete', danger: true });
        if (!ok) return;
        update((x) => {
          x.sessions = x.sessions.filter((s) => s.id !== existing.id);
          if (x.calendar.addedAt) x.calendar.removed.push({ id: existing.id, name: existing.name, time: existing.time });
        });
        api.close();
        toast(`${existing.name} deleted`, { icon: 'trash' });
      }
    },
    onInput: (t, _ev, api) => {
      if (t.name === 'name') d.name = t.value;
      if (t.name === 'time' && t.value) {
        d.time = t.value;
        if (!d.iconSet) d.icon = iconForTime(t.value);
      }
      api.refresh();
    },
    onChange: (t, _ev, api) => {
      if (t.name === 'time' && t.value) {
        d.time = t.value;
        if (!d.iconSet) d.icon = iconForTime(t.value);
        api.refresh();
      }
    },
  });
}

/* ───────────── Add things to a time ───────────── */
export function addTo(sessionId) {
  // Pills taken off while this list is open: tapping one again puts it back as it was.
  const offNow = {};
  sheet({
    label: `${findSession(getState(), sessionId)?.name || 'This time'} pills`,
    cls: 'sheet--tall',
    render: () => {
      const st = getState();
      const s = findSession(st, sessionId);
      if (!s) return '';
      const supps = sortedSupps(st);
      return html`${head(`${s.name} pills`)}
        ${supps.length ? html`<p class="sheet-text">Tap to add. Tap a ticked one to remove it.</p>` : ''}
        ${supps.length ? html`<ul class="pick">${supps.map((p) => {
          const e = s.items.find((x) => x.sid === p.id);
          return html`<li data-key="pk-${p.id}"><button type="button" class="pick-row ${e ? 'is-on' : ''}" data-sa="toggle" data-id="${p.id}" aria-pressed="${!!e}">
            ${pillTile(p, e?.qty || 1, 'tile--sm')}
            <span class="pick-name">${p.name}<small>${e ? `${e.qty} ${unit(p.form, e.qty)} at ${s.name}` : FORMS[p.form].label}</small></span>
            <span class="pick-mark">${icon(e ? 'check' : 'plus')}</span></button></li>`;
        })}</ul>` : html`<p class="sheet-text">Nothing in your list yet. Add your first one:</p>`}
        <button type="button" class="btn btn--soft btn--lg" data-sa="new">${icon('plus')}<span>New supplement</span></button>`;
    },
    onAction: (a, el, _ev, api) => {
      if (a === 'close') api.close();
      else if (a === 'new') { api.close(); setTimeout(() => editSupp(null, { forSession: sessionId }), 260); }
      else if (a === 'toggle') {
        update((x) => {
          const s = findSession(x, sessionId);
          const sid = el.dataset.id;
          const i = s.items.findIndex((e) => e.sid === sid);
          if (i >= 0) {
            offNow[sid] = { entry: s.items.splice(i, 1)[0], at: i };
          } else if (offNow[sid]) {
            s.items.splice(Math.min(offNow[sid].at, s.items.length), 0, offNow[sid].entry);
            delete offNow[sid];
          } else {
            s.items.push({ id: uid('e'), sid, qty: 1 });
          }
        });
      }
    },
  });
}

/* ───────────── Calendar reminders ───────────── */
export function eventLink(s) {
  // Only from Safari: an installed web app cannot be opened by a link, and Safari has its own storage.
  if (isStandalone()) return null;
  const url = new URL(location.href);
  url.search = '';
  url.hash = `open=${s.id}`;
  return url.href;
}

export function calendarSheet({ onDone } = {}) {
  sheet({
    label: 'Calendar reminders',
    cls: 'sheet--tall',
    data: { phase: 'intro', mode: null },
    render: (api) => {
      const st = getState();
      const state = calendarState(st);
      const sessions = orderedSessions(st).filter((s) => s.items.length);
      if (api.data.phase === 'confirm') {
        return html`${head('Calendar')}
          <div class="confirm-art">${icon('calendarCheck')}</div>
          <h3 class="confirm-title">Did they get added?</h3>
          <p class="sheet-text">${api.data.mode === 'download'
            ? 'Open the file that just downloaded, kept-reminders.ics, and your calendar app adds the reminders.'
            : state === 'none' ? 'Your iPhone showed a Calendar window. If you tapped Add All, you are set.' : 'If you tapped Update Event for each time, you are set.'}</p>
          <div class="sheet-actions">
            <button type="button" class="btn btn--primary btn--lg" data-sa="yes">${icon('check')}<span>Yes, they’re in Calendar</span></button>
            <button type="button" class="btn btn--soft" data-sa="send">${icon('refresh')}<span>Try again</span></button>
            <button type="button" class="btn btn--plain" data-sa="close">Not now</button>
          </div>`;
      }
      const removed = st.calendar.removed || [];
      const first = sessions[0];
      return html`${head(state === 'stale' ? 'Update reminders' : state === 'ok' ? 'Your reminders' : 'Reminders')}
        ${lockScreenArt(st, first)}
        <p class="sheet-text">${state === 'ok'
          ? html`Your ${plural(sessions.length, 'time')} are in your iPhone’s Calendar. Each one rings ${ringsText(st.settings)}, even when Kept is closed.`
          : html`Kept adds ${plural(sessions.length, 'time')} to your iPhone’s Calendar. Each one rings ${ringsText(st.settings)}, even when Kept is closed.`}</p>
        <ul class="cal-list">${sessions.map((s) => html`<li style="${toneStyle(s.icon)}"><span class="cal-li-icon">${icon(s.icon)}</span><span class="cal-li-text"><b>${s.name} pills · ${pillCount(st, s)} to take</b><span>Every day at ${clock(s.time)}</span></span></li>`)}</ul>
        ${removed.length ? html`<div class="cal-removed">
          <h3 class="mini-title">No longer in your plan</h3>
          ${removed.map((r) => html`<div class="cal-rem"><span>${r.name} · ${clock(r.time)}</span><button type="button" class="btn btn--soft btn--sm" data-sa="remove" data-id="${r.id}">Remove</button></div>`)}
          <p class="fine">Opens that reminder in Calendar. Tap “Delete Event”.</p>
        </div>` : ''}
        <button type="button" class="btn btn--primary btn--xl" data-sa="send">${icon('calendar')}<span>${state === 'none' ? 'Add to Calendar' : state === 'stale' ? 'Update Calendar' : 'Send to Calendar again'}</span></button>
        <p class="fine center">${!navigator.serviceWorker?.controller
          ? 'This downloads a calendar file; open it to add the reminders.'
          : state === 'none' ? 'Your iPhone asks first: tap “Add All”.' : 'For each time, tap “Update Event”. Nothing is duplicated.'}</p>
        <button type="button" class="btn btn--plain" data-sa="guide">${icon('bell')}<span>Make alerts stay on screen</span></button>`;
    },
    onAction: (a, el, _ev, api) => {
      if (a === 'close') api.close();
      else if (a === 'guide') { api.close(); setTimeout(persistentGuide, 260); }
      else if (a === 'send') {
        const ics = buildICS(getState(), { now: new Date(), link: eventLink });
        api.data.mode = openCalendarFile(ics);
        setTimeout(() => { api.data.phase = 'confirm'; api.refresh(); }, 700);
      } else if (a === 'remove') {
        const st = getState();
        const r = st.calendar.removed.find((x) => x.id === el.dataset.id);
        if (!r) return;
        openCalendarFile(buildICS({ ...st, sessions: [] }, { now: new Date(), remove: [r] }));
        setTimeout(() => update((x) => { x.calendar.removed = x.calendar.removed.filter((y) => y.id !== r.id); }), 600);
      } else if (a === 'yes') {
        update((x) => {
          x.calendar.addedAt = Date.now();
          x.calendar.sig = calendarSig(x);
          x.calendar.seq = (x.calendar.seq || 0) + 1;
        });
        api.close();
        toast('Reminders are on', { icon: 'bellRing' });
        if (onDone) setTimeout(onDone, 300);
        else if (!getState().meta.tipsSeen.persist) setTimeout(persistentGuide, 500);
      }
    },
  });
}

/* ───────────── Guides ───────────── */
export function persistentGuide() {
  sheet({
    label: 'Make reminders hard to miss',
    cls: 'sheet--tall',
    render: () => html`${head('Hard to miss')}
      ${settingsArt()}
      <ol class="howto">
        <li>Open <b>Settings</b>, tap <b>Notifications</b>, then <b>Calendar</b>.</li>
        <li>Check <b>Allow Notifications</b> is on.</li>
        <li>Tap <b>Banner Style</b> and choose <b>Persistent</b>.</li>
      </ol>
      <p class="sheet-text">Persistent banners stay at the top of the screen until you swipe them away, so a reminder can’t slip past while you’re busy.</p>
      <p class="tip">${icon('info')}<span>Using a Focus, like Sleep or Work? Allow Calendar in Settings → Focus, or reminders arrive silently.</span></p>
      <button type="button" class="btn btn--primary btn--lg" data-sa="close">Got it</button>`,
    onAction: (a, _el, _ev, api) => { if (a === 'close') api.close(); },
    onClose: () => update((x) => { x.meta.tipsSeen.persist = true; }),
  });
}

export function installSheet() {
  // Once the page is scrolled down, Safari shrinks its bar and hides the Share and ••• buttons
  // that the steps start with. Back at the top of the page, Safari shows them again.
  window.scrollTo(0, 0);
  sheet({
    label: 'Put Kept on your Home Screen',
    render: () => html`${head('Home Screen')}
      <p class="sheet-lead">Put Kept on your Home Screen. It opens full screen, like an app.</p>
      ${installSteps()}
      <p class="fine">Your plan, reminders and ticks come along.</p>
      <button type="button" class="btn btn--primary btn--lg" data-sa="close">Got it</button>`,
    onAction: (a, _el, _ev, api) => { if (a === 'close') api.close(); },
  });
}

/* ───────────── One day's record ───────────── */
export function daySheet(key) {
  sheet({
    label: longDate(fromKey(key)),
    render: () => {
      const st = getState();
      const t = now();
      const today = dayKey(t, st.settings.dayStart);
      const rows = orderedSessions(st).map((s) => ({ s, o: outcome(st, key, s, t, today), rec: st.log[key]?.[s.id] })).filter((x) => x.o);
      const label = (x) => ({
        done: `Taken${x.rec?.at ? ` at ${clockOf(new Date(x.rec.at))}` : ''}`,
        partial: 'Some taken', skipped: 'Skipped', missed: 'Not ticked', open: 'Still open',
      })[x.o];
      return html`${head(longDate(fromKey(key)))}
        ${rows.length ? html`<ul class="daylist">${rows.map((x) => html`<li class="dl-row is-${x.o}" style="${toneStyle(x.s.icon)}" data-key="dl-${x.s.id}">
          <span class="dl-icon">${icon(x.o === 'done' ? 'check' : x.s.icon)}</span>
          <span class="dl-text"><b>${x.s.name}</b><span>${clock(x.s.time)} · ${label(x)}</span></span>
          <span class="dl-acts">${['done', 'partial', 'skipped'].includes(x.o)
            ? html`<button type="button" class="btn btn--plain btn--sm" data-sa="clear" data-id="${x.s.id}">Undo</button>`
            : html`<button type="button" class="btn btn--soft btn--sm" data-sa="done" data-id="${x.s.id}">Taken</button><button type="button" class="btn btn--plain btn--sm" data-sa="skip" data-id="${x.s.id}">Skipped</button>`}</span>
        </li>`)}</ul>` : html`<p class="sheet-text">Nothing was planned for this day.</p>`}
        <p class="fine">Fixing a day you forgot to tick keeps your history honest.</p>`;
    },
    onAction: (a, el, _ev, api) => {
      if (a === 'close') api.close();
      else if (a === 'done') markDone(el.dataset.id, { key, from: el });
      else if (a === 'skip') skip(el.dataset.id, { key });
      else if (a === 'clear') clearRecord(el.dataset.id, { key });
    },
  });
}

/* ───────────── Sharing a plan ───────────── */
export function planSummary(pl) {
  return html`<div class="preview">${pl.s.map(([name, time, ic, items]) => html`<div class="pv-row" style="${toneStyle(ic)}">
    <span class="pv-icon">${icon(ic)}</span>
    <span class="pv-text"><b>${name}</b><span>${clock(time)} · ${plural(items.reduce((n, [, q]) => n + q, 0), 'pill')}</span></span>
    <span class="pv-pills">${items.slice(0, 7).map(([pi, q]) => {
      const [, form, color] = pl.p[pi];
      return raw(`<span class="tile tile--xs" style="--c:${color}">${pillArt(form, color, q)}</span>`);
    })}</span></div>`)}</div>`;
}

export function shareSheet() {
  const st = getState();
  const pl = planPayload(st);
  let link = '';
  encodeSetup(pl).then((code) => { link = setupLink(code); });
  sheet({
    label: 'Share your plan',
    cls: 'sheet--tall',
    render: () => html`${head('Share your plan')}
      <p class="sheet-lead">A link that sets up Kept with this exact plan: for a new phone, or for someone who helps with your pills.</p>
      ${planSummary(pl)}
      <div class="sheet-actions">
        ${can.share ? html`<button type="button" class="btn btn--primary btn--lg" data-sa="share">${icon('share')}<span>Share link</span></button>` : ''}
        <button type="button" class="btn ${can.share ? 'btn--soft' : 'btn--primary btn--lg'}" data-sa="copy">${icon('link')}<span>Copy link</span></button>
      </div>
      <p class="fine">The plan is written inside the link itself and isn’t stored online. Anyone you send it to can see what’s in it. History stays on this phone.</p>`,
    onAction: async (a, _el, _ev, api) => {
      if (a === 'close') return api.close();
      if (!link) link = setupLink(await encodeSetup(pl));
      if (a === 'share') {
        try { await navigator.share({ title: 'My Kept plan', text: 'Set up Kept with my plan:', url: link }); } catch { /* cancelled */ }
      } else if (a === 'copy') {
        try { await navigator.clipboard.writeText(link); toast('Link copied', { icon: 'check' }); } catch { toast('Could not copy. Try Share instead.'); }
      }
    },
  });
}

/** A plan link arrived while a plan already exists. */
export function newPlanSheet(pl) {
  sheet({
    label: 'A plan was shared with you',
    cls: 'sheet--tall',
    render: () => html`${head('New plan')}
      <p class="sheet-lead">Someone shared a plan with you. Use it instead of your current one? Your history stays.</p>
      ${planSummary(pl)}
      <div class="sheet-actions">
        <button type="button" class="btn btn--primary btn--lg" data-sa="use">${icon('check')}<span>Use this plan</span></button>
        <button type="button" class="btn btn--plain" data-sa="close">Keep my current plan</button>
      </div>`,
    onAction: (a, _el, _ev, api) => {
      if (a === 'use') {
        update((x) => applySetup(x, pl, now().getTime()));
        api.close('used');
        toast('New plan in place', { icon: 'check' });
      } else if (a === 'close') api.close();
    },
    onClose: (result) => {
      if (result !== 'used') update((x) => { x.meta.setups = [...new Set([...x.meta.setups, pl.id])]; });
    },
  });
}
