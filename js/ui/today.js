/** Today: the sky, the sun arc, the time that needs you now, and the whole day below. */
import { html } from '../core/dom.js';
import { clock, clockOf, duration, longDate, greeting } from '../core/time.js';
import { isIOS, isStandalone } from '../core/platform.js';
import { unit, pillCount } from '../domain/model.js';
import { HANDLED, streak } from '../domain/schedule.js';
import { calendarState } from '../domain/calendar.js';
import { icon, pillTile, skyAt, starsSVG, arcSVG, TONES, plural } from './kit.js';
import { sealArt } from './art.js';

const tone = (s) => TONES[s.icon] || TONES.sun;
const toneStyle = (s) => `--tone:${tone(s)[0]};--tone-d:${tone(s)[1]}`;

/* Lateness, said kindly: minutes while they help, then simply that it's still open. */
const LONG_LATE = 90;
const lateLong = (x) => x.st.mins >= LONG_LATE;

/** What a closed day left out, said plainly: "Lunch skipped", "Breakfast and Dinner partly taken". */
const andList = (names) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(names);
function leftOut(ov) {
  const named = (kind, words) => {
    const names = ov.list.filter((x) => x.st.kind === kind).map((x) => x.s.name);
    return names.length ? [`${andList(names)} ${words}`] : [];
  };
  return [...named('skipped', 'skipped'), ...named('partial', 'partly taken')].join(', ');
}

export function chip(x) {
  const { kind } = x.st;
  switch (kind) {
    case 'done': return html`<span class="chip chip--done">${icon('check')}Taken ${clockOf(new Date(x.st.done))}</span>`;
    case 'partial': return html`<span class="chip chip--partial">Some taken</span>`;
    case 'skipped': return html`<span class="chip chip--skip">Skipped</span>`;
    case 'missed': return html`<span class="chip chip--late">Missed</span>`;
    case 'due': return html`<span class="chip chip--due"><i class="pulse"></i>Due now</span>`;
    case 'late': return html`<span class="chip chip--late"><i class="pulse"></i>${lateLong(x) ? 'Still waiting' : `Late · ${duration(x.st.mins)}`}</span>`;
    case 'soon': return html`<span class="chip chip--soon">In ${duration(-x.st.mins)}</span>`;
    case 'upcoming': return html`<span class="chip chip--later">In ${duration(-x.st.mins)}</span>`;
    case 'none': return html`<span class="chip chip--muted">Starts tomorrow</span>`;
    default: return '';
  }
}

export function itemList(st, x, key, compact = false) {
  const rec = st.log[key]?.[x.s.id];
  const all = x.st.kind === 'done';
  return html`<ul class="items ${compact ? 'items--compact' : ''}">${x.items.map(({ e, s }) => {
    const on = all || !!rec?.it?.[e.id];
    return html`<li data-key="it-${e.id}"><button type="button" class="item ${on ? 'is-on' : ''}" data-action="tick" data-id="${x.s.id}" data-eid="${e.id}" aria-pressed="${on}">
      ${pillTile(s, e.qty)}
      <span class="item-text">
        <span class="item-name">${s.name}${s.rx ? html` <span class="rx" title="Prescription">Rx</span>` : ''}</span>
        <span class="item-dose">${e.qty} ${unit(s.form, e.qty)}${s.note ? html`<span class="item-note"> · ${s.note}</span>` : ''}</span>
      </span>
      <span class="tick" aria-hidden="true">${icon('check')}</span>
    </button></li>`;
  })}</ul>`;
}

