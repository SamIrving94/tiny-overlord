# The Tiny Overlord — web app

An installable phone app for feeds, nappies, sleep and medicine. Plain HTML, CSS and JavaScript, no build step.

## Try it

```bash
npm start
```

Then open http://localhost:8765. On the first screen, pick who uses the phone. Go to **Settings → Keep a copy → Add an example week** to see it with data.

Run the tests:

```bash
npm test
```

## Where it lives

Published at **https://samirving94.github.io/tiny-overlord/** from the public repo [SamIrving94/tiny-overlord](https://github.com/SamIrving94/tiny-overlord), which holds only this folder. After committing changes in the main project, publish them with:

```bash
npm run publish-app
```

Or let GitHub do it: once [automatic updates](../AUTO_UPDATES.md) are set up, merging a change to `webapp/` into `main` publishes it.

Phones check for a new version each time the app is opened, and switch to it once the app is in the background.

## What it does

- **Now** fits on one phone screen, with no scrolling, and answers "what's happening, and what do I press?"
  - **The top of the screen takes the colour of what's happening**: sunshine when awake, violet when asleep, coral when feeding. The Overlord (a small crowned baby) looks over the side and shows it too.
  - **The day ribbon** under the face is the last 24 hours: sleep as bars, feeds as ticks, nappies as dots. Tap it for Today.
  - **Feed**: which side is next, and **Start Left** / **Start Right**. While feeding: a running clock, tap the other side to switch, **Finish feed**. Also **Bottle** and **Past feed**.
  - **Nappy, Sleep, Medicine**: one row each, with one button. Tap the row itself to say it happened earlier.
  - **While you were away**: if you haven't looked for 45 minutes and someone else has logged something, one line says what. Tap it for more.
- **One rule for buttons**: raised ones (like the keys on the Overlord) log something. Flat ones don't.
- **One colour per thing**: feed coral, nappy mint, sleep violet, medicine sky blue.
- **Two fonts**, both kept inside the app: Fredoka for big words and buttons, Atkinson Hyperlegible (made to be easy to read) for the rest. Sizes follow the phone's own text size.
- **A running feed stays in reach** on the other screens, in a bar above the tabs.
- **Every log** shows a receipt with **Undo** and **Change**. The warm words live in `KIND_WORDS` in `words.js`. No scores, streaks or targets.
- **Double taps are ignored** for half a second after logging, so "Fell asleep" can't also log "Woke up".
- **Today**: the ribbon, totals and a list. The two ends of a sleep are one line. Tap any entry to change or remove it. **Add something** adds a forgotten feed, nappy, sleep, medicine or note, on any day.
- **Week**: the baby's usual day (whole days only), longest sleep, and one ribbon per day. Compared only with the baby's own days. Tap a day to open it.
- **For the health visitor**: a printable summary of the last 7 or 14 days, since you last printed, or dates you pick.
- **Memories**: first times and lines of the day, and **Print our story**.
- **Medicine**: each one has a gap and a most-in-24-hours, or is once a day. Too soon says "Not before 14:20" and needs a second, deliberate tap. **The list can be shared**, so both phones give the same answer. For paracetamol under 3 months it adds what the NHS says about age.
- **Night look** from 19:00 to 07:00 London time (or same as the phone, always day, always night). Nothing moves at night.
- **Back** closes a pop-up, then goes back a screen.
- **Thanks and lines for each other**, **what to track**, **logged twice?**, **forgotten timers** (closed at 90 minutes and flagged) and **keep a copy** all work as before.

## Nothing gets lost

- Every entry is saved on the phone before anything else happens.
- If the phone can't save (storage full), the main screen says so.
- Stopping sharing keeps everything on the phone, including entries not sent yet.
- An entry the backend refuses is kept, shown, and can be sent again.
- Two open copies of the app on one phone don't overwrite each other.
- Removing a finished, timed feed also removes its start. (Before, the timer came back and saved itself as a 90-minute feed.)
- Shared settings are logged again once they are 30 days old, because phones and the backend only look back 45 days.

## Files

| File | What it is |
|---|---|
| `derive.js` | Pure state logic: event log → "what's true now". Shared with the backend (copy it into Apps Script). |
| `store.js` | Saves events on the phone, queues them, syncs with the backend. |
| `words.js` | How everything is said: times, entries, warm words, icons, the face. |
| `ui.js` | Drawing without flicker, pop-ups, receipts, the Back button. |
| `screens.js` | What each screen looks like. Changes nothing. |
| `sheets.js` | The pop-ups for adding and changing entries. |
| `print.js` | The health visitor summary, the story, the spreadsheet copy. |
| `example.js` | The example week. |
| `app.js` | What each tap does. |
| `styles.css` | All the colours, sizes and movement. No red. |
| `sw.js`, `manifest.webmanifest`, `icons/`, `fonts/` | Install to home screen and work offline. |
| `test/` | Tests for all of this. |

