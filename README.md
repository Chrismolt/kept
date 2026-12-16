# Kept

Daily supplement and medicine reminders that are hard to ignore and take one tap to clear.

Kept is an installable web app (PWA). It has no build step, no dependencies, no account and no server.
Everything stays on the phone (localStorage). Reminders ring through the iPhone's own Calendar, so they
also work when Kept is closed.

## How it works

- **Times of day** (Breakfast, Lunch, Dinner…) each hold supplements with a dose. One "Took them all"
  marks the whole time as taken; single pills can be ticked on their own.
- **Reminders**: Kept writes an `.ics` file with one daily event per time and three alarms
  (on time, then two follow-ups, set in Settings). The service worker serves it as `text/calendar`,
  so iOS opens its own "Add to Calendar" sheet. Each event uses a stable UID and a fresh DTSTAMP,
  so sending the file again updates the events instead of adding copies.
  For alerts that stay on screen: Settings → Notifications → Calendar → Banner Style → Persistent.
- **Setup links**: `#setup=<code>` holds a whole plan (no history), deflate-compressed and
  base64url-encoded. Opening one sets up a new phone in one step. On iPhone the current plan is also
  kept in the address, so "Add to Home Screen" carries it into the installed app. Once set up, Safari
  also keeps a move-over part there (`h`: setup done, reminders' state, settings, recent ticks), and
  the installed app takes it over when it first opens, so nothing is asked twice. Plan links from
  "Share your plan" never carry it; a Safari page opened from someone else's address drops it.
  iPhone and iPad get no web app manifest (it is linked from `main.js` elsewhere): with one, Safari
  put an earlier address of the page on the Home Screen icon instead of the current one.
- **History**: a month of rings (one segment per time of day), runs of complete days, and
  per-time rates. Any day can be corrected afterwards.

## Run it locally

Serve the folder with any static server and open it, for example `python3 -m http.server 8000`.
Useful URL switches: `?demo` (separate sample data), `?at=HH:MM` (pretend it is that time).

## Code map

| Folder | What lives there |
|---|---|
| `js/core` | DOM tag and morph, store (the only place that touches storage), time, platform checks |
| `js/domain` | Data model and migration, day statuses, calendar file, setup links, demo data |
| `js/ui` | Screens (today, plan, history, settings, onboarding), sheets, shared pieces, artwork |
| `css` | Design tokens (light and dark) and the components |
| `sw.js` | Offline shell, and the calendar file hand-off |

## Roadmap

1. **Alerts that stop when taken.** Calendar alarms ring on schedule whether or not the time was
   marked as taken. Web Push (iPhone, iOS 16.4+, Home Screen apps) from a small server would let
   reminders repeat until "Took them all" and then stop. Check first whether iPhone needs the web app
   manifest for it: Kept leaves it out there (see Setup links).
2. **Native wrapper** (Capacitor) for local notifications with actions ("Taken" on the lock screen),
   widgets and App Store distribution. The `js/domain` layer carries over unchanged.
3. **Sync and a helper's view**: replace `store.js` with a synced backend so a partner or carer
   can see that today's pills were taken.
4. **Refills**: pill counts per bottle and a reminder before one runs out.
