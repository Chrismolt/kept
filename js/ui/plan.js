/** Plan: the times of day, what goes in each, and everything taken. */
import { html } from '../core/dom.js';
import { clock, now } from '../core/time.js';
import { unit, orderedSessions, itemsOf, pillCount, sessionsUsing, sortedSupps } from '../domain/model.js';
import { calendarState, alarmOffsets } from '../domain/calendar.js';
import { icon, pillTile, skyAt, starsSVG, TONES, plural } from './kit.js';

export function calendarCard(st) {
  const state = calendarState(st);
  const offs = alarmOffsets(st.settings);
  const rings = offs.length === 1 ? 'once, on time' : `on time, then ${offs.slice(1).map((m) => `+${m}`).join(', ')} min`;
  const added = st.calendar.addedAt ? new Date(st.calendar.addedAt) : null;
  const title = state === 'none' ? 'Reminders are off' : state === 'stale' ? 'Reminders need an update' : 'Reminders are on';
  const text = state === 'none'
    ? 'Add your times to the iPhone Calendar so it rings even when Kept is closed.'
    : state === 'stale'
      ? 'You changed your plan. Send the new version to Calendar.'
      : `In your Calendar since ${added.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}. Each time rings ${rings}.`;
  return html`<section class="card cal-card is-${state}" data-key="cal-card">
    <span class="cal-icon">${icon(state === 'ok' ? 'calendarCheck' : state === 'stale' ? 'refresh' : 'bellRing')}</span>
    <div class="cal-text"><h2>${title}</h2><p>${text}</p></div>
    <button type="button" class="btn ${state === 'ok' ? 'btn--soft' : 'btn--primary'} btn--sm" data-action="calendar">${state === 'none' ? 'Set up' : state === 'stale' ? 'Update' : 'Manage'}</button>
  </section>`;
}

export function renderPlan(ctx) {
  const { st } = ctx;
  const sky = skyAt(now());
  const sessions = orderedSessions(st);
  const supps = sortedSupps(st);
  const totalPills = sessions.reduce((n, s) => n + pillCount(st, s), 0);
  const sub = sessions.length
    ? `${plural(sessions.length, 'time')} a day · ${plural(supps.length, 'supplement')} · ${plural(totalPills, 'pill')}`
    : 'Start with your times of day';
  return html`
    <header class="sky sky--short" style="--sky-top:${sky.top};--sky-bot:${sky.bot}" data-key="sky">
      ${starsSVG(sky.night)}
      <div class="sky-inner">
        <h1 class="sky-title" id="screen-title">Your plan</h1>
        <p class="sky-sub">${sub}</p>
      </div>
    </header>
    <div class="page" data-key="page-plan">
      ${sessions.length ? calendarCard(st) : ''}
      <div class="plan-list">
        ${sessions.map((s) => {
          const items = itemsOf(st, s);
          const [c, d] = TONES[s.icon] || TONES.sun;
          return html`<article class="card sc" style="--tone:${c};--tone-d:${d}" data-key="sc-${s.id}">
            <button type="button" class="sc-head" data-action="editSession" data-id="${s.id}" aria-label="Edit ${s.name}">
              <span class="sc-icon">${icon(s.icon)}</span>
              <span class="sc-title"><span class="sc-name">${s.name}</span><span class="sc-meta">${clock(s.time)}${items.length ? ` · ${plural(pillCount(st, s), 'pill')}` : ''}</span></span>
              <span class="sc-edit">${icon('pencil')}</span>
            </button>
            ${items.length ? html`<ul class="sc-items">${items.map(({ e, s: p }) => html`<li data-key="sci-${e.id}">
              <button type="button" class="sc-item" data-action="editSupp" data-id="${p.id}">
                ${pillTile(p, e.qty, 'tile--sm')}
                <span class="sc-item-text"><span class="sc-item-name">${p.name}${p.rx ? html` <span class="rx">Rx</span>` : ''}</span>
                <span class="sc-item-dose">${e.qty} ${unit(p.form, e.qty)}${p.note ? ` · ${p.note}` : ''}</span></span>
                <span class="sc-item-chev">${icon('chevR')}</span>
              </button></li>`)}</ul>` : html`<p class="sc-empty">Nothing here yet.</p>`}
            <button type="button" class="sc-add" data-action="addTo" data-id="${s.id}">${items.length
              ? html`${icon('plusMinus')}<span>Add or remove ${s.name} pills</span>`
              : html`${icon('plus')}<span>Add to ${s.name}</span>`}</button>
          </article>`;
        })}
        <button type="button" class="add-time" data-action="newSession">${icon('clock')}<span>Add a time of day</span></button>
      </div>

      ${supps.length ? html`<h2 class="section-title">Everything you take</h2>
        <div class="cabinet">${supps.map((p) => {
          const where = sessionsUsing(st, p.id);
          return html`<button type="button" class="cab" data-action="editSupp" data-id="${p.id}" data-key="cab-${p.id}">
            ${pillTile(p, 1, 'tile--lg')}
            <span class="cab-name">${p.name}</span>
            <span class="cab-where">${where.length ? where.map((s) => s.name).join(' · ') : 'Not scheduled'}</span>
          </button>`;
        })}
        <button type="button" class="cab cab--new" data-action="newSupp">${icon('plus')}<span class="cab-name">New</span></button>
        </div>` : ''}
    </div>`;
}