**After changing anything in `webapp/`, run `npm run stamp`.** It gives the app a new version, so phones know to fetch it. The tests fail if you forget. The new version arrives quietly and takes over when the app is next in the background.

## Sharing

- While the app is open it checks every 5 seconds (20 seconds once it has sat untouched for 2 minutes), and straight after you log something.
- With backend version 2, the backend also **pokes** the phones through ntfy (just the number 1, no baby data). Then the app checks only every 30 seconds.
- Every 10 minutes it fetches everything, in case something was missed.
- **The pill** in the top corner says "Up to date", or how long since this phone last checked once that's over 2 minutes. Tap it to check now.
- **Not sharing**: if something this phone sent hasn't come back from the backend within 30 seconds, even after a full fetch, the pill says "Not sharing" and Settings gets a dot. Entries stay safe on the phone. Tap **Check now** in Settings. If it stays, check the backend address and key, then that the backend has been updated.
- **Settings → Sharing between phones** shows when the other phone and the Overlord last checked, and warns about rows in the sheet that aren't entries.

## Events

Everything is an event in one log. Nothing is ever deleted: `undo` cancels an event, `edit` corrects one.

| type | fields | notes |
|---|---|---|
| `feed_start` | `side` | Starts the timer. A second start while one is running is ignored. |
| `feed_switch` | `side` | Switched side during a running feed |
| `feed` | `ref` (the `feed_start` id, if timed), `kind` (`breast`/`bottle`), `sides` `[{side, minutes}]`, `minutes`, `ml`, `check` | `time` is the **start** of the feed. Only the first `feed` per `ref` counts. |
| `side_set` | `side` | Change the next side by hand (used by the device) |
| `nappy` | `detail`: `wet` / `dirty` / `both` | |
| `asleep`, `awake` | | |
| `meds` | `name` | |
| `note` | `note` | |
| `undo` | `ref` | Undoing an `undo` brings the event back |
| `edit` | `ref`, `patch` (e.g. `{time, detail, sides, minutes, check}`) | Applied oldest first |
| `note` with `kind` | `kind`: `thanks` (+ `ref`), `first`, `day`, `for` (+ `name`), `setting` (+ `name`, `detail`) | New features travel as labelled notes, so an older backend still accepts them. `setting` is shared: `hidden` (what not to track), `medPing` (`on`/`off`), `meds` (the medicine list, as JSON in `note`). |
| `device_pages` | `pages`, e.g. `["feed", "sleep", "nappy"]` | Which screens the Overlord device cycles through, in order. Any of `feed`, `sleep`, `nappy`, `meds`, `today`. The latest one counts. Set in **Settings → The Overlord's screens**. |

Every event also has `id`, `time` (ISO 8601 UTC) and `source` (`app-sam`, `app-beth`, `device`).

**Next side** is the opposite of the side the last breastfeed **started** on. For a one-side feed, that's the other side. For a two-side feed, it's the side you finished on. A later `side_set` overrides it.

## Backend contract (to build in the backend milestone)

The app works without a backend; until one is connected, everything stays on the phone. To share, the Apps Script web app must provide:

**`GET ?a=events&token=…&since=<cursor>[&from=<ISO>]`**
→ `{ ok: true, events: [ … ], cursor: <number> }`
Events added after `cursor`, in any order. With `since=0`, `from` limits how far back to go (the app asks for 45 days). `cursor` must only go up. Use a counter in Script Properties, not the row count.

**`POST ?a=log&token=…`** with body (sent as `text/plain`) `{ token, events: [ … ] }`
→ `{ ok: true, accepted: [ids], duplicate: [ids], rejected: [{ id, error }] }`
An id it has already seen goes in `duplicate`, not written again. Check each event with `validateEvent()` from `derive.js`.

**Errors**: `{ ok: false, error: "…" }`, for example a wrong token.

`sides` and `patch` are objects, so store them as JSON text in the sheet.

**Setup link** for the second phone: `<app url>#setup=<base64 of {"url": "…", "token": "…"}>`. Settings → Sharing → "Copy setup link" makes one. Opening it connects that phone; a phone that already has entries, or shares another log, asks first.

## Not done yet

- The ntfy poke on real phones (the test machine can't reach ntfy.sh)
- Testing on a real Android phone at minimum brightness