function hero(ctx) {
  const { st, ov, now } = ctx;
  const lead = ov.active[0];
  if (lead) {
    const s = lead.s;
    const late = lead.st.kind === 'late';
    const others = ov.active.slice(1);
    const ticked = lead.st.ticked || 0;
    return html`<article class="hero is-${lead.st.kind}" style="${toneStyle(s)}" data-key="hero-${s.id}" aria-labelledby="hero-title">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="hero-top">
        <span class="hero-icon">${icon(s.icon)}</span>
        <div class="hero-head">
          <p class="hero-kicker"><i class="pulse"></i>${!late ? 'Time for your pills' : lateLong(lead) ? 'Still waiting' : `Late by ${duration(lead.st.mins)}`}</p>
          <h2 class="hero-title" id="hero-title">${s.name}</h2>
        </div>
        <span class="hero-time">${clock(s.time)}</span>
      </div>
      <button type="button" class="btn btn--primary btn--xl btn--done" data-action="done" data-id="${s.id}">
        ${icon('check')}<span>${ticked ? 'Took the rest' : 'Took them all'}</span>
      </button>
      <div class="hero-sub">
        ${ticked ? html`<button type="button" class="btn btn--plain btn--sm" data-action="partial" data-id="${s.id}">Only the ${ticked} I ticked</button>` : ''}
        <button type="button" class="btn btn--plain btn--sm" data-action="skip" data-id="${s.id}">Skip this time</button>
      </div>
      <p class="hero-list-title">${plural(pillCount(st, s), 'pill')}<span>Tap one to tick it off on its own</span></p>
      ${itemList(st, lead, ov.key)}
      ${others.length ? html`<p class="hero-also">${icon('clock')} Also waiting: ${others.map((o) => o.s.name).join(', ')}</p>` : ''}
    </article>`;
  }
  if (ov.allDone) {
    const run = streak(st, now);
    // Tomorrow every time counts (even one set up after its hour today), so it starts with the earliest.
    const nextFirst = ov.list[0];
    const colors = [...new Set(ov.list.flatMap((x) => x.items.map(({ s }) => s.color)))];
    const left = ov.allKept ? '' : `${leftOut(ov)}. `;
    return html`<article class="hero hero--done" data-key="hero-done">
      ${sealArt(colors)}
      <h2 class="hero-title">${ov.allKept ? 'All kept today' : 'Done for today'}</h2>
      <p class="hero-text">${run > 1 ? html`<b>${run} days in a row.</b> ` : ''}${left}Next: ${nextFirst.s.name} tomorrow at ${clock(nextFirst.s.time)}.</p>
    </article>`;
  }
  if (ov.fresh) {
    const first = ov.list[0];
    return html`<article class="hero hero--fresh" data-key="hero-fresh">
      <span class="hero-icon hero-icon--brand">${icon('sprout')}</span>
      <h2 class="hero-title">You’re all set</h2>
      <p class="hero-text">Your first reminder is ${first.s.name} tomorrow at ${clock(first.s.time)}. Times earlier today don’t count, so nothing shows as missed.</p>
    </article>`;
  }
  if (ov.next) {
    const x = ov.next;
    const s = x.s;
    return html`<article class="hero hero--next" style="${toneStyle(s)}" data-key="hero-next-${s.id}">
      <div class="hero-top">
        <span class="hero-icon">${icon(s.icon)}</span>
        <div class="hero-head">
          <p class="hero-kicker">Next · in ${duration(-x.st.mins)}</p>
          <h2 class="hero-title">${s.name}</h2>
        </div>
        <span class="hero-time">${clock(s.time)}</span>
      </div>
      <div class="pillrow">${x.items.map(({ e, s: p }) => pillTile(p, e.qty, 'tile--sm'))}</div>
      <button type="button" class="btn btn--soft btn--lg" data-action="done" data-id="${s.id}">${icon('check')}<span>Took them early</span></button>
    </article>`;
  }
  return html`<article class="hero hero--empty" data-key="hero-empty">
    <span class="hero-icon hero-icon--brand">${icon('plan')}</span>
    <h2 class="hero-title">Add what you take</h2>
    <p class="hero-text">Put your supplements and medicines into your times of day. It takes a minute.</p>
    <button type="button" class="btn btn--primary btn--lg" data-action="tab" data-tab="plan">${icon('plus')}<span>Set up my plan</span></button>
  </article>`;
}

/** At most one setup banner at a time: reminders first, since the app relies on them. */
function banner(ctx) {
  const { st } = ctx;
  const cal = calendarState(st);
  if (cal === 'none' && st.sessions.some((s) => s.items.length)) {
    return html`<div class="banner banner--warm" data-key="b-cal">
      <span class="banner-icon">${icon('bellRing')}</span>
      <span class="banner-text"><b>Turn on reminders</b><span>So your phone rings even when Kept is closed.</span></span>
      <button type="button" class="btn btn--primary btn--sm" data-action="calendar">Set up</button>
    </div>`;
  }
  if (cal === 'stale') {
    return html`<div class="banner banner--warm" data-key="b-cal">
      <span class="banner-icon">${icon('refresh')}</span>
      <span class="banner-text"><b>Update your reminders</b><span>Your plan changed since they went into Calendar.</span></span>
      <button type="button" class="btn btn--primary btn--sm" data-action="calendar">Update</button>
    </div>`;
  }
  if (isIOS && !isStandalone() && !st.meta.tipsSeen.install) {
    return html`<div class="banner" data-key="b-install">
      <span class="banner-icon">${icon('addSquare')}</span>
      <span class="banner-text"><b>Put Kept on your Home Screen</b><span>One tap to open, full screen, like an app.</span></span>
      <button type="button" class="btn btn--soft btn--sm" data-action="install">How</button>
      <button type="button" class="banner-x" data-action="dismissTip" data-tip="install" aria-label="Hide this tip">${icon('close')}</button>
    </div>`;
  }
  return '';
}

