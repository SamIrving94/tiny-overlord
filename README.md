# The Tiny Overlord — web app

An installable phone app for feeds, nappies, sleep and medicine. Plain HTML, CSS and JavaScript, no build step.

## Try it

```bash
npm start
```

Then open http://localhost:8765. On the first screen, pick who uses the phone. Go to **Settings → Add an example week** to see it with data.

Run the tests (state logic only):

```bash
npm test
```

## Where it lives

Published at **https://samirving94.github.io/tiny-overlord/** from the public repo [SamIrving94/tiny-overlord](https://github.com/SamIrving94/tiny-overlord), which holds only this folder. After committing changes in the main project, publish them with:

```bash
npm run publish-app
```

Or let GitHub do it: once [automatic updates](../AUTO_UPDATES.md) are set up, merging a change to `webapp/` into `main` publishes it.

The app checks for new files each time it opens, so phones pick up changes within a minute or two.

## What it does

- **A friendly face**: the Overlord (a small crowned baby) says hello by name at the top of Now, and shows what the baby is doing: awake, asleep or feeding.
- **One colour per thing**: feed is coral, nappy is mint, sleep is violet, medicine is sky blue, and sunshine yellow is the Overlord's own colour. Each card, its button and its pop-up use that colour, on Now, Today and Week. Button words are always dark, so they stay easy to read. At night the colours turn into quiet warm tones.
- **Two fonts**: Fredoka (round and friendly) for the big words and buttons, Atkinson Hyperlegible (made to be easy to read) for everything small.
- **Sharing between phones**: see **Sharing** below.
- **Now**: one main card answers "which side, and when was the last feed?". Buttons: **Start Left** and **Start Right** (the next side stands out), **Bottle**, and **Log a finished feed** (type any number of minutes, and an exact start time if you like). Below it are three rows: Nappy, Sleep and Medicine, each with a status line and a clearly worded button.
- **While you were away**: if you haven't opened the app for 45 minutes or more and someone else has logged something, a card at the top sums up what happened.
- **Medicine**: each medicine has a minimum gap and a maximum per 24 hours, or is once a day. The app says "OK to give" or "Not before 14:20". Logging too soon needs a second, deliberate tap.
- **Every log** shows a receipt with **Undo** and **Change time** for 8 seconds. The receipt starts with a few warm words ("Clean and comfy.", "Sweet dreams.") that change from time to time, with the plain facts underneath. The words live in `KIND_WORDS` in `app.js`. No scores, streaks or targets.
- **Today**: totals, plus a timeline. Tap any entry to move its time, change its details or remove it.
- **Week**: the last 7 days (and earlier weeks), compared only with the baby's own days. No norms, scores or streaks, and a day with nothing logged says so instead of showing zero.
  - Longest sleep, as a sentence
  - Nappies each day (wet and dirty)
  - Sleep each day: one bar per day, midnight to midnight
  - Feeds each day: when each feed was, on the same kind of bar, with the count (breast and bottle, with ml)
  - **For the health visitor**: a printable summary of the last 7 or 14 days (table, day bars, medicine given, notes). Print it, or save it as a PDF from the print screen.
- **Night look** from 19:00 to 07:00 London time (or always day / always night). The look is set before the page draws, so there's no white flash.
- **Thanks and lines for each other**: tap the other parent's entry and **Say thanks**. Or leave **A line for Sam** (or Beth); it sits at the top of their Now screen for a day.
- **First times and line of the day**: **Add a note or a memory** offers a note, a first time, a line of the day, or a line for the other parent.
- **Gentle age lines**: on a few days (1 week, 1 month, 100 days and so on) the hello card says something kind. Never a target.
- **Our story**: Settings → What to track → **Print our story**. Your first times and lines of the day, printed or saved as a PDF.
- **What to track**: turn off Sleep, Nappy or Medicine when you no longer need them. Both phones follow. Nothing logged is lost.
- **Logged twice?** If both of you log the same nappy or feed within 10 minutes, the receipt says so, so one can be undone.
- **Keep a copy**: Settings → **Download everything** saves every entry as a spreadsheet file.
- **Print any dates**: Week → For the health visitor: the last 7 or 14 days, since you last printed, or dates you pick.
- **Forgotten timers**: a feed left running for 90 minutes is closed automatically and flagged "How long was it really?"

## Files

| File | What it is |
|---|---|
| `derive.js` | Pure state logic: event log → "what's true now". Shared with the backend (copy it into Apps Script). |
| `store.js` | Saves events on the phone, queues them, syncs with the backend. |
| `app.js` | The screens. |
| `styles.css` | Bright day colours and dim warm night colours, one colour per thing, the two fonts, and the Overlord's face. No red. Nothing moves at night. |
| `sw.js`, `manifest.webmanifest`, `icons/` | Install to home screen and work offline. |
| `test/derive.test.js` | Tests for `derive.js`. |

## Sharing

- While the app is open it checks every 5 seconds (20 seconds once it has sat untouched for 2 minutes), and straight after you log something.
- With backend version 2, the backend also **pokes** the phones through ntfy (just the number 1, no baby data). Then the app checks only every 30 seconds.
- Every 10 minutes it fetches everything, in case something was missed.
- **The pill** in the top corner says when this phone last checked. It turns amber after 2 minutes. Tap it to check now.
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
| `note` with `kind` | `kind`: `thanks` (+ `ref`), `first`, `day`, `for` (+ `name`), `setting` (+ `name`, `detail`) | New features travel as labelled notes, so an older backend still accepts them. `setting` is shared: `track` (what to track), `medping` (`on`/`off`). |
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

**Setup link** for the second phone: `<app url>#setup=<base64 of {"url": "…", "token": "…"}>`. Settings → "Copy setup link" makes one. Opening it connects that phone.

## Not done yet

- The ntfy poke on real phones (the test machine can't reach ntfy.sh)
- Testing on a real Android phone at minimum brightness
