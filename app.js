/* =====================================================================
   The Tiny Overlord — screens
   One question per screen: "what do I do now?" Everything else is a tap away.
   ===================================================================== */
(function () {
  'use strict';

  const O = window.Overlord;
  const S = window.Store;
  const MIN = 60000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const UNDO_MS = 8000;
  const HANDOVER_AFTER = 45 * MIN;

  const $ = sel => document.querySelector(sel);

  // ---------- Icons (always shown next to words) ----------

  const svg = body => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
  const ICONS = {
    home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
    list: svg('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    feed: svg('<path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/>'),
    bottle: svg('<path d="M10 2h4M9 5h6l-1-3h-4zM8 9a3 3 0 0 1 3-4h2a3 3 0 0 1 3 4v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"/><path d="M8 13h8"/>'),
    nappy: svg('<path d="M3 7h18v3a9 9 0 0 1-18 0z"/><path d="M8 7v3M16 7v3"/>'),
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    meds: svg('<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="M9.5 8.5l5 7"/>'),
    note: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    week: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h8"/>'),
    print: svg('<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'),
    swap: svg('<path d="M7 7h13l-4-4M17 17H4l4 4"/>'),
    star: svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    smile: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>'),
    download: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>'),
    book: svg('<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>'),
  };
  const icon = name => '<span class="ico" aria-hidden="true">' + (ICONS[name] || '') + '</span>';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- Words for times ----------

  const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const weekdayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, weekday: 'long' });
  const longDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, weekday: 'long', day: 'numeric', month: 'long' });

  const dayNumFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, weekday: 'long', day: 'numeric' });
  const monthFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, month: 'long' });
  const fullDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const clock = ms => clockFmt.format(new Date(ms));
  const shortDateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: O.TZ, day: 'numeric', month: 'short' });
  const shortDate = ms => shortDateFmt.format(new Date(ms));

  // "Today", "Yesterday", "Wednesday 14"
  function dayLabel(dayStart, now) {
    const w = dayWord(dayStart + HOUR, now);
    return w === 'Today' || w === 'Yesterday' ? w : dayNumFmt.format(new Date(dayStart + HOUR));
  }

  // "Monday 12 to Sunday 18 October", "Monday 28 September to Sunday 4 October"
  function rangeText(fromDay, toDay) {
    const a = new Date(fromDay + HOUR), b = new Date(toDay + HOUR);
    const sameMonth = monthFmt.format(a) === monthFmt.format(b);
    return dayNumFmt.format(a) + (sameMonth ? '' : ' ' + monthFmt.format(a)) + ' to ' + dayNumFmt.format(b) + ' ' + monthFmt.format(b);
  }

  function dayWord(ms, now) {
    const k = O.londonDayKey(ms);
    if (k === O.londonDayKey(now)) return 'Today';
    if (k === O.londonDayKey(O.londonDayStart(now) - 1)) return 'Yesterday';
    return now - ms < 6 * DAY ? weekdayFmt.format(new Date(ms)) : longDateFmt.format(new Date(ms));
  }

  // "14:05", "yesterday at 23:10", "Saturday at 14:05"
  function when(ms, now) {
    const d = dayWord(ms, now);
    if (d === 'Today') return clock(ms);
    return (d === 'Yesterday' ? 'yesterday' : d) + ' at ' + clock(ms);
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function duration(mins) {
    mins = Math.max(0, Math.floor(mins));
    if (mins < 60) return mins + ' min';
    const h = Math.floor(mins / 60), m = mins % 60;
    if (h >= 48) return Math.floor(h / 24) + ' days';
    const hs = h + (h === 1 ? ' hour' : ' hours');
    return m ? hs + ' ' + m + ' min' : hs;
  }

  function ago(ms, now) {
    const m = (now - ms) / MIN;
    return m < 1 ? 'just now' : duration(m) + ' ago';
  }

  const sideName = s => (s === 'left' ? 'Left' : 'Right');
  const nappyWord = d => ({ wet: 'Wet', dirty: 'Dirty', both: 'Wet and dirty' }[d] || 'Nappy');

  function feedText(f) {
    if ((f.kind || 'breast') === 'bottle') return 'Bottle' + (f.ml ? ', ' + f.ml + ' ml' : '') + (f.minutes ? ', ' + f.minutes + ' min' : '');
    return (f.sides || []).map(x => sideName(x.side) + ' ' + x.minutes + ' min').join(', then ');
  }

  function whoName(source) {
    if (!source) return '';
    if (source === S.mySource()) return 'you';
    if (source === 'device') return 'the Overlord';
    const s = source.replace(/^app-/, '');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // London clock time "HH:MM" on the same London day as refMs → ms
  function londonTimeOn(refMs, hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const p = O.londonParts(refMs);
    const naive = Date.UTC(p.year, p.month - 1, p.day, h, m);
    return naive - O.londonOffset(naive - O.londonOffset(naive) * MIN) * MIN;
  }

  function buzz() { try { navigator.vibrate && navigator.vibrate(12); } catch (e) {} }

  // ---------- Labelled notes: settings, thanks, memories, lines for each other ----------
  // They travel as notes with a label (kind), so any backend, even an older one, keeps
  // and shares them like every other entry.
  function labelled(kind) {
    return O.effectiveEvents(S.allEvents()).filter(e => e.type === 'note' && e.kind === kind);
  }
  // A setting shared by both phones (the newest one wins)
  function shared(name, fallback) {
    const last = labelled('setting').filter(e => e.name === name).pop();
    return last ? last.detail : fallback;
  }
  function setShared(name, value, message) {
    buzz();
    S.log({ type: 'note', kind: 'setting', name: name, detail: value });
    if (message) toast(message);
  }
  // Things turned off in "What to track" (feed, nappy, sleep, meds). What's logged stays.
  const hiddenKinds = () => String(shared('hidden', '') || '').split(',').filter(Boolean);
  const tracking = kind => hiddenKinds().indexOf(kind) < 0;

  // The other parent's name: from their entries, else the other of Sam and Beth
  function otherName() {
    const me = S.mySource();
    const theirs = S.allEvents().filter(e => /^app-/.test(e.source || '') && e.source !== me).pop();
    if (theirs) return whoName(theirs.source);
    return S.settings.who === 'Sam' ? 'Beth' : S.settings.who === 'Beth' ? 'Sam' : 'them';
  }
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  // Short words for an entry, for "said thanks for the 02:49 feed"
  function shortWhat(e) {
    return { feed: 'feed', nappy: 'nappy', asleep: 'settle to sleep', awake: 'wake-up', meds: 'medicine' }[e.type] || 'entry';
  }

  // ---------- The Overlord's face ----------
  // One small crowned face whose look matches what is happening. Colours come from styles.css.

  const FACE_LOOKS = {
    awake: '<circle class="f-dot" cx="38" cy="58" r="3.6"/><circle class="f-dot" cx="62" cy="58" r="3.6"/><path class="f-line" d="M43 71q7 6 14 0"/>',
    happy: '<path class="f-line" d="M33 60q5-6 10 0M57 60q5-6 10 0"/><path class="f-line" d="M41 69q9 9 18 0"/>',
    feeding: '<path class="f-line" d="M33 60q5-6 10 0M57 60q5-6 10 0"/><ellipse class="f-dot" cx="50" cy="73" rx="3.4" ry="2.8"/>',
    asleep: '<path class="f-line" d="M33 58q5 5 10 0M57 58q5 5 10 0"/><ellipse class="f-dot" cx="50" cy="73" rx="3" ry="2.4"/>' +
      '<path class="f-z" d="M82 20h9l-9 10h9"/><path class="f-z" d="M90 40h6l-6 7h6"/>',
  };
  const face = look => '<svg class="face" viewBox="0 0 100 100" aria-hidden="true">' +
    '<circle class="f-skin" cx="50" cy="60" r="33"/>' +
    '<circle class="f-cheek" cx="31" cy="68" r="6"/><circle class="f-cheek" cx="69" cy="68" r="6"/>' +
    (FACE_LOOKS[look] || FACE_LOOKS.awake) +
    '<path class="f-crown" transform="rotate(-10 50 28)" d="M29 36L26 13l14 10L50 8l10 15 14-10-3 23z"/>' +
    '</svg>';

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

  // ---------- App state ----------

  let view = 'now';
  let st = null;
  let dayOffset = 0;               // Today screen: 0 = today, 1 = yesterday...
  let weekOffset = 0;              // Week screen: 0 = the last 7 days, 1 = the 7 before...
  let printDays = 7;               // 7, 14, 'since' (since you last printed) or 'pick'
  let printPick = null;            // { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }
  let handoverSince = S.settings.lastSeen || 0;
  let handoverShowing = false;
  let lastMain = '';
  let lastSheet = '';
  let sheetDraw = null;
  let draft = {};
  let toastTimer = null;
  const autoClosed = new Set();

  function derive(now) {
    return O.deriveState(S.allEvents(), { now: now || Date.now(), meds: S.settings.meds || [] });
  }

  // ---------- Theme ----------

  function applyTheme() {
    const pref = S.settings.theme;
    const h = O.londonHour(Date.now());
    const t = pref === 'day' || pref === 'night' ? pref : (h >= 19 || h < 7 ? 'night' : 'day');
    if (document.documentElement.dataset.theme !== t) document.documentElement.dataset.theme = t;
    $('#theme-color').setAttribute('content', t === 'night' ? '#15110E' : '#FFF8EC');
  }

  // ---------- Header ----------

  function babyAge(now) {
    const b = S.settings.birthDate;
    if (!b) return '';
    const born = Date.parse(b + 'T12:00:00Z');
    if (!isFinite(born)) return '';
    const days = Math.floor((O.londonDayStart(now) - O.londonDayStart(born)) / DAY + 0.5);
    if (days < 0) return '';
    if (days <= 60) return 'Day ' + (days + 1);
    return Math.floor(days / 7) + ' weeks old';
  }

  function drawHeader(now) {
    const name = S.settings.babyName;
    const age = babyAge(now);
    $('#top-title').textContent = name ? name + (age ? ' · ' + age : '') : (age || 'The Tiny Overlord');

    const el = $('#sync');
    const q = S.queueLength;
    const st8 = S.status;
    // "All saved" only ever proved that sending worked. Say when this phone last heard back.
    const since = st8.lastSync ? (now - st8.lastSync) / MIN : Infinity;
    let cls = '', text = since < 1 ? 'Checked just now' : 'Checked ' + duration(since) + ' ago';
    if (!S.connected()) { cls = 'demo'; text = 'On this phone only'; }
    else if (st8.fault) { cls = 'pending'; text = 'Not sharing'; }
    else if (q) { cls = 'pending'; text = q + ' to send'; }
    else if (st8.error || !st8.online) { cls = 'pending'; text = 'Offline, saved here'; }
    else if (!st8.lastSync) { cls = 'pending'; text = 'Checking…'; }
    else if (since >= 2) cls = 'pending';
    el.className = 'sync ' + cls;
    el.innerHTML = '<span class="dot"></span>' + esc(text);
    el.setAttribute('aria-label', S.connected() ? text + '. Tap to check now' : text + '. Tap to set up sharing');
    // A dot on Settings when something there needs a look
    const settingsTab = document.querySelector('#tabs [data-view="settings"]');
    if (settingsTab) settingsTab.classList.toggle('needs-look', S.connected() && (st8.fault || st8.backend.bad > 0));
  }

  // ---------- Now ----------

  function viewNow(now) {
    const handover = handoverCard(now);
    handoverShowing = !!handover;
    return helloLine(now) + handover + (tracking('feed') ? feedCard(now) : '') + '<div class="rows">' +
      (tracking('nappy') ? nappyRow(now) : '') + (tracking('sleep') ? sleepRow(now) : '') + (tracking('meds') ? medsRow(now) : '') + '</div>';
  }

  // "Good morning, Beth" and what the baby is doing, next to the Overlord's face
  function helloLine(now) {
    const h = O.londonHour(now);
    const hi = h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : h >= 18 && h < 22 ? 'Good evening' : 'Hello';
    const baby = S.settings.babyName || 'The Overlord';
    let look = 'awake', doing = 'is watching';
    if (st.feedRunning) { look = 'feeding'; doing = 'is feeding'; }
    else if (st.sleep.asleep) { look = 'asleep'; doing = 'is asleep'; }
    else if (st.sleep.since) doing = 'is awake';
    const extras = helloExtras(now).map(x => '<p class="hello-extra">' + icon(x.icon) + '<span>' + esc(x.text) + '</span></p>').join('');
    return '<section class="hello">' + face(look) +
      '<div><p class="hello-hi">' + esc(hi + ', ' + S.settings.who) + '</p>' +
      '<p class="hello-now">' + esc(baby + ' ' + doing) + '</p>' + extras + '</div></section>';
  }

  // Warm lines that can't be failed: tied to the baby's age and to each other, never to using the app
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
  function ageLine(now) {
    const b = S.settings.birthDate;
    const born = b ? Date.parse(b + 'T12:00:00Z') : NaN;
    if (!isFinite(born)) return '';
    const day = Math.floor((O.londonDayStart(now) - O.londonDayStart(born)) / DAY + 0.5) + 1;
    const line = AGE_LINES[day];
    return line ? line.replace(/\{baby\}/g, S.settings.babyName || 'your baby') : '';
  }

  function helloExtras(now) {
    const me = S.mySource();
    const out = [];
    const age = ageLine(now);
    if (age) out.push({ icon: 'star', text: age });
    // A line the other parent left for me, for a day
    const forMe = labelled('for').filter(e => e.source !== me && sameName(e.name, S.settings.who) && now - e.t < DAY).pop();
    if (forMe) out.push({ icon: 'note', text: 'From ' + whoName(forMe.source) + ': ' + forMe.note });
    // Thanks for something I did, for 12 hours
    const evs = O.effectiveEvents(S.allEvents());
    const byId = new Map(evs.map(e => [e.id, e]));
    const thanks = labelled('thanks').filter(e => e.source !== me && now - e.t < 12 * HOUR && byId.has(e.ref) && byId.get(e.ref).source === me).pop();
    if (thanks) {
      const t = byId.get(thanks.ref);
      out.push({ icon: 'smile', text: whoName(thanks.source) + ' said thanks for the ' + clock(t.t) + ' ' + shortWhat(t) + '.' });
    }
    return out;
  }

  function handoverCard(now) {
    if (!handoverSince || now - handoverSince < HANDOVER_AFTER) return '';
    const sum = O.summarySince(S.allEvents(), handoverSince, { now });
    const evs = O.effectiveEvents(S.allEvents()).filter(e => e.t > handoverSince && e.t <= now);
    if (!evs.some(e => e.source !== S.mySource())) return '';

    const items = [];
    if (sum.feeds.length) {
      const last = sum.feeds[sum.feeds.length - 1];
      items.push('<b>' + sum.feeds.length + (sum.feeds.length === 1 ? ' feed' : ' feeds') + '</b>, last at ' + clock(last.t) + ': ' + esc(feedText(last)));
    }
    if (sum.nappies.total) {
      const bits = [];
      if (sum.nappies.wet) bits.push(sum.nappies.wet + ' wet');
      if (sum.nappies.dirty) bits.push(sum.nappies.dirty + ' dirty');
      items.push('<b>' + sum.nappies.total + (sum.nappies.total === 1 ? ' nappy' : ' nappies') + '</b>: ' + bits.join(', '));
    }
    sum.meds.forEach(m => items.push('<b>' + esc(m.name || 'Medicine') + '</b> at ' + clock(m.t) + ' (' + esc(whoName(m.source)) + ')'));
    if (sum.sleepMinutes) items.push('<b>Slept ' + duration(sum.sleepMinutes) + '</b>');
    sum.notes.forEach(n => items.push((n.kind === 'first' ? 'First time: ' : n.kind === 'day' ? 'Line of the day: ' : 'Note: ') + esc(n.note)));
    if (!items.length) return '';

    return '<section class="card handover">' +
      '<p class="eyebrow">While you were away</p>' +
      '<p class="line">Since ' + esc(when(handoverSince, now)) + '</p>' +
      '<ul>' + items.map(i => '<li>' + i + '</li>').join('') + '</ul>' +
      '<div class="stack"><button class="btn secondary small" data-action="handover-done">Got it</button></div>' +
      '</section>';
  }

  function feedCard(now) {
    const r = st.feedRunning;
    if (r) {
      const segs = r.segments.length > 1
        ? '<p class="sub">' + r.segments.map((s, i) => {
            const to = i + 1 < r.segments.length ? r.segments[i + 1].from : now;
            return sideName(s.side) + ' ' + Math.floor((to - s.from) / MIN) + ' min';
          }).join(', then ') + '</p>'
        : '';
      const long = r.minutesSoFar >= 60
        ? '<p class="note">Still going? That\'s fine. Tap Finish when you\'re done.</p>' : '';
      return '<section class="card hero running k-feed">' +
        '<p class="eyebrow"><span class="pulse"></span>Feeding now · ' + esc(whoName(r.source) === 'you' ? 'started by you' : 'started by ' + whoName(r.source)) + '</p>' +
        '<h1 class="big">' + sideName(r.side) + ' side</h1>' +
        '<p class="timer">' + (r.minutesSoFar < 1 ? 'Just started' : duration(r.minutesSoFar)) + '</p>' +
        '<p class="sub">Started at ' + clock(r.start) + '</p>' + segs + long +
        '<div class="stack">' +
          '<button class="btn primary" data-action="feed-finish">Finish feed</button>' +
          '<button class="btn secondary" data-action="feed-switch">' + icon('swap') + 'Switch to ' + sideName(O.opposite(r.side)) + '</button>' +
          '<div class="pair">' +
            '<button class="btn quiet" data-action="feed-earlier">Started earlier?</button>' +
            '<button class="btn quiet" data-action="feed-cancel">Started by mistake</button>' +
          '</div>' +
        '</div></section>';
    }

    const f = st.lastFeed;
    const next = st.nextSide;
    let lines;
    if (f) {
      lines = '<p class="line">Last feed started <b>' + ago(f.t, now) + '</b></p>' +
        '<p class="sub">' + esc(cap(when(f.t, now))) + ' · ' + esc(feedText(f)) + (whoName(f.source) && whoName(f.source) !== 'you' ? ' · ' + esc(whoName(f.source)) : '') + '</p>';
    } else {
      lines = '<p class="line">No feeds logged yet.</p>';
    }
    let check = '';
    if (f && f.check) {
      check = '<div class="note"><b>This feed was left running.</b> How long was it really?' +
        '<div class="triple" style="margin-top:10px">' +
        [10, 15, 20, 30, 40, 60].map(m => '<button class="btn secondary small" data-action="fix-feed" data-mins="' + m + '">' + m + ' min</button>').join('') +
        '</div></div>';
    }
    return '<section class="card hero k-feed">' +
      '<p class="eyebrow">' + icon('feed') + 'Next feed</p>' +
      '<h1 class="big">' + sideName(next) + ' side</h1>' + lines + check +
      '<div class="stack">' +
        '<div class="pair">' + ['left', 'right'].map(sd =>
          '<button class="btn ' + (sd === next ? 'primary' : 'secondary') + '" data-action="feed-start" data-side="' + sd + '">Start ' + sideName(sd) + '</button>').join('') +
        '</div>' +
        '<div class="pair">' +
          '<button class="btn secondary small" data-action="feed-add" data-kind="bottle">' + icon('bottle') + 'Bottle</button>' +
          '<button class="btn secondary small" data-action="feed-add" data-kind="breast">Log a finished feed</button>' +
        '</div>' +
      '</div></section>';
  }

  function nappyRow(now) {
    const n = st.lastNappy;
    const status = n ? ago(n.t, now) : 'None logged yet';
    const sub = n ? nappyWord(n.detail) + ' at ' + esc(when(n.t, now)) : '';
    const t = st.today;
    const todayLine = t.nappies ? 'Today: ' + t.wet + ' wet, ' + t.dirty + ' dirty' : '';
    return '<section class="row k-nappy">' + icon('nappy') +
      '<div class="row-body"><p class="row-title">Nappy</p><p class="row-status">' + status + '</p>' +
      (sub ? '<p class="row-sub">' + sub + '</p>' : '') +
      (todayLine ? '<p class="row-sub">' + todayLine + '</p>' : '') + '</div>' +
      '<button class="btn secondary" data-action="nappy-open">Log a nappy</button></section>';
  }

  function sleepRow(now) {
    const s = st.sleep;
    let status, sub, btn;
    if (s.asleep) {
      status = 'Asleep for ' + duration((now - s.since) / MIN);
      sub = 'Fell asleep at ' + esc(when(s.since, now));
      btn = '<button class="btn secondary" data-action="sleep" data-type="awake">' + icon('sun') + 'Woke up</button>';
    } else {
      status = s.since ? 'Awake for ' + duration((now - s.since) / MIN) : 'No sleep logged yet';
      sub = s.since ? 'Woke at ' + esc(when(s.since, now)) : '';
      btn = '<button class="btn secondary" data-action="sleep" data-type="asleep">' + icon('moon') + 'Fell asleep</button>';
    }
    return '<section class="row k-sleep' + (s.asleep ? ' asleep' : '') + '">' + icon('moon') +
      '<div class="row-body"><p class="row-title">Sleep</p><p class="row-status">' + status + '</p>' +
      (sub ? '<p class="row-sub">' + sub + '</p>' : '') +
      (st.today.sleepMinutes ? '<p class="row-sub">Today: ' + duration(st.today.sleepMinutes) + '</p>' : '') + '</div>' +
      btn + '</section>';
  }

  function medPill(m, now) {
    if (m.daily) return m.status === 'done'
      ? '<span class="pill ok">Done today</span>'
      : '<span class="pill">Not yet today</span>';
    return m.status === 'wait'
      ? '<span class="pill wait">Not before ' + clock(m.okFrom) + (O.londonDayKey(m.okFrom) !== O.londonDayKey(now) ? ' tomorrow' : '') + '</span>'
      : '<span class="pill ok">OK to give</span>';
  }

  function medsRow(now) {
    const meds = st.meds;
    let body;
    if (meds.length) {
      body = meds.map(m => '<div class="medline"><span class="row-status" style="font-size:20px">' + esc(m.name) + '</span>' + medPill(m, now) + '</div>' +
        (m.last ? '<p class="row-sub">Last ' + esc(when(m.last.t, now)) + ' (' + esc(whoName(m.last.source)) + ')</p>' : '')).join('');
    } else if (st.lastMeds) {
      body = '<p class="row-status">' + esc(st.lastMeds.name || 'Medicine') + '</p><p class="row-sub">' + ago(st.lastMeds.t, now) + '</p>';
    } else {
      body = '<p class="row-status">None logged yet</p>';
    }
    return '<section class="row k-meds">' + icon('meds') +
      '<div class="row-body"><p class="row-title">Medicine</p>' + body + '</div>' +
      '<button class="btn secondary" data-action="meds-open">Give medicine</button></section>';
  }

  // ---------- Today ----------

  function eventLine(e) {
    switch (e.type) {
      case 'feed': return { kind: 'feed', icon: (e.kind === 'bottle' ? 'bottle' : 'feed'), text: 'Feed: ' + feedText(e) + (e.check ? ' (please check)' : '') };
      case 'feed_start': return { kind: 'feed', icon: 'feed', text: 'Feed started on ' + sideName(e.side) + ' (still going)' };
      case 'side_set': return { kind: 'feed', icon: 'swap', text: 'Next side set to ' + sideName(e.side) };
      case 'nappy': return { kind: 'nappy', icon: 'nappy', text: nappyWord(e.detail) + ' nappy' };
      case 'asleep': return { kind: 'sleep', icon: 'moon', text: 'Fell asleep' };
      case 'awake': return { kind: 'sleep', icon: 'sun', text: 'Woke up' };
      case 'meds': return { kind: 'meds', icon: 'meds', text: (e.name || 'Medicine') + ' given' };
      case 'note':
        if (e.kind === 'first') return { icon: 'star', text: 'First time: ' + (e.note || '') };
        if (e.kind === 'day') return { icon: 'book', text: 'Line of the day: ' + (e.note || '') };
        if (e.kind === 'for') return { icon: 'note', text: 'A line for ' + (e.name || 'you') + ': ' + (e.note || '') };
        if (e.kind) return null;   // thanks and settings are shown elsewhere
        return { icon: 'note', text: e.note || 'Note' };
      default: return null;
    }
  }

  function viewToday(now) {
    const dayStart = O.londonDayStart(O.londonDayStart(now) - dayOffset * DAY + 12 * HOUR);
    const dayEnd = O.londonDayStart(dayStart + 36 * HOUR);
    const at = Math.min(now, dayEnd - 1);
    const t = O.deriveState(S.allEvents(), { now: at, meds: S.settings.meds }).today;
    const running = st.feedRunning ? st.feedRunning.id : null;
    const evs = O.effectiveEvents(S.allEvents())
      .filter(e => e.t >= dayStart && e.t < dayEnd)
      .filter(e => e.type !== 'feed_switch' && (e.type !== 'feed_start' || e.id === running))
      .reverse();

    const title = dayOffset === 0 ? 'Today' : dayOffset === 1 ? 'Yesterday' : longDateFmt.format(new Date(dayStart + HOUR));
    const totals = [
      [t.feeds, t.feeds === 1 ? 'feed' : 'feeds', t.feedMinutes ? duration(t.feedMinutes) + (t.bottleMl ? ', ' + t.bottleMl + ' ml' : '') : '', 'feed'],
      [duration(t.sleepMinutes), 'sleep', '', 'sleep'],
      [t.wet, 'wet nappies', '', 'nappy'],
      [t.dirty, 'dirty nappies', '', 'nappy'],
    ].filter(x => tracking(x[3]));

    const thanked = thanksByRef();
    const list = evs.some(e => eventLine(e))
      ? '<ul class="timeline">' + evs.map(e => {
          const l = eventLine(e);
          if (!l) return '';
          const who = whoName(e.source);
          const ty = (thanked.get(e.id) || []).map(t => whoName(t.source) === 'you' ? 'you said thanks' : whoName(t.source) + ' said thanks');
          return '<li' + (l.kind ? ' class="k-' + l.kind + '"' : '') + '><button data-action="event-open" data-id="' + esc(e.id) + '">' +
            '<span class="when">' + clock(e.t) + '</span>' + icon(l.icon) +
            '<span class="what">' + esc(l.text) + '<span class="who">' + esc(who ? 'by ' + who : '') + (e.edited ? ' · changed' : '') +
              (ty.length ? ' · ' + esc(ty.join(', ')) : '') + '</span></span>' +
            '</button></li>';
        }).join('') + '</ul>'
      : '<p class="empty">Nothing logged ' + (dayOffset === 0 ? 'yet today' : 'on this day') + '.</p>';

    return '<div class="daybar">' +
        '<button data-action="day" data-step="1" aria-label="Day before">‹</button>' +
        '<h1>' + esc(title) + '</h1>' +
        '<button data-action="day" data-step="-1" aria-label="Day after"' + (dayOffset === 0 ? ' disabled' : '') + '>›</button>' +
      '</div>' +
      '<div class="totals">' + totals.map(x => '<div class="total k-' + x[3] + '"><div class="n">' + esc(x[0]) + '</div><div class="l">' + esc(x[1]) + (x[2] ? ' · ' + esc(x[2]) : '') + '</div></div>').join('') + '</div>' +
      '<button class="btn secondary small" data-action="note-open">' + icon('note') + 'Add a note or a memory</button>' +
      '<section class="card" style="padding:6px 14px">' + list + '</section>';
  }

  // id of an entry → the thanks said for it
  function thanksByRef() {
    const m = new Map();
    labelled('thanks').forEach(t => { if (!m.has(t.ref)) m.set(t.ref, []); m.get(t.ref).push(t); });
    return m;
  }

  // ---------- Your week ----------
  // The baby compared only with their own days. No norms, no scores, no streaks.
  // A day with nothing logged says so, rather than showing zero.

  const pct = (x, total) => Math.max(0, Math.min(100, x / total * 100)).toFixed(2) + '%';

  function countRows(days, now, parts, valueText) {
    const max = Math.max(1, ...days.map(d => parts.reduce((s, p) => s + d[p.key], 0)));
    return days.map(d => {
      const head = '<div class="chead"><span class="clabel">' + esc(dayLabel(d.start, now)) + '</span>' +
        '<span class="cval">' + (d.logged ? esc(valueText(d)) : 'Nothing logged') + '</span></div>';
      const bar = d.logged
        ? '<div class="cbar">' + parts.map(p => d[p.key] ? '<span class="seg ' + p.cls + '" style="width:' + pct(d[p.key], max) + '"></span>' : '').join('') + '</div>'
        : '<div class="cbar empty"></div>';
      return '<div class="crow">' + head + bar + '</div>';
    }).join('');
  }

  function legend(items) {
    return '<p class="legend">' + items.map(i => '<span><span class="key ' + i[0] + '"></span>' + esc(i[1]) + '</span>').join('') + '</p>';
  }

  // One row per day, midnight to midnight. what: 'sleep' (sleep shaded) or 'feeds' (feeds marked)
  function dayBars(days, now, dated, what, valueText) {
    const axis = '<div class="axis" aria-hidden="true">' + ['00:00', '06:00', '12:00', '18:00'].map((t, i) =>
      '<span style="left:' + (i * 25) + '%">' + t + '</span>').join('') + '</div>';
    const rows = days.map(d => {
      const len = d.end - d.start;
      const blocks = what === 'feeds' ?
        d.feedBlocks.map(b => '<span class="blk feed' + (b.kind === 'bottle' ? ' bottle' : '') + '" style="left:' + pct(b.from - d.start, len) + ';width:' + pct(b.to - b.from, len) + '"></span>').join('') :
        d.sleepBlocks.map(b => '<span class="blk sleep" style="left:' + pct(b.from - d.start, len) + ';width:' + pct(b.to - b.from, len) + '"></span>').join('');
      const future = now < d.end ? '<span class="blk future" style="left:' + pct(now - d.start, len) + ';right:0"></span>' : '';
      const sleepText = d.sleepMinutes ? duration(d.sleepMinutes) + ' asleep' : (d.logged ? 'No sleep logged' : 'Nothing logged');
      const val = what === 'feeds' ? (d.feeds ? valueText(d) : (d.logged ? 'No feeds logged' : 'Nothing logged')) : sleepText;
      return '<div class="drow"><div class="chead"><span class="clabel">' + esc(dated ? dayNumFmt.format(new Date(d.start + HOUR)) : dayLabel(d.start, now)) + '</span><span class="cval">' + esc(val) + '</span></div>' +
        '<div class="track">' + blocks + future + '</div></div>';
    }).join('');
    return axis + rows;
  }

  function feedsText(d) {
    return d.feeds + (d.feeds === 1 ? ' feed' : ' feeds') +
      (d.bottleFeeds ? ' (' + d.bottleFeeds + (d.bottleFeeds === 1 ? ' bottle' : ' bottles') + (d.bottleMl ? ', ' + d.bottleMl + ' ml' : '') + ')' : '');
  }

  // `dated`: always name the day ("Wednesday 14"), for the printed summary
  function longestSleepText(best, now, dated) {
    if (!best) return null;
    const day = O.londonDayStart(best.from);
    const from = (dated ? dayNumFmt.format(new Date(day + HOUR)) : dayLabel(day, now)) + ', ' + clock(best.from);
    return {
      big: duration(best.minutes),
      sub: best.open ? from + ', still asleep' : from + ' to ' + clock(best.to),
    };
  }

  function viewWeek(now) {
    const end = O.londonDayStart(now) - weekOffset * 7 * DAY + 12 * HOUR;
    const days = O.daySummaries(S.allEvents(), { now: now, end: end, days: 7 });
    const newestFirst = days.slice().reverse();
    const first = days[0], last = days[days.length - 1];
    const title = weekOffset === 0 ? 'Your week' : weekOffset === 1 ? 'The week before' : weekOffset + ' weeks before';
    const best = longestSleepText(O.longestSleep(S.allEvents(), first.start, last.end, now), now);

    return '<div class="daybar">' +
        '<button data-action="week" data-step="1" aria-label="The week before">‹</button>' +
        '<h1>' + esc(title) + '</h1>' +
        '<button data-action="week" data-step="-1" aria-label="The week after"' + (weekOffset === 0 ? ' disabled' : '') + '>›</button>' +
      '</div>' +
      '<p class="sub" style="text-align:center;margin-top:-6px">' + esc(rangeText(first.start, last.start)) + '</p>' +

      '<section class="card"><p class="eyebrow">' + icon('moon') + 'Longest sleep</p>' +
        (best ? '<p class="big" style="font-size:34px">' + esc(best.big) + '</p><p class="sub">' + esc(best.sub) + '</p>'
              : '<p class="line">No sleep logged in these days.</p>') +
      '</section>' +

      '<section class="card chart"><h2>Nappies each day</h2>' + legend([['wet', 'Wet'], ['dirty', 'Dirty']]) +
        countRows(newestFirst, now, [{ key: 'wet', cls: 'wet' }, { key: 'dirty', cls: 'dirty' }],
          d => d.wet + ' wet, ' + d.dirty + ' dirty') +
      '</section>' +

      '<section class="card chart"><h2>Sleep each day</h2>' + legend([['sleep', 'Asleep']]) +
        dayBars(newestFirst, now, false, 'sleep') +
      '</section>' +

      '<section class="card chart"><h2>Feeds each day</h2>' + legend([['feed', 'Breastfeed'], ['bottle', 'Bottle']]) +
        dayBars(newestFirst, now, false, 'feeds', feedsText) +
      '</section>' +

      '<section class="card"><h2>For the health visitor</h2>' +
        '<p>A short summary of feeds, nappies, sleep, medicine and notes. Print it, or save it as a PDF to show on your phone.</p>' +
        '<div class="field"><span class="label">Which days?</span><div class="choice">' +
          [[7, 'Last 7 days'], [14, 'Last 14 days']].concat(S.settings.lastPrinted ? [['since', 'Since ' + shortDate(S.settings.lastPrinted)]] : []).concat([['pick', 'Pick dates']])
            .map(x => '<button data-action="print-days" data-days="' + x[0] + '" aria-pressed="' + (printDays === x[0]) + '">' + esc(x[1]) + '</button>').join('') +
        '</div></div>' +
        (printDays === 'pick'
          ? '<div class="inline"><div class="field"><label for="print-from">From</label><input type="date" id="print-from" data-print="from" value="' + esc((printPick || {}).from || ymd(now - 13 * DAY)) + '" max="' + ymd(now) + '"></div>' +
            '<div class="field"><label for="print-to">To</label><input type="date" id="print-to" data-print="to" value="' + esc((printPick || {}).to || ymd(now)) + '" max="' + ymd(now) + '"></div></div>'
          : '') +
        (printDays === 'since' ? '<p class="hint">From the day you last printed it: ' + esc(fullDateFmt.format(new Date(S.settings.lastPrinted))) + '.</p>' : '') +
        '<div class="stack"><button class="btn primary" data-action="print">' + icon('print') + 'Print or save as PDF</button></div>' +
      '</section>';
  }

  // ---------- Health visitor summary (printed) ----------

  const dayOf = ymd => O.londonDayStart(Date.parse(ymd + 'T12:00:00Z'));
  const ymd = ms => O.londonDayKey(ms);

  // Which days to print: { from, to } as London day starts
  function printRange(now) {
    const today = O.londonDayStart(now);
    if (printDays === 'pick' && printPick && printPick.from && printPick.to) {
      let from = dayOf(printPick.from), to = Math.min(dayOf(printPick.to), today);
      if (from > to) [from, to] = [to, from];
      return { from: from, to: to, exact: true };
    }
    if (printDays === 'since' && S.settings.lastPrinted) return { from: O.londonDayStart(S.settings.lastPrinted), to: today, exact: true };
    const n = printDays === 14 ? 14 : 7;
    return { from: O.londonDayStart(today - (n - 1) * DAY + 12 * HOUR), to: today, exact: false };
  }

  function printSummary(range) {
    const now = Date.now();
    const events = S.allEvents();
    let n = Math.max(1, Math.min(120, Math.round((range.to - range.from) / DAY) + 1));
    const days = O.daySummaries(events, { now: now, days: n, end: range.to + 12 * HOUR });
    // For "last 7 days", don't start with empty days from before the app was used
    if (!range.exact) while (days.length > 1 && !days[0].logged) days.shift();
    n = days.length;
    const first = days[0], last = days[days.length - 1];
    const s = S.settings;
    const name = s.babyName || 'Baby';
    const born = s.birthDate ? Date.parse(s.birthDate + 'T12:00:00Z') : NaN;
    const best = longestSleepText(O.longestSleep(events, first.start, last.end, now), now, true);
    const fullDay = d => fullDateFmt.format(new Date(d.start + HOUR)).replace(/ \d{4}$/, '');

    const rows = days.map(d => d.logged
      ? '<tr><th scope="row">' + esc(fullDay(d)) + '</th>' +
          '<td>' + d.feeds + (d.bottleFeeds ? ' (' + d.bottleFeeds + ' bottle' + (d.bottleFeeds === 1 ? '' : 's') + (d.bottleMl ? ', ' + d.bottleMl + ' ml' : '') + ')' : '') + '</td>' +
          '<td>' + d.wet + '</td><td>' + d.dirty + '</td>' +
          '<td>' + (d.sleepMinutes ? esc(duration(d.sleepMinutes)) : '–') + '</td>' +
          '<td>' + (d.longestSleep ? esc(duration(d.longestSleep)) : '–') + '</td></tr>'
      : '<tr><th scope="row">' + esc(fullDay(d)) + '</th><td colspan="5">Nothing logged</td></tr>').join('');

    const meds = days.filter(d => d.meds.length).map(d => {
      const byName = {};
      d.meds.forEach(m => { (byName[m.name] = byName[m.name] || []).push(clock(m.t)); });
      return '<li><b>' + esc(fullDay(d)) + ':</b> ' + Object.keys(byName).map(k => esc(k) + ' at ' + byName[k].join(', ')).join('; ') + '</li>';
    }).join('');
    const notes = days.reduce((a, d) => a.concat(d.notes.map(x => Object.assign({ day: d }, x))), [])
      .map(x => '<li><b>' + esc(fullDay(x.day)) + ', ' + clock(x.t) + ':</b> ' + (x.kind === 'first' ? 'First time: ' : '') + esc(x.note) + (x.source ? ' <span class="p-who">(' + esc(whoName(x.source) === 'you' ? S.settings.who : whoName(x.source)) + ')</span>' : '') + '</li>').join('');

    return '<header class="p-head">' +
        '<h1>' + esc(name) + ': feeds, nappies and sleep</h1>' +
        '<p>' + (isFinite(born) ? 'Born ' + esc(fullDateFmt.format(new Date(born))) + ' · ' + esc(babyAge(now).replace(/^Day/, 'day')) + ' · ' : '') +
          esc(n) + ' days: ' + esc(rangeText(first.start, last.start)) + '</p>' +
      '</header>' +
      '<table class="p-table"><thead><tr><th scope="col">Day</th><th scope="col">Feeds</th><th scope="col">Wet nappies</th><th scope="col">Dirty nappies</th><th scope="col">Sleep</th><th scope="col">Longest sleep</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
      (best ? '<p><b>Longest sleep in these days:</b> ' + esc(best.big) + ' (' + esc(best.sub) + ').</p>' : '') +
      '<h2>Sleep each day</h2>' + legend([['sleep', 'Asleep']]) +
      '<div class="p-bars">' + dayBars(days, now, true, 'sleep') + '</div>' +
      '<h2>Feeds each day</h2>' + legend([['feed', 'Breastfeed'], ['bottle', 'Bottle']]) +
      '<div class="p-bars">' + dayBars(days, now, true, 'feeds', feedsText) + '</div>' +
      '<h2>Medicine given</h2>' + (meds ? '<ul>' + meds + '</ul>' : '<p>None logged.</p>') +
      '<h2>Notes</h2>' + (notes ? '<ul>' + notes + '</ul>' : '<p>None.</p>') +
      '<footer class="p-foot">Logged at home by ' + esc(name === 'Baby' ? 'the' : name + '\'s') + ' parents with The Tiny Overlord. UK times. Made ' + esc(fullDateFmt.format(new Date(now))) + ' at ' + clock(now) + '.</footer>';
  }

  function printHtml(html) {
    const el = $('#print');
    el.innerHTML = html;
    document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  function printNow() {
    const html = printSummary(printRange(Date.now()));
    S.setSettings({ lastPrinted: Date.now() });
    printHtml(html);
  }

  // Every entry as a spreadsheet file. The last column keeps the whole entry, so nothing is lost.
  function downloadCsv(all) {
    const cols = ['day', 'time', 'what', 'who', 'id', 'type', 'side', 'minutes', 'detail', 'name', 'note', 'source', 'ref', 'json'];
    const cell = v => { const t = String(v == null ? '' : v); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const rows = all.slice().sort((a, b) => Date.parse(a.time) - Date.parse(b.time)).map(e => {
      const t = Date.parse(e.time);
      const l = eventLine(Object.assign({}, e, { t: t }));
      return [ymd(t), clock(t), l ? l.text : e.type, whoName(e.source) === 'you' ? S.settings.who : whoName(e.source),
        e.id, e.type, e.side || '', e.minutes != null ? e.minutes : '', e.detail || '', e.name || '', e.note || '', e.source || '', e.ref || '', JSON.stringify(e)].map(cell).join(',');
    });
    const blob = new Blob(['\ufeff' + cols.join(',') + '\r\n' + rows.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tiny-overlord-' + ymd(Date.now()) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------- The story of the first weeks (printed keepsake) ----------
  // Memories and a few plain totals. Nothing compared with anyone, no scores.

  function printStory(all) {
    const now = Date.now();
    const evs = O.effectiveEvents(all).filter(e => e.t <= now && e.type !== 'device_pages');
    const s = S.settings;
    const name = s.babyName || 'our baby';
    const real = evs.filter(e => e.type !== 'note' || !e.kind || e.kind === 'first' || e.kind === 'day');
    const first = real.length ? real[0].t : now;
    const days = Math.max(1, Math.round((O.londonDayStart(now) - O.londonDayStart(first)) / DAY) + 1);
    const count = type => evs.filter(e => e.type === type).length;
    const nappies = evs.filter(e => e.type === 'nappy');
    const sleepMins = O.sleepPeriods(evs, now).reduce((a, p) => a + (p.to - p.from) / MIN, 0);
    const best = O.longestSleep(all, first, now, now);
    const firsts = evs.filter(e => e.type === 'note' && e.kind === 'first');
    const lines = evs.filter(e => e.type === 'note' && e.kind === 'day');
    const people = Array.from(new Set(evs.map(e => e.source).filter(x => /^app-/.test(x || '')))).map(x => whoName(x) === 'you' ? s.who : whoName(x));
    const dated = e => esc(fullDateFmt.format(new Date(e.t)));
    const born = s.birthDate ? Date.parse(s.birthDate + 'T12:00:00Z') : NaN;

    return '<header class="p-head story">' +
        '<h1>The story of ' + esc(name) + '\'s first ' + (days <= 1 ? 'day' : days < 14 ? days + ' days' : Math.round(days / 7) + ' weeks') + '</h1>' +
        '<p>' + (isFinite(born) ? 'Born ' + esc(fullDateFmt.format(new Date(born))) + '. ' : '') +
          'From ' + esc(fullDateFmt.format(new Date(first))) + ' to ' + esc(fullDateFmt.format(new Date(now))) + '.</p>' +
      '</header>' +
      '<h2>Together you looked after ' + esc(name) + ' through</h2>' +
      '<ul class="story-list">' +
        '<li><b>' + count('feed') + '</b> feeds</li>' +
        '<li><b>' + nappies.length + '</b> nappies</li>' +
        '<li><b>' + Math.round(sleepMins / 60) + ' hours</b> of sleep (theirs, not yours)</li>' +
        (count('meds') ? '<li><b>' + count('meds') + '</b> doses of medicine</li>' : '') +
      '</ul>' +
      (best ? '<p>The longest sleep was <b>' + esc(duration((best.to - best.from) / MIN)) + '</b>, on ' + esc(fullDateFmt.format(new Date(best.from))) + '.</p>' : '') +
      '<h2>First times</h2>' + (firsts.length ? '<ul>' + firsts.map(e => '<li><b>' + dated(e) + ':</b> ' + esc(e.note) + '</li>').join('') + '</ul>' : '<p>None written down. There were lots.</p>') +
      (lines.length ? '<h2>Lines of the day</h2><ul>' + lines.map(e => '<li><b>' + dated(e) + ':</b> ' + esc(e.note) + '</li>').join('') + '</ul>' : '') +
      '<footer class="p-foot">Made with love, and not much sleep, by ' + esc(people.length ? people.join(' and ') : 'two tired parents') + '. Kept with The Tiny Overlord.</footer>';
  }

  // ---------- Settings ----------

  // The Overlord shows one screen at a time. Its right-hand key goes to the next screen;
  // the other three keys do what the screen says above them.
  const DEVICE_SCREENS = {
    feed: { name: 'Feed', keys: 'Left, Right, Start or Stop' },
    sleep: { name: 'Sleep', keys: 'Start, Stop, Undo' },
    nappy: { name: 'Nappy', keys: 'Wet, Dirty, Undo' },
    meds: { name: 'Medicine', keys: 'Give, Undo' },
    today: { name: 'Today', keys: 'Totals for today. Nothing to press' },
  };

  function deviceScreensCard() {
    const pages = st.devicePages;
    const rows = pages.map((p, i) =>
      '<div class="screen-row">' +
        '<div class="screen-name"><span class="screen-num">' + (i + 1) + '</span><span><b>' + esc(DEVICE_SCREENS[p].name) + '</b>' +
          '<span class="screen-keys">' + esc(DEVICE_SCREENS[p].keys) + '</span></span></div>' +
        '<div class="screen-btns">' +
          (i > 0 ? '<button class="btn secondary small" data-action="screen-up" data-i="' + i + '" aria-label="Move ' + esc(DEVICE_SCREENS[p].name) + ' up">Move up</button>' : '') +
          (pages.length > 1 ? '<button class="btn secondary small" data-action="screen-remove" data-i="' + i + '">Remove</button>' : '') +
        '</div>' +
      '</div>').join('');
    const spare = O.DEVICE_PAGES.filter(p => pages.indexOf(p) < 0);
    return '<section class="card"><h2>The Overlord\'s screens</h2>' +
      '<p class="hint">The Overlord shows one screen at a time. The right-hand key goes to the next screen. The other three keys do what the screen says above them.</p>' +
      rows +
      (spare.length ? '<div class="field"><span class="label">Add a screen</span><div class="choice">' +
        spare.map(p => '<button data-action="screen-add" data-page="' + p + '">' + esc(DEVICE_SCREENS[p].name) + '</button>').join('') +
      '</div></div>' : '') +
      '<p class="hint">The Overlord picks up changes the next time it wakes: within 10 minutes, or when you press one of its keys.</p>' +
    '</section>';
  }

  function setDeviceScreens(pages) {
    const names = pages.map(p => DEVICE_SCREENS[p].name).join(', ');
    buzz();
    const e = S.log({ type: 'device_pages', pages: pages });
    toast('Saved: ' + names, [{ label: 'Undo', fn: () => { S.log({ type: 'undo', ref: e.id }); toast('Undone'); } }]);
  }

  function viewSettings() {
    const s = S.settings;
    const who = ['Sam', 'Beth'];
    const isOther = s.who && who.indexOf(s.who) < 0;
    const meds = (s.meds || []).map((m, i) =>
      '<div class="med-edit" data-med="' + i + '">' +
        '<div class="field"><label for="med-name-' + i + '">Name</label><input type="text" id="med-name-' + i + '" data-med-field="name" value="' + esc(m.name) + '"></div>' +
        '<div class="field"><span class="label">How often</span><div class="choice">' +
          '<button data-action="med-kind" data-i="' + i + '" data-kind="daily" aria-pressed="' + !!m.daily + '">Once a day</button>' +
          '<button data-action="med-kind" data-i="' + i + '" data-kind="gap" aria-pressed="' + !m.daily + '">Every few hours</button>' +
        '</div></div>' +
        (m.daily ? '' :
        '<div class="inline">' +
          '<div class="field"><label for="med-gap-' + i + '">Hours between doses</label><input type="number" min="0" step="0.5" inputmode="decimal" id="med-gap-' + i + '" data-med-field="gapHours" value="' + esc(m.gapHours || '') + '"></div>' +
          '<div class="field"><label for="med-max-' + i + '">Most doses in 24 hours</label><input type="number" min="0" step="1" inputmode="numeric" id="med-max-' + i + '" data-med-field="maxPer24" value="' + esc(m.maxPer24 || '') + '"></div>' +
        '</div>') +
        '<button class="btn quiet" data-action="med-remove" data-i="' + i + '">Remove ' + esc(m.name || 'this medicine') + '</button>' +
      '</div>').join('');

    const connected = S.connected();
    return '<section class="card"><h2>This phone</h2>' +
        '<div class="field"><span class="label">Who uses this phone?</span><div class="choice">' +
          who.map(w => '<button data-action="set-who" data-who="' + w + '" aria-pressed="' + (s.who === w) + '">' + w + '</button>').join('') +
          '<button data-action="set-who-other" aria-pressed="' + !!isOther + '">Someone else</button>' +
        '</div></div>' +
        (isOther ? '<div class="field"><label for="who-other">Name</label><input type="text" id="who-other" data-setting="who" value="' + esc(s.who) + '"></div>' : '') +
        '<div class="field"><span class="label">Look</span><div class="choice">' +
          [['auto', 'Night from 19:00 to 07:00'], ['day', 'Always day'], ['night', 'Always night']].map(x =>
            '<button data-action="set-theme" data-theme="' + x[0] + '" aria-pressed="' + (s.theme === x[0]) + '">' + x[1] + '</button>').join('') +
        '</div></div>' +
      '</section>' +

      '<section class="card"><h2>Baby</h2>' +
        '<div class="field"><label for="baby-name">Name</label><input type="text" id="baby-name" data-setting="babyName" value="' + esc(s.babyName) + '" autocomplete="off"></div>' +
        '<div class="field"><label for="baby-born">Date of birth</label><input type="date" id="baby-born" data-setting="birthDate" value="' + esc(s.birthDate) + '"></div>' +
      '</section>' +

      trackCard() +

      deviceScreensCard() +

      '<section class="card"><h2>Medicines</h2>' +
        '<p class="hint">Use the numbers on the packet, or what your pharmacist or GP told you. The app only reminds you of them.</p>' +
        meds +
        '<div class="stack"><button class="btn secondary small" data-action="med-add">Add a medicine</button></div>' +
        medPingField() +
      '</section>' +

      '<section class="card"><h2>Sharing between phones</h2>' +
        (connected
          ? sharingHealth() +
            '<div class="stack"><button class="btn secondary small" data-action="sync-now">Check now</button>' +
            '<button class="btn secondary small" data-action="copy-setup">Copy setup link for the other phone</button>' +
            '<button class="btn quiet" data-action="disconnect">Stop sharing on this phone</button></div>'
          : '<p>Right now everything stays on this phone. To share, paste the setup link, or the backend address and key.</p>' +
            '<div class="field"><label for="setup-paste">Setup link</label><input type="url" id="setup-paste" placeholder="Paste the link here"></div>' +
            '<div class="field"><label for="api-url">Backend address</label><input type="url" id="api-url" value="' + esc(s.apiUrl) + '" placeholder="https://script.google.com/macros/s/…/exec"></div>' +
            '<div class="field"><label for="api-token">Key</label><input type="password" id="api-token" value="' + esc(s.token) + '"></div>' +
            '<div class="stack"><button class="btn primary" data-action="connect">Connect</button></div>') +
      '</section>' +

      (connected ? '<section class="card"><h2>Home-screen widget</h2>' +
        '<p>For Android phones: how the baby is right now on your home screen, with one button for the next thing.</p>' +
        '<ol class="steps"><li>Tap <b>Download the widget</b>, then open the file. Allow installing when Android asks.</li>' +
        '<li>Tap <b>Copy setup link</b>. Open <b>Overlord widget</b>, paste it, and type your name.</li>' +
        '<li>Press and hold your home screen, tap <b>Widgets</b>, and add <b>The Tiny Overlord</b>. Make it 3 rows tall to see today\'s strip.</li></ol>' +
        '<div class="pair"><a class="btn secondary small" href="widget/overlord-widget.apk" download>' + icon('download') + 'Download the widget</a>' +
        '<button class="btn secondary small" data-action="copy-setup">Copy setup link</button></div>' +
        '<p class="hint">New versions arrive by themselves: the widget shows "Update ready", tap it, then Update.</p>' +
      '</section>' : '') +

      '<section class="card"><h2>Keep a copy</h2>' +
        '<p>Save every entry ever logged as a spreadsheet file on this phone. The Google Sheet is the main copy; this one is yours to keep somewhere else.</p>' +
        '<div class="stack"><button class="btn secondary small" data-action="download">' + icon('download') + 'Download everything</button></div>' +
        (S.settings.lastDownload ? '<p class="hint">Last saved ' + esc(when(S.settings.lastDownload, Date.now())) + '.</p>' : '') +
      '</section>' +

      '<section class="card"><h2>Try it out</h2>' +
        '<p>Fill this phone with an example week to see how it looks, then clear it before real use.</p>' +
        '<div class="stack">' +
          (connected ? '' : '<button class="btn secondary small" data-action="seed">Add an example week</button>') +
          '<button class="btn quiet" data-action="clear">Clear everything on this phone</button>' +
        '</div>' +
      '</section>';
  }

  // ---------- Settings: sharing health ----------

  function deviceName(source) {
    if (source === 'device') return 'The Overlord';
    if (source === S.mySource()) return 'This phone';
    if (/^widget-/.test(source)) {
      const n = source.replace(/^widget-/, '');
      return (S.mySource() === 'app-' + n ? 'Your' : n.charAt(0).toUpperCase() + n.slice(1) + '\'s') + ' home-screen widget';
    }
    return whoName(source) + '\'s phone';
  }

  function sharingHealth() {
    const now = Date.now();
    const st8 = S.status, b = st8.backend;
    const lines = [];
    if (st8.fault) lines.push('<p class="alert">' + icon('swap') + '<span><b>Not sharing.</b> Entries from this phone are reaching the backend but not coming back, so the other phone may not see them. They are safe here. Tap Check now. If it stays, see "Sharing" in the app\'s README.</span></p>');
    lines.push('<p>This phone last checked: <b>' + esc(st8.lastSync ? ago(st8.lastSync, now) : 'not yet') + '</b>' + (st8.poked ? ' · instant updates on' : '') + '</p>');
    const seen = Object.keys(b.seen || {}).filter(k => k !== S.mySource());
    if (seen.length) {
      lines.push('<ul class="seen">' + seen.sort().map(k =>
        '<li>' + esc(deviceName(k)) + ': seen ' + esc(ago(b.seen[k], now)) + '</li>').join('') + '</ul>');
      if (seen.indexOf('device') >= 0) lines.push('<p class="hint">The Overlord sleeps between checks, so up to 10 minutes is normal.</p>');
    } else if (b.v >= 2) lines.push('<p class="hint">The other phone and the Overlord have not checked in the last 6 hours.</p>');
    if (b.bad > 0) lines.push('<p class="alert">' + icon('note') + '<span><b>The sheet has ' + b.bad + (b.bad === 1 ? ' row' : ' rows') + ' that ' + (b.bad === 1 ? 'is' : 'are') + ' not an entry</b> (for example, only a date). Sharing ignores ' + (b.bad === 1 ? 'it' : 'them') + ', but please delete ' + (b.bad === 1 ? 'it' : 'them') + ': open the sheet, right-click the tabs, show the hidden Log tab, and delete rows with no number in the first column.</span></p>');
    if (st8.lastSync && b.v < S.BACKEND_WANTED) lines.push('<p class="hint">The Google backend is an older version. Instant updates, "seen" times and the medicine ping start working once it is updated (see AUTO_UPDATES.md).</p>');
    if (b.v > S.BACKEND_WANTED) lines.push('<p class="hint">The backend is newer than this app. Close the app and open it again to update.</p>');
    return lines.join('');
  }

  function otherSeenText() {
    const now = Date.now(), seen = S.status.backend.seen || {};
    const k = Object.keys(seen).filter(x => /^app-/.test(x) && x !== S.mySource()).sort((a, b) => seen[b] - seen[a])[0];
    return k ? deviceName(k) + ' checked ' + ago(seen[k], now) : '';
  }

  // ---------- Settings: what to track, and the story of the first weeks ----------

  const TRACK = [['feed', 'Feeds'], ['nappy', 'Nappies'], ['sleep', 'Sleep'], ['meds', 'Medicine']];
  function trackCard() {
    return '<section class="card"><h2>What to track</h2>' +
      '<p class="hint">Turn things off as you need them less. Both phones follow. Nothing already logged is lost.</p>' +
      '<div class="choice">' + TRACK.map(x => '<button data-action="track" data-kind="' + x[0] + '" aria-pressed="' + tracking(x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
      '<p style="margin-top:16px">When you stop, or whenever you like: your first weeks as a printed story, with your first times and lines of the day.</p>' +
      '<div class="stack"><button class="btn secondary small" data-action="story">' + icon('book') + 'Print our story</button></div>' +
    '</section>';
  }

  function medPingField() {
    const on = shared('medPing', 'off') === 'on';
    const b = S.status.backend;
    const note = !S.connected() ? 'Needs sharing set up.'
      : S.status.lastSync && b.v < 2 ? 'Needs the backend update first (see AUTO_UPDATES.md).'
      : S.status.lastSync && !b.alerts ? 'Needs alerts set up on the backend (NTFY_TOPIC, see backend/README.md).'
      : '';
    return '<div class="field" style="margin-top:18px"><span class="label">Ping when a dose is OK again</span>' +
      '<p class="hint">One ping to both phones when it is OK to give the next dose, if needed. Day and night. It shows the time, never a dose. It uses the medicines set on the backend.</p>' +
      '<div class="choice">' +
        '<button data-action="med-ping" data-on="off" aria-pressed="' + !on + '">Off</button>' +
        '<button data-action="med-ping" data-on="on" aria-pressed="' + on + '">On</button>' +
      '</div>' + (note ? '<p class="hint">' + esc(note) + '</p>' : '') + '</div>';
  }

  function viewWelcome() {
    return '<section class="card">' +
      '<div class="welcome-face">' + face('awake') + '</div>' +
      '<p class="eyebrow">Hello</p>' +
      '<h1 class="big" style="font-size:34px">The Tiny Overlord is watching.</h1>' +
      '<p class="line">Feeds, nappies, sleep and medicine, for both of you, at any hour.</p>' +
      '<div class="field"><span class="label">Who uses this phone?</span></div>' +
      '<div class="stack">' +
        '<button class="btn secondary" data-action="set-who" data-who="Sam">Sam</button>' +
        '<button class="btn secondary" data-action="set-who" data-who="Beth">Beth</button>' +
        '<div class="field"><label for="who-new">Someone else</label><input type="text" id="who-new" placeholder="Their name"></div>' +
        '<button class="btn quiet" data-action="set-who-new">Continue</button>' +
      '</div></section>';
  }

  // ---------- Drawing ----------

  function render(opts) {
    const now = Date.now();
    applyTheme();
    st = derive(now);
    drawHeader(now);
    autoCloseFeed(now);

    if (opts && opts.headerOnly) return;
    const main = $('#view');
    let html;
    if (!S.settings.who) { html = viewWelcome(); $('#tabs').hidden = true; }
    else {
      $('#tabs').hidden = false;
      html = view === 'today' ? viewToday(now) : view === 'week' ? viewWeek(now) : view === 'settings' ? viewSettings() : viewNow(now);
    }
    if (lastMain !== html) { main.innerHTML = html; lastMain = html; }
    document.querySelectorAll('#tabs button').forEach(b => {
      if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('[data-icon]').forEach(el => { if (!el.innerHTML) el.innerHTML = ICONS[el.dataset.icon]; });
    if (sheetDraw) drawSheet();
  }

  function go(v) {
    view = v;
    if (v === 'today') dayOffset = 0;
    if (v === 'week') weekOffset = 0;
    render();
    window.scrollTo(0, 0);
  }

  // A feed left running for 90 minutes is closed for you, and flagged to check
  function autoCloseFeed(now) {
    const r = st.feedRunning;
    if (!r || !r.overdue || autoClosed.has(r.id)) return;
    autoClosed.add(r.id);
    const end = r.start + O.FEED_AUTO_CLOSE_MIN * MIN;
    const done = O.finishFeed(r, end);
    // After this draw finishes, so we don't redraw in the middle of drawing
    setTimeout(() => S.log({ type: 'feed', ref: r.id, time: r.start, kind: 'breast', sides: done.sides, minutes: done.minutes, check: true, detail: 'auto-closed' }), 0);
  }

  // ---------- Logging with a friendly receipt ----------

  // kind: which warm words to show above the facts (see KIND_WORDS). Leave out for none.
  function logAndTell(partial, message, kind) {
    buzz();
    const twin = twinOf(partial);
    const e = S.log(partial);
    // Did the other parent just log the same thing? Say so, with Undo right there. No extra tap.
    const also = twin ? '. ' + cap(whoName(twin.source)) + ' logged ' + (twin.type === 'nappy' ? 'a nappy' : 'a feed') + ' at ' + clock(twin.t) + ' too' : '';
    toast(message + ' · ' + clock(Date.parse(e.time)) + also, [
      { label: 'Undo', fn: () => { S.log({ type: 'undo', ref: e.id }); toast('Undone'); } },
      { label: 'Change time', fn: () => openEvent(e.id) },
    ], kindWords(kind));
    return e;
  }

  // The same kind of entry, by someone else, within 10 minutes: probably the same nappy or feed
  function twinOf(partial) {
    if (partial.type !== 'nappy' && partial.type !== 'feed') return null;
    const t = partial.time != null ? (typeof partial.time === 'number' ? partial.time : Date.parse(partial.time)) : Date.now();
    const me = S.mySource();
    return O.effectiveEvents(S.allEvents()).filter(e => e.type === partial.type && e.source && e.source !== me &&
      Math.abs(e.t - t) <= 10 * MIN).pop() || null;
  }

  function toast(message, actions, words) {
    const el = $('#toast');
    clearTimeout(toastTimer);
    el.className = 'toast' + (words ? ' kind' : '');
    el.innerHTML = (words ? '<span class="toast-face">' + face('happy') + '</span>' : '') +
      '<span class="msg">' + (words ? '<b>' + esc(words) + '</b>' : '') + esc(message) + '</span>' + (actions || []).map((a, i) => '<button data-toast="' + i + '">' + esc(a.label) + '</button>').join('');
    el.hidden = false;
    el.onclick = ev => {
      const b = ev.target.closest('[data-toast]');
      if (!b) return;
      el.hidden = true;
      actions[Number(b.dataset.toast)].fn();
    };
    toastTimer = setTimeout(() => { el.hidden = true; }, actions && actions.length ? UNDO_MS : 3000);
  }

  // ---------- Bottom sheets ----------

  function openSheet(draw, initialDraft) {
    draft = initialDraft || {};
    sheetDraw = draw;
    $('#sheet-backdrop').hidden = false;
    $('#sheet').hidden = false;
    drawSheet();
    const first = $('#sheet').querySelector('button, input');
    if (first) first.focus({ preventScroll: true });
  }
  function drawSheet() {
    const el = $('#sheet');
    const html = '<div class="grab"></div>' + sheetDraw(Date.now());
    if (lastSheet !== html) { el.innerHTML = html; lastSheet = html; }
  }
  function closeSheet() {
    sheetDraw = null; draft = {}; lastSheet = '';
    $('#sheet').hidden = true;
    $('#sheet-backdrop').hidden = true;
  }

  // "When?" chips shared by several sheets. draft.ago is minutes ago (0 = now)
  function whenChips(options) {
    return '<div class="section"><span class="label">When?</span><div class="choice" style="margin-top:8px">' +
      options.map(m => '<button data-action="draft" data-key="ago" data-value="' + m + '" aria-pressed="' + ((draft.ago || 0) === m) + '">' +
        (m === 0 ? 'Now' : duration(m) + ' ago') + '</button>').join('') +
      '</div></div>';
  }
  const draftTime = () => Date.now() - (draft.ago || 0) * MIN;

  function nappySheet() {
    return '<h2>Log a nappy</h2>' + whenChips([0, 10, 30, 60]) +
      '<div class="section stack">' +
        ['wet', 'dirty', 'both'].map(d => '<button class="btn primary k-nappy" data-action="nappy" data-detail="' + d + '">' + nappyWord(d) + '</button>').join('') +
      '</div>' +
      '<button class="btn quiet" data-action="sheet-close">Cancel</button>';
  }

  function medsSheet(now) {
    const meds = st.meds;
    const rows = meds.map(m => {
      let line, btn;
      if (m.daily) {
        line = m.status === 'done' ? 'Given today at ' + clock(m.last.t) + ' (' + esc(whoName(m.last.source)) + ')' : 'Not given yet today';
        btn = m.status === 'done'
          ? '<button class="btn secondary small" data-action="med-give" data-name="' + esc(m.name) + '" data-force="1">Log another dose</button>'
          : '<button class="btn primary k-meds" data-action="med-give" data-name="' + esc(m.name) + '">Given now</button>';
      } else if (m.status === 'wait') {
        line = '<b>Not yet.</b> OK from ' + esc(when(m.okFrom, now)) + '.';
        const confirming = draft.confirm === m.name;
        btn = confirming
          ? '<button class="btn confirm" data-action="med-give" data-name="' + esc(m.name) + '" data-force="1">Tap again to log it anyway</button>'
          : '<button class="btn wait" data-action="draft" data-key="confirm" data-value="' + esc(m.name) + '">It\'s too soon. Log anyway?</button>';
      } else {
        line = 'OK to give now.';
        btn = '<button class="btn primary k-meds" data-action="med-give" data-name="' + esc(m.name) + '">Given now</button>';
      }
      const last = m.last && !m.daily
        ? '<p class="sub">Last given ' + esc(when(m.last.t, now)) + ' by ' + esc(whoName(m.last.source)) + ' · ' + m.inLast24 + ' in the last 24 hours</p>' : '';
      return '<div class="section"><p class="row-status">' + esc(m.name) + '</p><p class="line">' + line + '</p>' + last + '<div class="stack">' + btn + '</div></div>';
    }).join('');
    return '<h2>Medicine</h2>' + rows +
      '<div class="section"><div class="field"><label for="med-other">Something else</label><input type="text" id="med-other" placeholder="Name of the medicine"></div>' +
      '<div class="stack"><button class="btn secondary small" data-action="med-give-other">Log it</button></div></div>' +
      '<p class="sub" style="margin-top:14px">Always check the dose on the packet. Ask a pharmacist or call 111 if you\'re unsure.</p>' +
      '<button class="btn quiet" data-action="sheet-close">Close</button>';
  }

  function feedAddSheet() {
    const kind = draft.kind || 'breast';
    let body = '';
    if (kind === 'breast') {
      body += '<div class="section"><span class="label">Which side?</span><div class="choice" style="margin-top:8px">' +
        [['left', 'Left'], ['right', 'Right'], ['left-right', 'Left, then Right'], ['right-left', 'Right, then Left']].map(x =>
          '<button data-action="draft" data-key="sides" data-value="' + x[0] + '" aria-pressed="' + ((draft.sides || 'left') === x[0]) + '">' + x[1] + '</button>').join('') +
        '</div></div>';
      body += '<div class="section"><span class="label">How long in total?</span><div class="choice" style="margin-top:8px">' +
        [5, 10, 15, 20, 30, 45].map(m => '<button data-action="draft" data-key="mins" data-value="' + m + '" aria-pressed="' + (!typedMins() && (draft.mins || 15) === m) + '">' + m + ' min</button>').join('') +
        '</div>' + typedField('minsTyped', 'Or type the minutes', 'For example, 25', 'numeric') + '</div>';
    } else {
      body += '<div class="section"><span class="label">How much?</span><div class="choice" style="margin-top:8px">' +
        [30, 60, 90, 120, 150, 180].map(m => '<button data-action="draft" data-key="ml" data-value="' + m + '" aria-pressed="' + (!typedMl() && (draft.ml || 90) === m) + '">' + m + ' ml</button>').join('') +
        '</div>' + typedField('mlTyped', 'Or type the amount in ml', 'For example, 75', 'numeric') + '</div>';
    }
    body += '<div class="section"><span class="label">When did it start?</span><div class="choice" style="margin-top:8px">' +
      [0, 15, 30, 60, 120].map(m => '<button data-action="draft" data-key="ago" data-value="' + m + '" aria-pressed="' + (!draft.atTyped && (draft.ago || 0) === m) + '">' +
        (m === 0 ? (kind === 'breast' ? 'It just finished' : 'Just now') : duration(m) + ' ago') + '</button>').join('') +
      '</div>' + typedField('atTyped', 'Or the exact start time', '', 'time') + '</div>';
    return '<h2>Add a feed</h2>' +
      '<div class="section choice">' +
        '<button data-action="draft" data-key="kind" data-value="breast" aria-pressed="' + (kind === 'breast') + '">' + icon('feed') + ' Breast</button>' +
        '<button data-action="draft" data-key="kind" data-value="bottle" aria-pressed="' + (kind === 'bottle') + '">' + icon('bottle') + ' Bottle</button>' +
      '</div>' + body +
      '<div class="section stack"><button class="btn primary k-feed" data-action="feed-add-save">Add this feed</button>' +
      '<button class="btn quiet" data-action="sheet-close">Cancel</button></div>';
  }

  // A box to type an exact number or time, kept while the sheet redraws
  function typedField(key, label, eg, type) {
    const input = type === 'time'
      ? '<input type="time" id="fd-' + key + '" data-draft="' + key + '" value="' + esc(draft[key] || '') + '">'
      : '<input type="number" inputmode="numeric" min="1" max="500" id="fd-' + key + '" data-draft="' + key + '" placeholder="' + esc(eg) + '" value="' + esc(draft[key] || '') + '">';
    return '<div class="field typed"><label for="fd-' + key + '">' + esc(label) + '</label>' + input + '</div>';
  }
  function typedNumber(v, max) { const n = Math.round(Number(v)); return n >= 1 && n <= max ? n : 0; }
  function typedMins() { return typedNumber(draft.minsTyped, 300); }
  function typedMl() { return typedNumber(draft.mlTyped, 500); }
  function keepTyped() {
    document.querySelectorAll('[data-draft]').forEach(i => { draft[i.dataset.draft] = i.value; });
  }

  function feedEarlierSheet() {
    return '<h2>When did the feed really start?</h2>' +
      '<div class="section stack">' +
      [5, 10, 15, 20, 30].map(m => '<button class="btn secondary small" data-action="feed-earlier-set" data-mins="' + m + '">' + m + ' min earlier</button>').join('') +
      '</div><button class="btn quiet" data-action="sheet-close">Cancel</button>';
  }

  // You write them. No checklist, no ages, nothing to keep up.
  function noteKinds() {
    return [
      { kind: '', label: 'A note', ask: 'What happened?', eg: 'For example: big spit-up after the feed', save: 'Save note' },
      { kind: 'first', label: 'A first time', ask: 'What was the first?', eg: 'For example: first proper smile', save: 'Save this first' },
      { kind: 'day', label: 'Line of the day', ask: 'One line about today', eg: 'For example: fell asleep holding my finger', save: 'Save the line' },
      { kind: 'for', label: 'A line for ' + otherName(), ask: 'A line for ' + otherName(), eg: 'For example: you were brilliant last night', save: 'Leave it for ' + otherName() },
    ];
  }
  function noteSheet() {
    const kinds = noteKinds();
    const k = kinds.find(x => x.kind === (draft.kind || '')) || kinds[0];
    return '<h2>Add a note or a memory</h2>' +
      '<div class="section choice">' + kinds.map(x =>
        '<button data-action="draft" data-key="kind" data-value="' + x.kind + '" aria-pressed="' + (x === k) + '">' + esc(x.label) + '</button>').join('') +
      '</div>' +
      '<div class="field"><label for="note-text">' + esc(k.ask) + '</label><input type="text" id="note-text" placeholder="' + esc(k.eg) + '" value="' + esc(draft.text || '') + '"></div>' +
      (k.kind === 'for' ? '<p class="sub">' + esc(otherName()) + ' sees it at the top of the app for a day.</p>' : '') +
      (k.kind === 'first' || k.kind === 'day' ? '<p class="sub">It goes in your story, which you can print later (Settings).</p>' : '') +
      '<div class="section stack"><button class="btn primary" data-action="note-save">' + esc(k.save) + '</button>' +
      '<button class="btn quiet" data-action="sheet-close">Cancel</button></div>';
  }

  function openEvent(id) {
    openSheet(eventSheet, { id: id });
  }

  function eventSheet(now) {
    const e = O.effectiveEvents(S.allEvents()).find(x => x.id === draft.id);
    if (!e) return '<h2>That entry was removed</h2><button class="btn secondary" data-action="sheet-close">Close</button>';
    const l = eventLine(e) || { text: e.type };
    const shift = [-30, -15, -5, 5, 15];
    let extra = '';
    if (e.type === 'nappy') {
      extra = '<div class="section"><span class="label">What kind?</span><div class="choice" style="margin-top:8px">' +
        ['wet', 'dirty', 'both'].map(d => '<button data-action="event-detail" data-detail="' + d + '" aria-pressed="' + (e.detail === d) + '">' + nappyWord(d) + '</button>').join('') +
        '</div></div>';
    }
    if (e.type === 'feed' && (e.kind || 'breast') === 'breast') {
      extra = '<div class="section"><span class="label">How long in total?</span><div class="choice" style="margin-top:8px">' +
        [5, 10, 15, 20, 30, 45].map(m => '<button data-action="event-mins" data-mins="' + m + '" aria-pressed="' + (O.feedMinutes(e) === m) + '">' + m + ' min</button>').join('') +
        '</div></div>';
    }
    const me = S.mySource();
    const canThank = e.source && e.source !== me && e.source !== 'device' && e.type !== 'note';
    const saidThanks = (thanksByRef().get(e.id) || []).some(t => t.source === me);
    const thanks = canThank
      ? '<div class="stack">' + (saidThanks
          ? '<p class="line">' + icon('smile') + 'You said thanks.</p>'
          : '<button class="btn secondary small" data-action="thanks">' + icon('smile') + 'Say thanks to ' + esc(whoName(e.source)) + '</button>') + '</div>'
      : '';
    return '<h2>' + esc(l.text) + '</h2>' +
      '<p class="line">' + esc(when(e.t, now)) + (e.source ? ' · by ' + esc(whoName(e.source)) : '') + '</p>' + thanks +
      '<div class="section"><span class="label">Move the time</span><div class="choice" style="margin-top:8px">' +
        shift.map(m => '<button data-action="event-shift" data-mins="' + m + '">' + (m < 0 ? m + ' min' : '+' + m + ' min') + '</button>').join('') +
      '</div></div>' +
      '<div class="section field"><label for="event-time">Or set the time</label>' +
        '<input type="time" id="event-time" value="' + clock(e.t) + '"></div>' +
      '<div class="stack"><button class="btn secondary small" data-action="event-time-save">Save this time</button></div>' +
      extra +
      '<div class="section stack">' +
        (draft.removing
          ? '<button class="btn confirm" data-action="event-remove">Tap again to remove it</button>'
          : '<button class="btn wait" data-action="draft" data-key="removing" data-value="1">Remove this entry</button>') +
        '<button class="btn quiet" data-action="sheet-close">Done</button>' +
      '</div>';
  }

  function editEvent(id, patch, message) {
    S.log({ type: 'edit', ref: id, patch: patch });
    buzz();
    toast(message || 'Changed');
  }

  // ---------- Example week (demo mode) ----------

  function seedExample() {
    const now = Date.now();
    const list = [];
    const src = ['app-sam', 'app-beth', 'device'];
    let seed = 7;
    const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

    // Seven days of feeds every 2–4 hours, nappies after most feeds, sleep in between.
    // Night gaps slowly get longer through the week, like a real baby's might.
    let t = O.londonDayStart(now) - 6 * DAY + 30 * MIN;
    let side = 'left';
    let i = 0;
    while (t < now - 45 * MIN) {
      const daysAgo = Math.floor((now - t) / DAY);
      const bottle = r() < 0.1;
      const mins = 12 + Math.round(r() * 14);
      if (bottle) {
        list.push({ type: 'feed', time: t, kind: 'bottle', ml: 60 + 30 * Math.floor(r() * 3), minutes: 15, source: src[i % 3] });
      } else {
        const first = Math.round(mins * 0.6);
        const sides = r() < 0.5 ? [{ side: side, minutes: first }, { side: O.opposite(side), minutes: mins - first }] : [{ side: side, minutes: mins }];
        list.push({ type: 'feed', time: t, kind: 'breast', sides: sides, minutes: mins, source: src[i % 3] });
        side = O.opposite(side);
      }
      const fed = t + (mins + 5) * MIN;
      if (r() < 0.85) list.push({ type: 'nappy', time: fed, detail: r() < 0.6 ? 'wet' : r() < 0.5 ? 'dirty' : 'both', source: src[(i + 1) % 3] });
      const hour = O.londonHour(t);
      const night = hour >= 21 || hour < 6;
      const gap = (night ? 165 + (6 - daysAgo) * 12 : 130) + Math.round(r() * 50);
      const sleepFrom = fed + 10 * MIN;
      const sleepTo = t + (gap - 12) * MIN;
      if (sleepTo - sleepFrom > 25 * MIN && sleepTo < now) {
        list.push({ type: 'asleep', time: sleepFrom, source: src[(i + 2) % 3] });
        list.push({ type: 'awake', time: sleepTo, source: src[i % 3] });
      }
      t += gap * MIN;
      i++;
    }
    for (let d = 0; d < 7; d++) {
      const at = O.londonDayStart(now - d * DAY) + 8 * HOUR + 15 * MIN;
      if (at < now) list.push({ type: 'meds', time: at, name: 'Vitamin D', source: 'app-sam' });
    }
    const jabs = O.londonDayStart(now - 2 * DAY);
    list.push({ type: 'note', time: jabs + 10 * HOUR, note: 'Eight-week jabs today. A bit unsettled after.', source: 'app-beth' });
    list.push({ type: 'meds', time: jabs + 13 * HOUR, name: 'Calpol', source: 'app-beth' });
    list.push({ type: 'meds', time: jabs + 18 * HOUR, name: 'Calpol', source: 'app-sam' });
    list.push({ type: 'note', time: now - 5 * HOUR, note: 'Big spit-up after the feed, seemed fine after', source: 'app-beth' });
    list.forEach(e => { e.example = true; });
    S.log(list);
    S.setSettings({ lastSeen: now - 6 * HOUR });
    handoverSince = now - 6 * HOUR;
  }

  // ---------- Handling taps ----------

  const actions = {
    'go': b => go(b.dataset.view),
    // The pill in the top corner: check for the other phone's entries right now
    'sync-now': async () => {
      if (!S.connected()) return go('settings');
      toast('Checking…');
      await S.sync({ full: true });
      const st8 = S.status;
      if (st8.fault) toast('Not sharing: entries from this phone are not coming back. They are safe here. See Settings.');
      else if (st8.error || !st8.online) toast('Could not check just now. Everything is saved on this phone.');
      else { const other = otherSeenText(); toast('Up to date' + (other ? '. ' + other : '')); }
    },
    'track': b => {
      const k = b.dataset.kind;
      const off = hiddenKinds().filter(x => x !== k);
      const turningOff = tracking(k);
      if (turningOff) off.push(k);
      const name = TRACK.find(x => x[0] === k)[1];
      setShared('hidden', off.join(','), turningOff ? name + ' off. Turn it on again any time.' : name + ' on');
    },
    'med-ping': b => setShared('medPing', b.dataset.on, b.dataset.on === 'on' ? 'Medicine ping on' : 'Medicine ping off'),
    'story': async () => {
      toast('Gathering your story…');
      let all;
      try { all = await S.fetchEverything(); } catch (e) { toast('Could not reach the backend just now. Try again in a minute.'); return; }
      printHtml(printStory(all));
    },
    'download': async () => {
      toast('Getting everything…');
      let all;
      try { all = await S.fetchEverything(); } catch (e) { toast('Could not reach the backend just now. Try again in a minute.'); return; }
      downloadCsv(all);
      S.setSettings({ lastDownload: Date.now() });
      toast('Saved ' + all.length + ' entries. Keep the file somewhere safe.');
    },
    'sheet-close': () => closeSheet(),
    'handover-done': () => { handoverSince = 0; handoverShowing = false; S.setSettings({ lastSeen: Date.now() }); },

    'feed-start': b => logAndTell({ type: 'feed_start', side: b.dataset.side }, 'Feed started on ' + sideName(b.dataset.side), 'feed_start'),
    'feed-switch': () => {
      const side = O.opposite(st.feedRunning.side);
      logAndTell({ type: 'feed_switch', side: side }, 'Switched to ' + sideName(side));
    },
    'feed-finish': () => {
      const r = st.feedRunning;
      if (!r) return;
      const done = O.finishFeed(r, Date.now());
      const e = S.log({ type: 'feed', ref: r.id, time: r.start, kind: 'breast', sides: done.sides, minutes: done.minutes });
      buzz();
      toast('Feed logged: ' + duration(done.minutes) + '. Next: ' + sideName(O.opposite(done.sides[0].side)), [
        { label: 'Undo', fn: () => { S.log({ type: 'undo', ref: e.id }); toast('Feed is running again'); } },
      ], kindWords('feed'));
    },
    'feed-cancel': () => {
      const r = st.feedRunning;
      if (!r) return;
      S.log({ type: 'undo', ref: r.id });
      buzz();
      toast('Feed removed', [{ label: 'Bring it back', fn: () => { /* undo the undo */
        const last = S.allEvents().filter(e => e.type === 'undo' && e.ref === r.id).pop();
        if (last) S.log({ type: 'undo', ref: last.id });
      } }]);
    },
    'feed-earlier': () => openSheet(feedEarlierSheet),
    'feed-earlier-set': b => {
      const r = st.feedRunning;
      if (!r) return closeSheet();
      editEvent(r.id, { time: new Date(r.start - Number(b.dataset.mins) * MIN).toISOString() }, 'Start time moved');
      closeSheet();
    },
    'feed-add': b => openSheet(feedAddSheet, { kind: b.dataset.kind || 'breast', sides: st.nextSide, mins: 15, ml: 90, ago: 0 }),
    'feed-add-save': () => {
      keepTyped();
      const now = Date.now();
      const mins = typedMins() || draft.mins || 15;
      let start = now - (draft.ago || 0) * MIN - (draft.kind === 'breast' && !draft.ago ? mins * MIN : 0);
      if (/^\d\d:\d\d$/.test(draft.atTyped || '')) {
        start = londonTimeOn(now, draft.atTyped);
        if (start > now + MIN) start -= DAY;   // a time later than now means yesterday
      }
      let e;
      if (draft.kind === 'bottle') {
        e = { type: 'feed', time: start, kind: 'bottle', ml: typedMl() || draft.ml || 90 };
      } else {
        const order = String(draft.sides || 'left').split('-');
        const each = Math.round(mins / order.length);
        e = { type: 'feed', time: start, kind: 'breast', minutes: mins, sides: order.map((s, i) => ({ side: s, minutes: i === order.length - 1 ? mins - each * (order.length - 1) : each })) };
      }
      closeSheet();
      logAndTell(e, e.kind === 'bottle' ? 'Bottle feed added' : 'Feed added', 'feed');
    },
    'fix-feed': b => {
      const f = st.lastFeed;
      if (!f) return;
      const m = Number(b.dataset.mins);
      const side = (f.sides && f.sides[0] && f.sides[0].side) || 'left';
      editEvent(f.id, { minutes: m, sides: [{ side: side, minutes: m }], check: false }, 'Thanks, feed set to ' + m + ' min');
    },

    'nappy-open': () => openSheet(nappySheet, { ago: 0 }),
    'nappy': b => {
      const time = draftTime();
      closeSheet();
      logAndTell({ type: 'nappy', detail: b.dataset.detail, time: time }, nappyWord(b.dataset.detail) + ' nappy', 'nappy');
    },

    'sleep': b => logAndTell({ type: b.dataset.type }, b.dataset.type === 'asleep' ? 'Asleep' : 'Awake', b.dataset.type),

    'meds-open': () => openSheet(medsSheet, {}),
    'med-give': b => {
      const name = b.dataset.name;
      closeSheet();
      // No cheerful words for a dose logged sooner than the packet says
      logAndTell({ type: 'meds', name: name }, name + ' given', b.dataset.force ? '' : 'meds');
    },
    'med-give-other': () => {
      const name = ($('#med-other').value || '').trim();
      if (!name) { $('#med-other').focus(); return; }
      closeSheet();
      logAndTell({ type: 'meds', name: name }, name + ' given', 'meds');
    },

    'note-open': () => openSheet(noteSheet),
    'note-save': () => {
      const text = ($('#note-text').value || '').trim();
      if (!text) { $('#note-text').focus(); return; }
      const kind = draft.kind || '';
      closeSheet();
      if (!kind) return logAndTell({ type: 'note', note: text }, 'Note saved');
      if (kind === 'for') return logAndTell({ type: 'note', kind: 'for', name: otherName(), note: text }, 'Left for ' + otherName());
      logAndTell({ type: 'note', kind: kind, note: text }, kind === 'first' ? 'First time saved' : 'Line of the day saved');
    },

    'event-open': b => openEvent(b.dataset.id),
    'thanks': () => {
      const e = O.effectiveEvents(S.allEvents()).find(x => x.id === draft.id);
      if (!e) return;
      buzz();
      S.log({ type: 'note', kind: 'thanks', ref: e.id });
      toast('Thanks sent to ' + whoName(e.source));
    },
    'event-shift': b => {
      const e = O.effectiveEvents(S.allEvents()).find(x => x.id === draft.id);
      if (!e) return;
      const t = Math.min(Date.now(), e.t + Number(b.dataset.mins) * MIN);
      editEvent(e.id, { time: new Date(t).toISOString() }, 'Moved to ' + clock(t));
    },
    'event-time-save': () => {
      const e = O.effectiveEvents(S.allEvents()).find(x => x.id === draft.id);
      const v = $('#event-time').value;
      if (!e || !v) return;
      let t = londonTimeOn(e.t, v);
      if (t > Date.now()) t -= DAY;   // e.g. 23:50 typed just after midnight
      editEvent(e.id, { time: new Date(t).toISOString() }, 'Moved to ' + clock(t));
    },
    'event-detail': b => editEvent(draft.id, { detail: b.dataset.detail }, 'Changed to ' + nappyWord(b.dataset.detail).toLowerCase()),
    'event-mins': b => {
      const e = O.effectiveEvents(S.allEvents()).find(x => x.id === draft.id);
      if (!e) return;
      const m = Number(b.dataset.mins);
      const sides = e.sides || [];
      const total = O.feedMinutes(e) || 1;
      const scaled = sides.map(s => ({ side: s.side, minutes: Math.round(s.minutes * m / total) }));
      if (scaled.length) scaled[scaled.length - 1].minutes = m - scaled.slice(0, -1).reduce((a, s) => a + s.minutes, 0);
      editEvent(e.id, { minutes: m, sides: scaled, check: false }, 'Feed set to ' + m + ' min');
    },
    'event-remove': () => {
      const id = draft.id;
      S.log({ type: 'undo', ref: id });
      closeSheet();
      buzz();
      toast('Removed', [{ label: 'Bring it back', fn: () => {
        const last = S.allEvents().filter(e => e.type === 'undo' && e.ref === id).pop();
        if (last) S.log({ type: 'undo', ref: last.id });
      } }]);
    },

    'draft': b => {
      const typed = $('#note-text');
      if (typed) draft.text = typed.value;
      keepTyped();
      const v = b.dataset.value;
      draft[b.dataset.key] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
      // Tapping a choice replaces what was typed for the same question
      const clears = { mins: 'minsTyped', ml: 'mlTyped', ago: 'atTyped' }[b.dataset.key];
      if (clears) draft[clears] = '';
      drawSheet();
    },

    'day': b => { dayOffset = Math.max(0, dayOffset + Number(b.dataset.step)); render(); },
    'week': b => { weekOffset = Math.max(0, weekOffset + Number(b.dataset.step)); render(); },
    'print-days': b => {
      const v = b.dataset.days;
      printDays = /^\d+$/.test(v) ? Number(v) : v;
      if (printDays === 'pick' && !printPick) printPick = { from: ymd(Date.now() - 13 * DAY), to: ymd(Date.now()) };
      render();
    },
    'print': () => printNow(),

    'set-who': b => S.setSettings({ who: b.dataset.who }),
    'set-who-new': () => {
      const v = ($('#who-new').value || '').trim();
      if (v) S.setSettings({ who: v }); else $('#who-new').focus();
    },
    'set-who-other': () => S.setSettings({ who: 'Someone' }),
    'set-theme': b => S.setSettings({ theme: b.dataset.theme }),
    'med-kind': b => {
      const meds = (S.settings.meds || []).slice();
      const m = Object.assign({}, meds[b.dataset.i]);
      if (b.dataset.kind === 'daily') { m.daily = true; delete m.gapHours; delete m.maxPer24; }
      else { m.daily = false; m.gapHours = m.gapHours || 4; m.maxPer24 = m.maxPer24 || 4; }
      meds[b.dataset.i] = m;
      S.setSettings({ meds: meds });
    },
    'med-add': () => S.setSettings({ meds: (S.settings.meds || []).concat([{ name: 'New medicine', gapHours: 4, maxPer24: 4 }]) }),
    'med-remove': b => {
      const meds = (S.settings.meds || []).slice();
      meds.splice(Number(b.dataset.i), 1);
      S.setSettings({ meds: meds });
    },
    'screen-up': b => {
      const pages = st.devicePages.slice();
      const i = Number(b.dataset.i);
      if (i < 1) return;
      [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]];
      setDeviceScreens(pages);
    },
    'screen-remove': b => {
      const pages = st.devicePages.slice();
      if (pages.length < 2) return;
      pages.splice(Number(b.dataset.i), 1);
      setDeviceScreens(pages);
    },
    'screen-add': b => setDeviceScreens(st.devicePages.concat([b.dataset.page])),
    'connect': () => {
      const fromLink = S.readSetupLink($('#setup-paste').value);
      const patch = fromLink || { apiUrl: ($('#api-url').value || '').trim(), token: ($('#api-token').value || '').trim() };
      if (!/^(https:\/\/|http:\/\/localhost[:/])/.test(patch.apiUrl || '') || !patch.token) { toast('Please paste the setup link, or both the address and the key'); return; }
      S.setSettings(patch);
      toast('Connected. Fetching everything…');
    },
    'disconnect': () => { S.setSettings({ apiUrl: '', token: '' }); S.clearLocal(); toast('This phone is no longer sharing'); },
    'copy-setup': async () => {
      const link = S.setupLink();
      try { await navigator.clipboard.writeText(link); toast('Link copied. Send it to the other phone.'); }
      catch (e) { window.prompt('Copy this link', link); }
    },
    'seed': () => { seedExample(); go('now'); toast('Example week added'); },
    'clear': () => {
      if (!window.confirm('Clear everything saved on this phone? Anything already shared stays on the backend.')) return;
      S.clearLocal();
      toast('Cleared');
    },
  };

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-action]');
    if (!b || b.disabled) return;
    const fn = actions[b.dataset.action];
    if (fn) { ev.preventDefault(); fn(b); }
  });

  // Typing an exact number or time: remember it, and the choice buttons for that question let go
  document.addEventListener('input', ev => {
    const el = ev.target;
    if (!el.dataset || !el.dataset.draft) return;
    draft[el.dataset.draft] = el.value;
    const key = { minsTyped: 'mins', mlTyped: 'ml', atTyped: 'ago' }[el.dataset.draft];
    if (key && el.value) document.querySelectorAll('[data-action="draft"][data-key="' + key + '"]').forEach(x => x.setAttribute('aria-pressed', 'false'));
  });

  // Settings text fields save when you leave them
  document.addEventListener('change', ev => {
    const el = ev.target;
    if (el.dataset.setting) {
      const v = el.value.trim();
      if (el.dataset.setting === 'who' && !v) return;
      S.setSettings({ [el.dataset.setting]: v });
    }
    if (el.dataset.print) {
      printPick = Object.assign({}, printPick, { [el.dataset.print]: el.value });
      render();
    }
    if (el.dataset.medField) {
      const i = Number(el.closest('[data-med]').dataset.med);
      const meds = (S.settings.meds || []).slice();
      const m = Object.assign({}, meds[i]);
      m[el.dataset.medField] = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim();
      meds[i] = m;
      S.setSettings({ meds: meds });
    }
  });

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && sheetDraw) closeSheet();
    if (ev.key === 'Enter' && ev.target.id === 'who-new') actions['set-who-new']();
    if (ev.key === 'Enter' && ev.target.id === 'note-text') actions['note-save']();
  });
  $('#sheet-backdrop').addEventListener('click', closeSheet);

  // Remember when this phone was last looked at, for "while you were away"
  document.addEventListener('visibilitychange', () => {
    // While the "while you were away" card is up, keep its start time until "Got it"
    if (handoverShowing) return;
    if (document.visibilityState === 'hidden') S.setSettings({ lastSeen: Date.now() });
    else { handoverSince = S.settings.lastSeen || 0; render(); }
  });

  // Redraw when data changes; on Settings, only the header (so typing isn't interrupted)
  S.subscribe(() => render(view === 'settings' && document.activeElement && document.activeElement.matches('input') ? { headerOnly: true } : undefined));

  // Keep times fresh
  setInterval(() => {
    const typing = document.activeElement && document.activeElement.matches('input');
    render(view === 'settings' || typing ? { headerOnly: true } : undefined);
  }, 15000);

  // Setup link opened directly: #setup=…
  const fromHash = S.readSetupLink(location.hash);
  if (fromHash) {
    S.setSettings(fromHash);
    history.replaceState(null, '', location.pathname);
  }

  if (!handoverSince) S.setSettings({ lastSeen: Date.now() });
  render();
  S.startPolling();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
