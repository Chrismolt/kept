/** History: the run of days, a month of rings (one segment per time of day), and patterns. */
import { html, raw } from '../core/dom.js';
import { monthTitle, firstWeekday, weekdayLetter, now as clockNow } from '../core/time.js';
import { orderedSessions } from '../domain/model.js';
import { dayKey, ymd, addDays, outcome, streak, bestStreak, adherence, firstKey, dayResult } from '../domain/schedule.js';
import { icon, skyAt, starsSVG, TONES } from './kit.js';

const C = 2 * Math.PI * 15;

/** A ring split into one segment per time of day, coloured by what happened. */
export function dayRing(st, key, now, size = 36) {
  const today = dayKey(now, st.settings.dayStart);
  const outs = orderedSessions(st).map((s) => outcome(st, key, s, now, today)).filter(Boolean);
  if (!outs.length) return raw(`<svg class="ring" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rs rs--empty"/></svg>`);
  const n = outs.length;
  const gap = n > 1 ? 3 : 0;
  const len = C / n - gap;
  const segs = outs.map((o, i) => `<circle cx="18" cy="18" r="15" class="rs rs--${o}" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-(i * C) / n - gap / 2).toFixed(2)}" transform="rotate(-90 18 18)"/>`).join('');
  return raw(`<svg class="ring" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">${segs}</svg>`);
}

function monthGrid(st, ui, now) {
  const today = dayKey(now, st.settings.dayStart);
  const first = firstKey(st);
  const [y, m] = (ui.month || today.slice(0, 7)).split('-').map(Number);
  const start = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const fw = firstWeekday(); // 1 = Monday … 7 = Sunday
  const lead = (start.getDay() - (fw % 7) + 7) % 7;
  const head = Array.from({ length: 7 }, (_, i) => weekdayLetter(addDays(start, i - lead)));
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(html`<span class="day day--pad"></span>`);
  for (let d = 1; d <= days; d++) {
    const date = new Date(y, m - 1, d);
    const key = ymd(date);
    const future = key > today;
    const before = key < first;
    const r = future || before ? null : dayResult(st, key, now);
    const cls = [
      'day',
      key === today ? 'is-today' : '',
      future ? 'is-future' : '',
      before ? 'is-before' : '',
      r?.perfect ? 'is-perfect' : '',
    ].join(' ');
    const label = date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    const status = r ? (r.exp ? `${r.done} of ${r.exp} taken` : 'nothing planned') : future ? 'not yet' : 'before you started';
    cells.push(future || before
      ? html`<span class="${cls}" aria-label="${label}, ${status}"><span class="day-n">${d}</span></span>`
      : html`<button type="button" class="${cls}" data-action="day" data-key="${key}" aria-label="${label}, ${status}">${dayRing(st, key, now)}<span class="day-n">${d}</span></button>`);
  }
  const prevOk = ymd(new Date(y, m - 1, 0)) >= first.slice(0, 8) + '01';
  const nextOk = `${y}-${String(m).padStart(2, '0')}` < today.slice(0, 7);
  return html`<section class="card month" data-key="month">
    <header class="month-head">
      <button type="button" class="icon-btn" data-action="month" data-dir="-1" ${prevOk ? '' : raw('disabled')} aria-label="Previous month">${icon('chevL')}</button>
      <h2 class="month-title">${monthTitle(start)}</h2>
      <button type="button" class="icon-btn" data-action="month" data-dir="1" ${nextOk ? '' : raw('disabled')} aria-label="Next month">${icon('chevR')}</button>
    </header>
    <div class="month-dow" aria-hidden="true">${head.map((l) => html`<span>${l}</span>`)}</div>
    <div class="month-grid">${cells}</div>
    <ul class="legend" aria-hidden="true">
      <li><i class="lg lg--done"></i>Taken</li><li><i class="lg lg--partial"></i>Some</li>
      <li><i class="lg lg--skipped"></i>Skipped</li><li><i class="lg lg--missed"></i>Missed</li>
    </ul>
  </section>`;
}

export function renderHistory(ctx) {
  const { st, ui } = ctx;
  const now = ctx.now || clockNow();
  const sky = skyAt(now);
  const run = streak(st, now);
  const best = bestStreak(st, now);
  const adh = adherence(st, now, 30);
  const pct = adh.pct == null ? '–' : `${Math.round(adh.pct * 100)}%`;
  const sessions = orderedSessions(st).filter((s) => s.items.length);
  const rows = sessions.map((s) => ({ s, p: adh.per[s.id] })).filter((x) => x.p?.exp);
  const weakest = rows.length > 1 ? rows.reduce((a, b) => (b.p.pct < a.p.pct ? b : a)) : null;
  const strongest = rows.length > 1 ? rows.reduce((a, b) => (b.p.pct > a.p.pct ? b : a)) : null;
  const tip = weakest && weakest.p.exp >= 5 && weakest.p.pct < 0.85 && strongest.p.pct - weakest.p.pct > 0.08
    ? `${weakest.s.name} slips most often. Keeping those pills where you eat, or moving the time to when you are usually home, often helps.`
    : null;
  return html`
    <header class="sky sky--short sky--stats" style="--sky-top:${sky.top};--sky-bot:${sky.bot}" data-key="sky">
      ${starsSVG(sky.night)}
      <div class="sky-inner">
        <h1 class="sky-title" id="screen-title">History</h1>
        <div class="stats">
          <div class="stat stat--main"><span class="stat-icon">${icon('flame')}</span><b>${run}</b><span>${run === 1 ? 'day' : 'days'} in a row</span></div>
          <div class="stat"><b>${pct}</b><span>taken, last 30 days</span></div>
          <div class="stat"><b>${best}</b><span>best run</span></div>
        </div>
      </div>
    </header>
    <div class="page" data-key="page-history">
      ${monthGrid(st, ui, now)}
      ${rows.length ? html`<section class="card per" data-key="per">
        <h2 class="card-title">Each time of day · last 30 days</h2>
        <ul class="per-list">${rows.map(({ s, p }) => {
          const [c] = TONES[s.icon] || TONES.sun;
          const v = Math.round(p.pct * 100);
          return html`<li class="per-row" style="--tone:${c}">
            <span class="per-icon">${icon(s.icon)}</span>
            <span class="per-name">${s.name}</span>
            <span class="per-bar" role="img" aria-label="${s.name}: ${v}%"><i style="width:${v}%"></i></span>
            <span class="per-v">${v}%</span>
          </li>`;
        })}</ul>
        ${tip ? html`<p class="per-tip">${icon('sparkle')}<span>${tip}</span></p>` : ''}
      </section>` : ''}
      <p class="fine">A day counts toward your run when every time is either taken or deliberately skipped. Tap a day to fix anything you forgot to tick.</p>
    </div>`;
}

export function shiftMonth(ui, st, dir) {
  const today = dayKey(clockNow(), st.settings.dayStart);
  const [y, m] = (ui.month || today.slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m - 1 + dir, 1);
  ui.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

