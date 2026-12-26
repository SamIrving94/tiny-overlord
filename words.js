/* =====================================================================
   The Tiny Overlord — words, times and pictures
   How everything is said and drawn. No state in here.
   ===================================================================== */
(function (root) {
  'use strict';

  const O = root.Overlord || require('./derive.js');
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- Pictures (always next to words) ----------
  // Two tones: a soft fill (class "t") under a round line.

  const svg = body => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
  const ICONS = {
    now: svg('<path class="t" d="M4 18L3 7l5 4 4-6 4 6 5-4-1 11z"/><path d="M4 18h16"/>'),
    today: svg('<circle class="t" cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'),
    week: svg('<rect class="t" x="3" y="4.5" width="18" height="5.5" rx="2"/><rect class="t" x="3" y="14" width="18" height="5.5" rx="2"/><path d="M9 4.5V10M16 4.5V10M7 14v5.5M13 14v5.5"/>'),
    gear: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle class="t" cx="16" cy="7" r="2.6"/><circle class="t" cx="8" cy="17" r="2.6"/>'),
    feed: svg('<path class="t" d="M12 3c3 4 6 7.4 6 11a6 6 0 0 1-12 0c0-3.6 3-7 6-11z"/>'),
    bottle: svg('<path d="M10 2.5h4M9.5 6h5"/><path class="t" d="M9 6h6l.8 3.2c.1.5.2 1 .2 1.5V19a2.5 2.5 0 0 1-2.5 2.5h-3A2.5 2.5 0 0 1 8 19v-8.3c0-.5.1-1 .2-1.5z"/><path d="M8 13.5h3M8 17h3"/>'),
    nappy: svg('<path class="t" d="M3 6.5h18v2.2c0 1-.6 1.8-1.5 2.1-3 .9-4.7 3-5 6-.1.9-.7 1.7-1.7 1.7h-1.6c-1 0-1.6-.8-1.7-1.7-.3-3-2-5.1-5-6C3.6 10.5 3 9.7 3 8.7z"/><path d="M7 6.5v1.8M17 6.5v1.8"/>'),
    moon: svg('<path class="t" d="M20.5 13.6A8.7 8.7 0 1 1 10.4 3.5a7 7 0 0 0 10.1 10.1z"/>'),
    sun: svg('<circle class="t" cx="12" cy="12" r="4.2"/><path d="M12 2.5v1.8M12 19.7v1.8M5.3 5.3l1.2 1.2M17.5 17.5l1.2 1.2M2.5 12h1.8M19.7 12h1.8M5.3 18.7l1.2-1.2M17.5 6.5l1.2-1.2"/>'),
    meds: svg('<path class="t" d="M8 8h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z"/><path d="M8 3.5h8V8H8zM12 12v5M9.5 14.5h5"/>'),
    note: svg('<path class="t" d="M16.5 4.2a2.1 2.1 0 0 1 3 3L8.5 18.5l-4 1 1-4z"/><path d="M13 20h7"/>'),
    star: svg('<path class="t" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'),
    heart: svg('<path class="t" d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
    book: svg('<path class="t" d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11M9 8.5h5"/>'),
    print: svg('<path d="M7 8.5V3.5h10v5"/><path class="t" d="M5 8.5h14a2 2 0 0 1 2 2v5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-5a2 2 0 0 1 2-2z"/><path d="M7 14h10v6.5H7z"/>'),
    download: svg('<path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5"/><path d="M4.5 19.5h15"/>'),
    phone: svg('<rect class="t" x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
    share: svg('<rect class="t" x="2.5" y="5" width="8" height="14" rx="2"/><rect class="t" x="13.5" y="5" width="8" height="14" rx="2"/><path d="M6 15.5h1M17 15.5h1"/>'),
    device: svg('<rect class="t" x="2.5" y="5" width="19" height="14" rx="4"/><path d="M6 9h12v4H6zM7 16h.01M10.5 16h.01M14 16h.01M17.5 16h.01"/>'),
    widget: svg('<rect class="t" x="3.5" y="3.5" width="17" height="9" rx="2.5"/><path d="M4.5 17h3v3h-3zM10.5 17h3v3h-3zM16.5 17h3v3h-3z"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    warn: svg('<path class="t" d="M12 4l9 15.5H3z"/><path d="M12 10v4M12 16.8h.01"/>'),
    tick: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    left: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    right: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
    down: svg('<path d="M5.5 9.5L12 16l6.5-6.5"/>'),
  };
  const icon = name => '<span class="ico" aria-hidden="true">' + (ICONS[name] || '') + '</span>';

  // One small crowned face whose look matches what is happening. Colours come from styles.css.
  const FACE_LOOKS = {
    awake: '<g class="f-eyes"><circle class="f-dot" cx="38" cy="58" r="3.6"/><circle class="f-dot" cx="62" cy="58" r="3.6"/></g><path class="f-line" d="M43 71q7 6 14 0"/>',
    happy: '<path class="f-line" d="M33 60q5-6 10 0M57 60q5-6 10 0"/><path class="f-line" d="M41 69q9 9 18 0"/>',
    feeding: '<path class="f-line" d="M33 60q5-6 10 0M57 60q5-6 10 0"/><ellipse class="f-dot f-suck" cx="50" cy="73" rx="3.4" ry="2.8"/>',
    asleep: '<path class="f-line" d="M33 58q5 5 10 0M57 58q5 5 10 0"/><ellipse class="f-dot" cx="50" cy="73" rx="3" ry="2.4"/>' +
      '<path class="f-z" d="M82 20h9l-9 10h9"/><path class="f-z f-z2" d="M93 40h6l-6 7h6"/>',
  };
  const face = look => '<svg class="face look-' + (FACE_LOOKS[look] ? look : 'awake') + '" viewBox="0 0 100 100" aria-hidden="true">' +
    '<circle class="f-skin" cx="50" cy="60" r="33"/>' +
    '<circle class="f-cheek" cx="31" cy="68" r="6"/><circle class="f-cheek" cx="69" cy="68" r="6"/>' +
    (FACE_LOOKS[look] || FACE_LOOKS.awake) +
    '<path class="f-crown" transform="rotate(-10 50 28)" d="M29 36L26 13l14 10L50 8l10 15 14-10-3 23z"/></svg>';

  // ---------- Times ----------

  const fmt = o => { const f = new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: O.TZ }, o)); return ms => f.format(new Date(ms)); };
  const clock = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const weekday = fmt({ weekday: 'long' });
  const month = fmt({ month: 'long' });
  const dayNum = fmt({ weekday: 'long', day: 'numeric' });
  const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
  const fullDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDate = fmt({ day: 'numeric', month: 'short' });
  const ymd = ms => O.londonDayKey(ms);
  const dayOf = key => O.londonDayStart(Date.parse(key + 'T12:00:00Z'));
  const addDays = (dayStart, n) => O.londonDayStart(dayStart + n * DAY + 12 * HOUR);

  function dayWord(ms, now) {
    const k = ymd(ms);
    if (k === ymd(now)) return 'Today';
    if (k === ymd(O.londonDayStart(now) - 1)) return 'Yesterday';
    return Math.abs(now - ms) < 6 * DAY ? weekday(ms) : longDate(ms);
  }
  // "Today", "Yesterday", "Wednesday 14"
  function dayLabel(dayStart, now) {
    const w = dayWord(dayStart + HOUR, now);
    return w === 'Today' || w === 'Yesterday' ? w : dayNum(dayStart + HOUR);
  }
  // "14:05", "yesterday at 23:10", "Saturday at 14:05"
  function when(ms, now) {
    const d = dayWord(ms, now);
    return d === 'Today' ? clock(ms) : (d === 'Yesterday' ? 'yesterday' : d) + ' at ' + clock(ms);
  }
  // "Monday 12 to Sunday 18 October", "Monday 28 September to Sunday 4 October"
  function rangeText(fromDay, toDay) {
    const a = fromDay + HOUR, b = toDay + HOUR;
    return dayNum(a) + (month(a) === month(b) ? '' : ' ' + month(a)) + ' to ' + dayNum(b) + ' ' + month(b);
  }

  // "35 min", "2 hr 10 min", "3 days": the same words the Overlord's own screen uses
  function duration(mins) {
    mins = Math.max(0, Math.floor(mins));
    if (mins < 60) return mins + ' min';
    const h = Math.floor(mins / 60), m = mins % 60;
    if (h >= 48) return Math.floor(h / 24) + ' days';
    return h + ' hr' + (m ? ' ' + m + ' min' : '');
  }
  function ago(ms, now) {
    const m = (now - ms) / MIN;
    return m < 1 ? 'just now' : duration(m) + ' ago';
  }
  // A running clock: "4:09", "1:02:33"
  function ticking(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0');
    return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60);
  }

  // London clock time "HH:MM" on the same London day as refMs
  function londonTimeOn(refMs, hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const p = O.londonParts(refMs);
    const naive = Date.UTC(p.year, p.month - 1, p.day, h, m);
    return naive - O.londonOffset(naive - O.londonOffset(naive) * MIN) * MIN;
  }
  // The moment that clock time means when someone corrects refMs: the nearest one that isn't in
  // the future. So 23:55 changed to 00:10 moves 15 minutes on, not a day back.
  function nearestTime(refMs, hhmm, now) {
    const at = [-1, 0, 1].map(d => londonTimeOn(addDays(O.londonDayStart(refMs), d) + 12 * HOUR, hhmm)).filter(t => t <= now + MIN);
    return at.sort((a, b) => Math.abs(a - refMs) - Math.abs(b - refMs))[0];
  }

  // Days since birth (0 on the day itself), or -1 if not known or not born yet
  function ageDays(born, now) {
    const b = born ? Date.parse(born + 'T12:00:00Z') : NaN;
    if (!isFinite(b)) return -1;
    return Math.max(-1, Math.floor((O.londonDayStart(now) - O.londonDayStart(b)) / DAY + 0.5));
  }
  function ageText(born, now) {
    const d = ageDays(born, now);
    if (d < 0) return '';
    if (d < 60) return 'Day ' + (d + 1);
    if (d < 182) return Math.floor(d / 7) + ' weeks';
    const m = Math.floor(d / 30.44);
    return m < 24 ? m + ' months' : Math.floor(d / 365.25) + ' years';
  }

  // ---------- Entries in words ----------

  const sideName = s => (s === 'left' ? 'Left' : 'Right');
  const nappyWord = d => ({ wet: 'Wet', dirty: 'Dirty', both: 'Wet and dirty' }[d] || 'Nappy');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  function feedText(f) {
    if ((f.kind || 'breast') === 'bottle') return 'Bottle' + (f.ml ? ', ' + f.ml + ' ml' : '') + (f.minutes ? ', ' + duration(f.minutes) : '');
    const sides = (f.sides || []).map(x => sideName(x.side) + ' ' + duration(x.minutes));
    return sides.join(', then ') || (f.minutes ? duration(f.minutes) : 'Breastfeed');
  }

  // How each entry reads in a list, or null if it isn't for showing
  function eventLine(e) {
    switch (e.type) {
      case 'feed': return { kind: 'feed', icon: e.kind === 'bottle' ? 'bottle' : 'feed', text: feedText(e), flag: e.check ? 'Please check how long' : '' };
      case 'feed_start': return { kind: 'feed', icon: 'feed', text: 'Feeding now', label: 'started on ' + sideName(e.side) };
      case 'side_set': return { kind: 'feed', icon: 'feed', text: 'Next side set to ' + sideName(e.side) };
      case 'nappy': return { kind: 'nappy', icon: 'nappy', text: nappyWord(e.detail) + ' nappy' };
      case 'asleep': return { kind: 'sleep', icon: 'moon', text: 'Fell asleep' };
      case 'awake': return { kind: 'sleep', icon: 'sun', text: 'Woke up' };
      case 'meds': return { kind: 'meds', icon: 'meds', text: (e.name || 'Medicine') + ' given' };
      case 'note':
        if (e.kind === 'first') return { kind: 'note', icon: 'star', text: e.note || '', label: 'First time' };
        if (e.kind === 'day') return { kind: 'note', icon: 'book', text: e.note || '', label: 'Line of the day' };
        if (e.kind === 'for') return { kind: 'note', icon: 'heart', text: e.note || '', label: 'For ' + (e.name || 'you') };
        if (e.kind) return null;   // thanks and settings are shown elsewhere
        return { kind: 'note', icon: 'note', text: e.note || 'Note', label: 'Note' };
      default: return null;
    }
  }

  // A few warm words after each log. Short and plain; the facts always sit underneath.
  const KIND_WORDS = {
    feed_start: ['Get comfy.', 'Settle in.', 'Here we go.'],
    feed: ['Full tummy.', 'Lovely feed.', 'Nicely done.'],
    nappy: ['Clean and comfy.', 'All fresh.', 'Fresh and dry.'],
    asleep: ['Sweet dreams.', 'Sleep tight.', 'Shh. Sleeping.'],
    awake: ['Hello again!', 'Wide awake.', 'Up we get.'],
    meds: ['All done.'],
  };
  const lastWords = {};
  function kindWords(kind) {
    const list = KIND_WORDS[kind];
    if (!list) return '';
    const choices = list.length > 1 ? list.filter(x => x !== lastWords[kind]) : list;
    return (lastWords[kind] = choices[Math.floor(Math.random() * choices.length)]);
  }

  // Warm lines that can't be failed: tied to the baby's age, never to using the app.
  // (The widget has its own copy in widget/words.json.)
  const AGE_LINES = {
    1: 'Day one. Welcome to the world, {baby}.',
    7: 'One week of looking after a whole new person.',
    14: 'Two weeks. You are learning a whole new person.',
    21: 'Three weeks of days and nights together.',
    28: 'Four weeks. Look how far you have come.',
    42: 'Six weeks together.',
    56: 'Eight weeks of {baby}.',
    84: 'Twelve weeks. A whole season of {baby}.',
    100: 'One hundred days of {baby}.',
    183: 'Half a year of {baby}.',
    365: 'One whole year of {baby}.',
  };
  function ageLine(born, baby, now) {
    const line = AGE_LINES[ageDays(born, now) + 1];
    return line ? line.replace(/\{baby\}/g, baby || 'your baby') : '';
  }

  // Sleeps with the entries that make them, oldest first: { asleep, awake, from, to, open }
  function sleeps(evs, now) {
    const out = [];
    let cur = null;
    evs.forEach(e => {
      if (e.t > now) return;
      if (e.type === 'asleep' && !cur) cur = e;
      else if (e.type === 'awake' && cur) { out.push({ asleep: cur, awake: e, from: cur.t, to: e.t, open: false }); cur = null; }
    });
    if (cur) out.push({ asleep: cur, awake: null, from: cur.t, to: now, open: true });
    return out;
  }

  const api = { MIN, HOUR, DAY, esc, cap, icon, face, clock, weekday, dayNum, longDate, fullDate, shortDate, ymd, dayOf, addDays, dayWord, dayLabel, when, rangeText,
    duration, ago, ticking, londonTimeOn, nearestTime, ageDays, ageText, sideName, nappyWord, plural, feedText, eventLine, kindWords, ageLine, sleeps };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Words = api;
})(typeof window !== 'undefined' ? window : globalThis);