function row(ctx, x) {
  const { st, ui, ov } = ctx;
  const s = x.s;
  const kind = x.st.kind;
  const handled = HANDLED.has(kind);
  const open = ui.open === s.id;
  const n = pillCount(st, s);
  return html`<li class="tl-row is-${kind} ${open ? 'is-open' : ''}" style="${toneStyle(s)}" data-key="tl-${s.id}" id="row-${s.id}">
    <button type="button" class="tl-main" data-action="row" data-id="${s.id}" aria-expanded="${open}">
      <span class="tl-dot">${handled && kind !== 'skipped' ? icon('check') : icon(s.icon)}</span>
      <span class="tl-text">
        <span class="tl-name">${s.name}</span>
        <span class="tl-meta">${clock(s.time)} · ${plural(n, 'pill')}${chip(x)}</span>
        <span class="tl-thumbs">${x.items.map(({ e, s: p }) => pillTile(p, e.qty, 'tile--xs'))}</span>
      </span>
      <span class="tl-chev">${icon('chevD')}</span>
    </button>
    ${handled
      ? html`<button type="button" class="tl-check is-on" data-action="undo" data-id="${s.id}" aria-label="${s.name}: undo">${icon(kind === 'skipped' ? 'skip' : 'check')}</button>`
      : html`<button type="button" class="tl-check" data-action="done" data-id="${s.id}" aria-label="Mark ${s.name} as taken">${icon('check')}</button>`}
    ${open ? html`<div class="tl-more">
      ${itemList(st, x, ov.key, true)}
      <div class="tl-actions">
        ${handled
          ? html`<button type="button" class="btn btn--plain btn--sm" data-action="undo" data-id="${s.id}">${icon('undo')}<span>Undo</span></button>`
          : html`<button type="button" class="btn btn--primary btn--sm" data-action="done" data-id="${s.id}">${icon('check')}<span>Took them all</span></button>
                 <button type="button" class="btn btn--plain btn--sm" data-action="skip" data-id="${s.id}">Skip</button>`}
      </div>
    </div>` : ''}
  </li>`;
}

export function renderToday(ctx) {
  const { st, now, ov } = ctx;
  const sky = skyAt(now);
  const name = st.profile.name;
  const parts = ov.list.map((x) => `${x.s.name} at ${clock(x.s.time)}: ${x.st.kind === 'done' ? 'taken' : x.st.kind}`);
  let sum;
  if (!ov.list.length) sum = 'Nothing planned yet';
  else if (ov.fresh) sum = `First reminder tomorrow at ${clock(ov.list[0].s.time)}`;
  else if (ov.allDone && !ov.allKept) sum = `Done for today · ${ov.kept} of ${ov.counted} kept`;
  else if (ov.allDone && ov.counted === 1) sum = `${ov.list.find((x) => x.st.kind === 'done').s.name} kept today`;
  else if (ov.allDone) sum = `All ${ov.counted} times kept today`;
  else if (ov.active.length) sum = `${ov.active[0].s.name} ${ov.active[0].st.kind === 'due' ? 'now' : 'waiting'} · ${ov.handled} of ${ov.counted} done`;
  else sum = `${ov.handled} of ${ov.counted} done${ov.next ? ` · ${ov.next.s.name} at ${clock(ov.next.s.time)}` : ''}`;
  return html`
    <header class="sky sky--today" style="--sky-top:${sky.top};--sky-bot:${sky.bot}" data-key="sky">
      ${starsSVG(sky.night)}
      <div class="sky-inner">
        <p class="sky-kicker">${longDate(now)}</p>
        <h1 class="sky-title" id="screen-title">${greeting(now)}${name ? `, ${name}` : ''}</h1>
        <div class="arc-wrap" role="img" aria-label="${parts.join('. ') || 'Your day'}">${arcSVG(ov, now, st)}</div>
        <p class="sky-sum">${sum}</p>
      </div>
    </header>
    <div class="page" data-key="page-today">
      ${banner(ctx)}
      ${hero(ctx)}
      ${ov.list.length ? html`<h2 class="section-title">Your day</h2><ol class="tl">${ov.list.map((x) => row(ctx, x))}</ol>` : ''}
    </div>`;
}
