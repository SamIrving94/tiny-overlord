/* =====================================================================
   The Tiny Overlord — screens
   Each function returns what a screen looks like right now. Nothing here changes anything.
   One rule for buttons: raised ones log something, flat ones don't.
   ===================================================================== */
(function () {
  'use strict';

  const O = window.Overlord, S = window.Store, W = window.Words;
  const { MIN, HOUR, DAY, esc, cap, icon, face, clock, when, ago, duration, plural, sideName, nappyWord, feedText } = W;

  // ---------- What's true now, worked out once per change ----------

  let memo = {};
  const kept = (name, key, fn) => (memo[name] && memo[name].key === key ? memo[name].value : (memo[name] = { key: key, value: fn() }).value);
  const evs = () => kept('evs', S.version, () => O.effectiveEvents(S.allEvents()));
  const labelled = kind => evs().filter(e => e.type === 'note' && e.kind === kind);

  // A setting shared by both phones (the newest one wins)
  const sharedEvent = name => labelled('setting').filter(e => e.name === name).pop();
  const shared = (name, fallback) => { const e = sharedEvent(name); return e ? e.detail : fallback; };
  const hiddenKinds = () => String(shared('hidden', '') || '').split(',').filter(Boolean);
  const tracking = kind => hiddenKinds().indexOf(kind) < 0;

  // The medicines and their limits. Once anyone changes them they are shared, because two
  // phones that disagree about "not before 14:20" are worse than none.
  const tidyMed = m => {
    if (!m || typeof m.name !== 'string' || !m.name.trim()) return null;
    const name = m.name.trim().slice(0, 40);
    return m.daily ? { name: name, daily: true } : { name: name, daily: false, gapHours: Number(m.gapHours) || 0, maxPer24: Number(m.maxPer24) || 0 };
  };
  function medicines() {
    return kept('meds', S.version + JSON.stringify(S.settings.meds), () => {
      const e = sharedEvent('meds');
      if (e) { try { const l = JSON.parse(e.note); if (Array.isArray(l)) return l.map(tidyMed).filter(Boolean); } catch (err) { /* not a list: use this phone's own */ } }
      return (S.settings.meds || []).map(tidyMed).filter(Boolean);
    });
  }

  const state = now => kept('state', S.version + ':' + Math.floor(now / MIN) + JSON.stringify(medicines()), () => O.deriveState(S.allEvents(), { now: now, meds: medicines() }));
  const dayInfo = (key, end, days, now) => kept('days' + days, [S.version, key, Math.floor(now / MIN)].join(), () => reallyLogged(O.daySummaries(S.allEvents(), { now: now, end: end, days: days })));
  // Changing a setting or saying thanks doesn't make it a day with something logged
  const reallyLogged = days => days.map(d => Object.assign(d, { logged: !!(d.feeds || d.nappies || d.sleepBlocks.length || d.meds.length || d.notes.length || d.feedBlocks.length) }));

  const baby = () => S.settings.babyName || '';
  const babyOr = other => baby() || other;
  const firstName = other => baby().split(/\s+/)[0] || other;

  // Names a source can't spell ("José", "👑") are shared in full as a setting
  const spelled = () => kept('names', S.version, () => { const m = {}; labelled('setting').forEach(e => { if (/^name:/.test(e.name || '')) m[e.name.slice(5)] = e.detail; }); return m; });
  function whoName(source) {
    if (!source) return '';
    if (source === S.mySource()) return 'you';
    if (source === 'device') return 'the Overlord';
    const s = source.replace(/^(app|widget)-/, '');
    if ('app-' + s === S.mySource()) return 'you';
    return spelled()['app-' + s] || cap(s);
  }
  // The other parent's name: from their entries, else the other of Sam and Beth
  function otherName() {
    const theirs = S.allEvents().filter(e => /^app-/.test(e.source || '') && e.source !== S.mySource()).pop();
    if (theirs) return whoName(theirs.source);
    return S.settings.who === 'Sam' ? 'Beth' : S.settings.who === 'Beth' ? 'Sam' : 'your partner';
  }
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  // ---------- Small shared pieces ----------

  const btn = (cls, action, label, data) => '<button class="' + cls + '" data-action="' + action + '"' +
    Object.keys(data || {}).map(k => ' ' + (/^aria/.test(k) ? k : 'data-' + k) + '="' + esc(data[k]) + '"').join('') + '>' + label + '</button>';

  // A row that opens another page
  const navRow = (to, ic, title, value, extra) => '<button class="nav-row' + (extra || '') + '" data-action="go" data-to="' + to + '">' + icon(ic) +
    '<span class="nav-words"><b>' + esc(title) + '</b>' + (value ? '<span>' + esc(value) + '</span>' : '') + '</span><span class="chev">' + icon('right') + '</span></button>';

  const alertBox = html => '<div class="alert">' + icon('warn') + '<span>' + html + '</span></div>';

  // ---------- The day ribbon: sleep as bars, feeds as ticks, nappies as dots ----------

  const pct = (x, total) => (Math.max(0, Math.min(1, x / total)) * 100).toFixed(2) + '%';
  function ribbon(from, to, now, opts) {
    opts = opts || {};
    const len = to - from, list = evs(), at = t => pct(t - from, len);
    let bars = '', dots = '', feeds = 0, nappies = 0, asleepFor = 0;
    if (tracking('sleep')) W.sleeps(list, now).forEach(s => {
      const a = Math.max(s.from, from), b = Math.min(s.to, to);
      if (b <= a) return;
      asleepFor += (b - a) / MIN;
      bars += '<i class="r-sleep' + (s.open && b === s.to ? ' open' : '') + '" style="left:' + at(a) + ';width:' + pct(b - a, len) + '"></i>';
    });
    list.forEach(e => {
      if (e.t < from || e.t > to || e.t > now) return;
      if (e.type === 'feed' && tracking('feed')) { feeds++; bars += '<i class="r-feed' + (e.kind === 'bottle' ? ' bottle' : '') + '" style="left:' + at(e.t) + ';width:' + pct(O.feedMinutes(e) * MIN, len) + '"></i>'; }
      if (e.type === 'nappy' && tracking('nappy')) { nappies++; dots += '<i class="r-nappy" style="left:' + at(e.t) + '"></i>'; }
    });
    const r = state(now).feedRunning;
    if (r && r.start < to) bars += '<i class="r-feed" style="left:' + at(Math.max(r.start, from)) + ';width:' + pct(now - r.start, len) + '"></i>';
    let marks = '';
    if (opts.times) {
      // Every 6 hours on the clock
      for (let d = O.londonDayStart(from); d < to; d = W.addDays(d, 1)) [0, 6, 12, 18].forEach(h => {
        const t = W.londonTimeOn(d + 12 * HOUR, String(h).padStart(2, '0') + ':00');
        const p = (t - from) / len;
        if (p >= 0 && p < (opts.nowMark ? 0.8 : 0.93)) marks += '<span style="left:' + pct(t - from, len) + '">' + String(h).padStart(2, '0') + ':00</span>';
      });
      if (opts.nowMark) marks += '<span class="end">now</span>';
    }
    const words = [plural(feeds, 'feed'), plural(nappies, 'nappy', 'nappies'), asleepFor ? duration(asleepFor) + ' asleep' : ''].filter(Boolean).join(', ');
    return '<div class="ribbon" role="img" aria-label="' + esc((opts.name || 'This day') + ': ' + words) + '"><div class="r-track">' + bars +
      (now > from && now < to ? '<i class="r-ahead" style="left:' + at(now) + '"></i>' : '') + '</div><div class="r-dots">' + dots + '</div>' +
      (marks ? '<div class="r-times" aria-hidden="true">' + marks + '</div>' : '') + '</div>';
  }

  // ---------- The little sharing pill ----------

  function syncPill(now) {
    const s = S.status, q = S.queueLength;
    const since = s.lastSync ? (now - s.lastSync) / MIN : Infinity;
    let cls = 'ok', text = 'Up to date';
    if (s.unsaved) { cls = 'bad'; text = 'Not saving'; }
    else if (!S.connected()) { cls = 'alone'; text = 'This phone only'; }
    else if (s.fault || S.refused.length) { cls = 'bad'; text = 'Not sharing'; }
    else if (!s.online) { cls = 'wait'; text = q ? 'Offline, ' + q + ' to send' : 'Offline'; }
    else if (q) { cls = 'wait'; text = q + ' to send'; }
    else if (s.error) { cls = 'wait'; text = 'Can’t connect'; }
    else if (!s.lastSync) { cls = 'wait'; text = 'Checking…'; }
    else if (since >= 2) { cls = 'wait'; text = 'Checked ' + duration(since) + ' ago'; }
    return '<button class="sync ' + cls + '" data-k="sync" data-action="sync-now" aria-label="' + esc(text + (S.connected() ? '. Check now' : '. Set up sharing')) + '"><span class="dot"></span><span>' + esc(text) + '</span></button>';
  }

  // ---------- Now ----------

  function mood(st, now) {
    if (st.feedRunning) return 'feeding';
    if (st.sleep.asleep && tracking('sleep')) return 'asleep';
    return 'awake';
  }

  function viewNow(now) {
    const st = state(now), m = mood(st, now);
    const h = O.londonHour(now);
    const hi = (h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 18 ? 'Good afternoon' : h >= 18 && h < 22 ? 'Good evening' : 'Hello') + ', ' + S.settings.who;
    const since = st.sleep.since, mins = since ? (now - since) / MIN : 0;
    let small, big;
    if (m === 'feeding') { small = firstName('Baby') + ' is'; big = 'Feeding'; }
    else if (m === 'asleep') { small = 'Asleep for'; big = duration(mins); }
    // Awake for half a day means sleep just isn't being logged: don't pretend to know
    else if (since && mins < 12 * 60 && tracking('sleep')) { small = 'Awake for'; big = duration(mins); }
    else { small = firstName('The Overlord'); big = 'is watching'; }
    const age = W.ageText(S.settings.birthDate, now), look = app.happy && m === 'awake' ? 'happy' : m;

    const stage = '<header class="stage" data-k="stage">' +
      '<div class="stage-top"><span class="who-is">' + esc([baby() || 'The Tiny Overlord', age].filter(Boolean).join(' · ')) + '</span>' + syncPill(now) + '</div>' +
      '<div class="stage-mid"><div class="stage-words"><p>' + esc(hi) + '</p><h1><span>' + esc(small) + '</span> <b>' + esc(big) + '</b></h1></div>' +
      '<div class="stage-face" data-k="face-' + look + '">' + face(look) + '</div></div>' +
      '<button class="stage-day" data-action="go" data-to="today"><span class="sr">See today.</span>' + ribbon(now - DAY, now, now, { times: true, nowMark: true, name: 'Last 24 hours' }) + '</button></header>';

    return { mood: m, html: stage + '<div class="now-body" data-k="body">' + trouble() + twoDoses(now) + warmLines(now) + handoverCard(now) +
      (tracking('feed') ? (st.feedRunning ? runningCard(st, now) : feedCard(st, now)) : '') +
      '<div class="rows" data-k="rows">' + (tracking('nappy') ? nappyRow(st, now) : '') + (tracking('sleep') ? sleepRow(st, now) : '') + (tracking('meds') ? medsRow(st, now) : '') + '</div></div>' };
  }

  // Things that put entries at risk are said on the main screen, not hidden in Settings
  function trouble() {
    if (S.status.unsaved) return alertBox('<b>This phone can’t save.</b> Its storage is full or blocked. Entries will be lost when you close the app. Free up some space, then tap ' + '<button class="link" data-action="save-again">Try again</button>');
    if (S.refused.length) return alertBox('<b>' + plural(S.refused.length, 'entry was', 'entries were') + ' not accepted by the sheet.</b> Safe on this phone, but not shared. <button class="link" data-action="go" data-to="settings/sharing">See sharing</button>');
    return '';
  }

  // Both parents gave the same medicine without knowing (one phone was offline, say). Nobody
  // gets to miss that. It stays until someone taps "Seen".
  function twoDoses(now) {
    const doses = evs().filter(e => e.type === 'meds' && now - e.t < DAY && e.t <= now);
    for (let i = doses.length - 1; i > 0; i--) {
      const b = doses[i], m = medicines().find(x => sameName(x.name, b.name));
      if (m && m.daily) continue;
      const gap = (m && m.gapHours) || 4;
      const a = doses.slice(0, i).filter(x => sameName(x.name, b.name) && b.t - x.t < gap * HOUR && x.source !== b.source).pop();
      if (!a || app.seenDoses.indexOf(b.id) >= 0) continue;
      return '<div class="alert" data-k="doses">' + icon('warn') + '<div><p><b>' + esc(b.name) + ' was logged twice, close together.</b> ' + esc(cap(when(a.t, now)) + ' by ' + whoName(a.source) + ', then ' + when(b.t, now) + ' by ' + whoName(b.source)) + '. If both were really given, ask a pharmacist or call 111.</p>' +
        '<div class="pair">' + btn('btn flat', 'event-open', 'Fix the log', { id: b.id }) + btn('btn flat', 'doses-seen', 'Seen', { id: b.id }) + '</div></div></div>';
    }
    return '';
  }

  // Would a dose at time t be too soon after, or before, another? Also used when logging one late.
  // Returns { last, near, count, soon, okFrom }.
  function doseCheck(name, t, now) {
    const m = medicines().find(x => sameName(x.name, name)), mine = evs().filter(e => e.type === 'meds' && sameName(e.name, name) && e.t <= now + MIN);
    const out = { last: mine.filter(e => e.t <= t).pop() || mine[mine.length - 1] || null, near: null, count: mine.filter(e => e.t > t - DAY && e.t <= t).length, soon: false, okFrom: 0 };
    if (m && m.daily) { out.near = mine.find(e => W.ymd(e.t) === W.ymd(t)) || null; out.soon = !!out.near; return out; }
    // Not on the list, so the app doesn't know its gap: any other dose that day is worth a second look
    const gap = m ? m.gapHours * HOUR : DAY;
    out.near = mine.filter(e => Math.abs(e.t - t) < gap).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0] || null;
    if (m && m.gapHours && out.near && out.near.t <= t) out.okFrom = out.near.t + gap;
    // Most in 24 hours: count every 24-hour stretch this dose would be part of
    const max = m && m.maxPer24;
    if (max) {
      const times = mine.map(e => e.t).concat(t).sort((a, b) => a - b);
      if (times.some(s => s <= t && t < s + DAY && times.filter(x => x >= s && x < s + DAY).length > max)) {
        out.over = true;
        const recent = mine.filter(e => e.t > t - DAY && e.t <= t);
        if (recent.length >= max) out.okFrom = Math.max(out.okFrom, recent[recent.length - max].t + DAY);
      }
    }
    out.soon = !!(out.near || out.over);
    return out;
  }
  // Medicines given in the last week that aren't on the list
  const unlisted = now => { const names = []; evs().forEach(e => { if (e.type === 'meds' && e.name && now - e.t < 7 * DAY && !medicines().some(m => sameName(m.name, e.name)) && !names.some(n => sameName(n, e.name))) names.push(e.name); }); return names; };

  // Lines from each other, thanks, and the odd kind word about the baby's age
  function warmLines(now) {
    const me = S.mySource(), out = [];
    const forMe = labelled('for').filter(e => e.source !== me && sameName(e.name, S.settings.who) && now - e.t < DAY).pop();
    if (forMe) out.push(['heart', whoName(forMe.source) + ': ' + forMe.note]);
    const byId = kept('byId', S.version, () => new Map(evs().map(e => [e.id, e])));
    const thanks = labelled('thanks').filter(e => e.source !== me && now - e.t < 12 * HOUR && byId.has(e.ref) && byId.get(e.ref).source === me).pop();
    if (thanks) {
      const t = byId.get(thanks.ref);
      const what = { feed: 'feed', nappy: 'nappy', asleep: 'settling', awake: 'early start', meds: 'medicine' }[t.type] || 'entry';
      out.push(['heart', whoName(thanks.source) + ' says thanks for the ' + clock(t.t) + ' ' + what + '.']);
    }
    const age = W.ageLine(S.settings.birthDate, baby(), now);
    if (age) out.push(['star', age]);
    return out.map((x, i) => '<p class="warm" data-k="warm' + i + '">' + icon(x[0]) + '<span>' + esc(x[1]) + '</span></p>').join('');
  }

  // "While you were away": what someone else logged since this phone was last looked at
  const away = { since: 0, open: false, showing: false };
  function handoverCard(now) {
    away.showing = false;
    if (!away.since || now - away.since < 45 * MIN) return '';
    if (!evs().some(e => e.t > away.since && e.t <= now && e.source !== S.mySource() && !(e.type === 'note' && e.kind && !O.isStoryNote(e)) && e.type !== 'device_pages')) return '';
    const sum = O.summarySince(S.allEvents(), away.since, { now });
    const n = sum.nappies;
    const short = [sum.feeds.length ? plural(sum.feeds.length, 'feed') : '', n.total ? plural(n.total, 'nappy', 'nappies') : '', sum.sleepMinutes ? 'slept ' + duration(sum.sleepMinutes) : '',
      sum.meds.length ? sum.meds.map(m => m.name || 'medicine').filter((x, i, a) => a.indexOf(x) === i).join(', ') : '', sum.notes.length ? plural(sum.notes.length, 'note') : ''].filter(Boolean);
    if (!short.length) return '';
    away.showing = true;
    const items = [];
    if (sum.feeds.length) { const l = sum.feeds[sum.feeds.length - 1]; items.push('<b>Last feed</b> ' + clock(l.t) + ', ' + esc(feedText(l))); }
    if (n.total) items.push('<b>Nappies</b> ' + n.wet + ' wet, ' + n.dirty + ' dirty');
    sum.meds.forEach(m => items.push('<b>' + esc(m.name || 'Medicine') + '</b> ' + clock(m.t) + ', by ' + esc(whoName(m.source))));
    sum.notes.forEach(x => items.push('<b>' + (x.kind === 'first' ? 'First time' : x.kind === 'day' ? 'Line of the day' : 'Note') + '</b> ' + esc(x.note)));
    return '<section class="away" data-k="away"><div class="away-top"><button class="away-head" data-action="away-open" aria-expanded="' + away.open + '">' +
        '<span><b>While you were away</b><span>' + esc(cap(short.join(', '))) + '</span></span></button>' + btn('btn flat', 'away-done', 'Got it') + '</div>' +
        (away.open ? '<div class="away-more" data-k="more"><p class="soft">Since ' + esc(when(away.since, now)) + '</p><ul>' + items.map(i => '<li>' + i + '</li>').join('') + '</ul></div>' : '') +
      '</section>';
  }

  function feedCard(st, now) {
    const f = st.lastFeed, next = st.nextSide;
    let check = '';
    if (f && f.check) check = '<div class="check"><p><b>This feed was left running.</b> How long was it really?</p><div class="chips six">' +
      [10, 15, 20, 30, 40, 60].map(m => btn('chip', 'fix-feed', m + ' min', { mins: m })).join('') + '</div></div>';
    return '<section class="card feed k-feed" data-k="feed">' +
      '<div class="feed-head"><h2>' + (f ? sideName(next) + ' side next' : 'Start with either side') + '</h2>' +
      (f ? '<p class="strong">Feed started ' + ago(f.t, now) + '</p><p class="soft">' + esc(cap(when(f.t, now)) + ' · ' + feedText(f) + (whoName(f.source) && whoName(f.source) !== 'you' ? ' · ' + whoName(f.source).replace(/^the /, '') : '')) + '</p>'
         : '<p class="soft">Tap a side when the feed starts.</p>') + '</div>' + check +
      '<div class="pair">' + ['left', 'right'].map(sd => btn('key big' + (!f || sd === next ? ' main' : ''), 'feed-start', '<small>Start</small>' + sideName(sd), { side: sd })).join('') + '</div>' +
      '<div class="pair under">' + btn('btn flat', 'feed-add', icon('bottle') + 'Bottle', { kind: 'bottle' }) + btn('btn flat', 'feed-add', icon('today') + 'Past feed', { kind: 'breast' }) + '</div></section>';
  }

  // Time on each side so far. The current one keeps counting.
  function sideTimes(r, now) {
    const t = { left: 0, right: 0 };
    r.segments.forEach((s, i) => { t[s.side] += (i + 1 < r.segments.length ? r.segments[i + 1].from : now) - s.from; });
    return t;
  }

  function runningCard(st, now) {
    const r = st.feedRunning, t = sideTimes(r, now), who = whoName(r.source);
    const sides = ['left', 'right'].map(sd => {
      const on = sd === r.side, used = t[sd] > 0 || on;
      return '<button class="side' + (on ? ' on' : '') + '" data-action="feed-side" data-side="' + sd + '" aria-pressed="' + on + '"><b>' + sideName(sd) + '</b><span>' +
        (on ? duration(t[sd] / MIN) : used ? duration(t[sd] / MIN) : 'Tap to switch') + '</span></button>';
    }).join('');
    return '<section class="card feed running k-feed" data-k="feeding">' +
      '<p class="live"><span class="pulse"></span>Feeding on the ' + esc(r.side) + (who === 'you' ? '' : ' · started by ' + esc(who)) + '</p>' +
      '<p class="timer" role="timer" aria-label="' + esc(duration((now - r.start) / MIN)) + '"><span data-since="' + r.start + '">' + W.ticking(now - r.start) + '</span></p>' +
      '<p class="soft">Started at ' + clock(r.start) + (now - r.start >= HOUR ? '. Still going? That’s fine.' : '') + '</p>' +
      '<div class="sides" role="group" aria-label="Side">' + sides + '</div>' +
      btn('key big main wide', 'feed-finish', 'Finish feed') +
      '<div class="pair under">' + btn('btn flat', 'feed-earlier', 'Started earlier') + btn('btn flat', 'feed-cancel', 'Cancel feed') + '</div></section>';
  }

  const row = (kind, ic, openWith, title, status, action, more) => '<section class="row k-' + kind + '" data-k="row-' + kind + '">' +
    '<button class="row-open" data-action="' + openWith + '">' + icon(ic) + '<span class="row-words"><span class="soft">' + title + '</span><b>' + status + '</b>' + (more || []).map(m => '<span class="soft">' + esc(m) + '</span>').join('') + '</span></button>' + action + '</section>';

  function nappyRow(st, now) {
    const n = st.lastNappy;
    return row('nappy', 'nappy', 'nappy-open', 'Nappy' + (n ? ' · ' + nappyWord(n.detail).toLowerCase() : ''), n ? esc(cap(ago(n.t, now))) : 'None yet', btn('key', 'nappy-open', 'Log nappy'));
  }
  function sleepRow(st, now) {
    const s = st.sleep;
    return s.asleep
      ? row('sleep', 'moon', 'sleep-open', 'Sleep · since ' + esc(when(s.since, now)), 'Asleep', btn('key', 'sleep', 'Woke up', { type: 'awake' }))
      : row('sleep', 'sun', 'sleep-open', 'Sleep' + (s.since ? ' · woke ' + esc(when(s.since, now)) : ''), s.since ? 'Awake' : 'None yet', btn('key', 'sleep', 'Fell asleep', { type: 'asleep' }));
  }

  const okTime = (m, now) => clock(m.okFrom) + (W.ymd(m.okFrom) !== W.ymd(now) ? ' tomorrow' : '');
  function medsRow(st, now) {
    // The one that matters most right now: a wait, then a daily one not given yet, then the latest
    const wait = st.meds.find(m => m.status === 'wait'), due = st.meds.find(m => m.daily && m.status === 'due');
    const last = st.lastMeds;
    let title = 'Medicine', status = 'None yet';
    const said = m => (m.daily ? (m.status === 'done' ? 'given today' : 'not yet today') : m.status === 'wait' ? 'not before ' + okTime(m, now) : m.inLast24 ? 'gap is up' : '');
    // Any other medicine on the list with something to say today
    const main = wait || due, more = st.meds.filter(m => m !== main && !(!main && last && sameName(m.name, last.name)) && said(m)).map(m => m.name + ': ' + said(m));
    if (wait) more.unshift('Last ' + when(wait.last.t, now) + ', by ' + whoName(wait.last.source));
    else if (!main && last) { const m = st.meds.find(x => sameName(x.name, last.name)); if (m && !m.daily && m.inLast24) more.unshift('Gap is up'); }
    if (wait) { title += ' · ' + esc(wait.name); status = 'Not before ' + okTime(wait, now); }
    else if (due) { title += ' · ' + esc(due.name); status = 'Not yet today'; }
    else if (last) { title += ' · ' + esc(last.name || ''); status = 'Given ' + esc(when(last.t, now)); }
    return row('meds', 'meds', 'meds-open', title, status, btn('key', 'meds-open', 'Give'), more);
  }

  // On other screens, a running feed stays in reach
  function miniBar(now) {
    const r = state(now).feedRunning;
    if (!r) return '';
    return '<div class="mini k-feed"><button class="mini-go" data-action="go" data-to="now"><span class="pulse"></span><span>' + sideName(r.side) + '</span><b data-since="' + r.start + '">' + W.ticking(now - r.start) + '</b><span class="sr">Show the feed</span></button>' +
      btn('key', 'feed-finish', 'Finish feed') + '</div>';
  }

  // ---------- Today ----------

  const plainTop = (title, now, sub) => '<header class="top" data-k="top"><h1>' + esc(title) + '</h1>' + syncPill(now) + (sub ? '<p class="soft">' + esc(sub) + '</p>' : '') + '</header>';
  const backTop = (to, label, title) => '<header class="top back" data-k="top"><button class="btn-back" data-action="back" data-to="' + to + '">' + icon('left') + esc(label) + '</button><h1>' + esc(title) + '</h1></header>';

  function thanksByRef() {
    return kept('thanks', S.version, () => { const m = new Map(); labelled('thanks').forEach(t => m.set(t.ref, (m.get(t.ref) || []).concat(t))); return m; });
  }

  function dayList(dayStart, dayEnd, now) {
    const st = state(now), running = st.feedRunning ? st.feedRunning.id : null;
    const inPair = new Set(), items = [];
    W.sleeps(evs(), now).forEach(s => {
      if (s.open || s.to < dayStart || s.to >= dayEnd) { if (s.awake && s.from >= dayStart && s.from < dayEnd) inPair.add(s.asleep.id); if (s.awake && s.to >= dayStart && s.to < dayEnd) inPair.add(s.awake.id); return; }
      inPair.add(s.asleep.id); inPair.add(s.awake.id);
      items.push({ id: s.awake.id, at: Math.max(s.from, dayStart), kind: 'sleep', icon: 'moon', text: 'Slept ' + duration((s.to - s.from) / MIN),
        clock: s.from < dayStart ? '…' : clock(s.from), sub: (s.from < dayStart ? 'from ' + clock(s.from) + ' the day before, ' : '') + 'until ' + clock(s.to), who: s.awake.source, e: s.awake });
    });
    evs().forEach(e => {
      if (e.t < dayStart || e.t >= dayEnd || inPair.has(e.id) || e.type === 'feed_switch' || (e.type === 'feed_start' && e.id !== running)) return;
      const l = W.eventLine(e);
      if (l) items.push({ id: e.id, at: e.t, kind: l.kind, icon: l.icon, text: l.text, label: l.label, flag: l.flag, clock: clock(e.t), who: e.source, e: e });
    });
    // A sleep that began today and ended after midnight is listed on the day it ended: say so here too
    W.sleeps(evs(), now).forEach(s => {
      if (s.awake && s.from >= dayStart && s.from < dayEnd && s.to >= dayEnd) items.push({ id: s.asleep.id, at: s.from, kind: 'sleep', icon: 'moon', text: 'Fell asleep', clock: clock(s.from), sub: 'until ' + clock(s.to) + ' the next day', who: s.asleep.source, e: s.asleep });
    });
    return items.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
  }

  function timeline(items) {
    const thanked = thanksByRef();
    return '<ol class="timeline">' + items.map(i => {
      const who = whoName(i.who);
      const ty = (thanked.get(i.id) || []).map(t => (whoName(t.source) === 'you' ? 'you said thanks' : whoName(t.source) + ' said thanks'));
      const small = [i.label, i.sub, who ? 'by ' + who : '', i.e.edited ? 'changed' : ''].concat(ty).filter(Boolean).join(' · ');
      return '<li class="k-' + i.kind + '" data-k="' + esc(i.id) + '"><button data-action="event-open" data-id="' + esc(i.id) + '"><time>' + i.clock + '</time>' + icon(i.icon) +
        '<span class="what"><b>' + esc(i.text) + '</b><span class="soft">' + esc(small) + '</span>' + (i.flag ? '<span class="flag">' + esc(i.flag) + '</span>' : '') + '</span></button></li>';
    }).join('') + '</ol>';
  }

  function dayTotals(d) {
    const lines = [];
    if (tracking('feed')) lines.push(['feed', 'feed', plural(d.feeds, 'feed'), [d.feedMinutes ? duration(d.feedMinutes) : '', d.bottleMl ? d.bottleMl + ' ml' : ''].filter(Boolean).join(', ')]);
    if (tracking('nappy')) lines.push(['nappy', 'nappy', plural(d.nappies, 'nappy', 'nappies'), d.nappies ? d.wet + ' wet, ' + d.dirty + ' dirty' : '']);
    if (tracking('sleep')) lines.push(['sleep', 'moon', d.sleepMinutes ? duration(d.sleepMinutes) + ' asleep' : 'No sleep logged', '']);
    return '<ul class="totals">' + lines.map(l => '<li class="k-' + l[0] + '">' + icon(l[1]) + '<b>' + esc(l[2]) + '</b><span class="soft">' + esc(l[3]) + '</span></li>').join('') + '</ul>';
  }

  function emptyDay(isToday) {
    return '<div class="empty">' + face(isToday ? 'awake' : 'asleep') + '<p class="strong">' + (isToday ? 'Nothing logged yet today' : 'Nothing logged on this day') + '</p><p class="soft">' +
      (isToday ? 'What you log shows up here.' : 'You can still add something you remember.') + '</p></div>';
  }

  function dayBody(dayStart, now) {
    const dayEnd = W.addDays(dayStart, 1), isToday = dayStart === O.londonDayStart(now);
    const d = dayInfo(dayStart, dayStart + 12 * HOUR, 1, now)[0];
    const items = dayList(dayStart, dayEnd, now);
    const feedsOnly = items.length || d.logged;
    return (feedsOnly ? '<section class="card" data-k="sum">' + ribbon(dayStart, dayEnd, now, { times: true, name: W.dayLabel(dayStart, now) }) + dayTotals(d) + '</section>' : '') +
      btn('btn flat add', 'add-open', icon('plus') + 'Add something', { day: dayStart }) +
      (items.length ? '<section class="card list" data-k="list">' + timeline(items) + '</section>' : isToday || !d.logged ? emptyDay(isToday) : '');
  }

  function viewToday(now, dayKey) {
    const today = O.londonDayStart(now), dayStart = dayKey ? Math.min(W.dayOf(dayKey), today) : today;
    const isToday = dayStart === today, key = d => (d >= today ? 'today' : 'today/' + W.ymd(d));
    const title = W.dayWord(dayStart + HOUR, now), date = W.longDate(dayStart + HOUR);
    return plainTop(title.length > 12 ? W.dayNum(dayStart + HOUR) : title, now, date === title ? W.fullDate(dayStart + HOUR).split(' ').pop() : date) +
      '<nav class="stepper-nav" data-k="days" aria-label="Days">' + btn('btn flat', 'go', icon('left') + 'Day before', { to: key(W.addDays(dayStart, -1)) }) +
      (isToday ? '' : btn('btn flat end', 'go', 'Day after' + icon('right'), { to: key(W.addDays(dayStart, 1)) })) + '</nav>' +
      '<div class="flow" data-k="day-' + dayStart + '">' + dayBody(dayStart, now) + '</div>';
  }

  // ---------- Week ----------
  // The baby compared only with their own days. No norms, no scores, no streaks.
  // A day with nothing logged says so, rather than showing zero.

  function viewWeek(now, back) {
    const today = O.londonDayStart(now), end = W.addDays(today, -7 * back);
    const days = dayInfo('w' + end, end + 12 * HOUR, 7, now), rows = days.slice().reverse();
    const best = O.longestSleep(S.allEvents(), days[0].start, days[6].end, now);
    const any = days.some(d => d.logged);
    // Whole days only: today isn't finished, and a day with nothing logged isn't a day with no feeds
    const whole = days.filter(d => d.logged && d.start !== today && d.feeds + d.nappies > 0);
    const mean = f => whole.reduce((a, d) => a + f(d), 0) / whole.length;
    const usual = [];
    if (whole.length >= 2) {
      if (tracking('feed')) usual.push(['feed', Math.round(mean(d => d.feeds)), 'feeds']);
      if (tracking('nappy')) usual.push(['nappy', Math.round(mean(d => d.nappies)), 'nappies']);
      if (tracking('sleep') && whole.some(d => d.sleepMinutes)) usual.push(['sleep', Math.round(mean(d => d.sleepMinutes) / 60), 'hours sleep']);
    }
    const nav = '<nav class="stepper-nav" data-k="weeks" aria-label="Weeks">' + btn('btn flat', 'go', icon('left') + 'Week before', { to: 'week/' + (back + 1) }) +
      (back ? btn('btn flat end', 'go', 'Week after' + icon('right'), { to: back > 1 ? 'week/' + (back - 1) : 'week' }) : '') + '</nav>';
    const body = !any ? '<div class="empty" data-k="none">' + face('asleep') + '<p class="strong">Nothing logged in these days</p><p class="soft">' + (back ? older(end, now) ? 'This phone keeps the last ' + S.KEEP_DAYS + ' days. Older ones are safe in the Google Sheet.' : 'Try a later week.' : 'Come back after a day or two.') + '</p>' + (back && older(end, now) ? btn('btn flat', 'fetch-older', 'Get older days') : '') + '</div>'
      : (usual.length ? '<section class="card" data-k="usual"><h2>' + esc(baby() ? baby() + '’s usual day' : 'A usual day') + '</h2><ul class="usual">' + usual.map(u => '<li class="k-' + u[0] + '"><b>' + u[1] + '</b><span>' + u[2] + '</span></li>').join('') + '</ul>' +
          (best && tracking('sleep') ? '<p class="best">' + icon('moon') + '<span>Longest sleep: <b>' + duration(best.minutes) + '</b>, ' + esc((W.dayLabel(O.londonDayStart(best.from), now).replace(/^(Today|Yesterday)$/, x => x.toLowerCase()) + ' ' + clock(best.from) + (best.open ? ', still asleep' : ' to ' + clock(best.to)))) + '</span></p>' : '') + '</section>' : '') +
        '<section class="card" data-k="rhythm"><h2>Day by day</h2>' + ribbonKey() +
        '<div class="r-times axis" aria-hidden="true">' + ['00:00', '06:00', '12:00', '18:00'].map((t, i) => '<span style="left:' + i * 25 + '%">' + t + '</span>').join('') + '</div>' +
        rows.map(d => '<button class="week-day" data-k="d' + d.start + '" data-action="go" data-to="' + (d.start === today ? 'today' : 'today/' + d.key) + '"><span class="week-head"><b>' + esc(W.dayLabel(d.start, now)) + '</b><span class="soft">' + dayWords(d) + '</span></span>' +
          (d.logged ? ribbon(d.start, d.end, now, { name: W.dayLabel(d.start, now) }) : '<div class="ribbon"><div class="r-track none"></div></div>') + '</button>').join('') + '</section>';
    return plainTop(back === 0 ? 'This week' : back === 1 ? 'The week before' : back + ' weeks ago', now, W.rangeText(days[0].start, days[6].start)) + nav +
      '<div class="flow" data-k="week-' + back + '">' + body + '<section class="card list" data-k="more">' +
      navRow('visitor', 'print', 'For the health visitor', 'A summary to print or save as a PDF') + navRow('memories', 'star', 'Memories', 'First times and lines of the day') + '</section></div>';
  }
  const older = (t, now) => S.connected() && !S.hasArchive && t < now - S.KEEP_DAYS * DAY;
  function dayWords(d) {
    if (!d.logged) return 'Nothing logged';
    const bottles = d.bottleFeeds ? ' (' + plural(d.bottleFeeds, 'bottle') + (d.bottleMl ? ', ' + d.bottleMl + ' ml' : '') + ')' : '';
    return [tracking('feed') ? plural(d.feeds, 'feed') + bottles : '', [tracking('nappy') ? d.wet + ' wet, ' + d.dirty + ' dirty' : '', tracking('sleep') && d.sleepMinutes ? duration(d.sleepMinutes) + ' asleep' : ''].filter(Boolean).join(' · ')].filter(Boolean).join('<br>');
  }
  function ribbonKey() {
    return '<p class="keys">' + [['r-sleep', 'Asleep', 'sleep'], ['r-feed', 'Feed', 'feed'], ['r-feed bottle', 'Bottle', 'feed'], ['r-nappy', 'Nappy', 'nappy']].filter(k => tracking(k[2]))
      .map(k => '<span><i class="' + k[0] + '"></i>' + k[1] + '</span>').join('') + '</p>';
  }

  // ---------- Memories ----------

  const memories = { state: '' };   // state: '' | 'loading' | 'part' (only what's on this phone)
  function viewMemories(now) {
    const list = evs().filter(e => e.type === 'note' && (e.kind === 'first' || e.kind === 'day')).reverse();
    let month = '', body = '';
    list.forEach(e => {
      const m = W.longDate(e.t).split(' ').pop() + ' ' + W.ymd(e.t).slice(0, 4);
      if (m !== month) { body += (month ? '</ol>' : '') + '<h2 class="month">' + m + '</h2><ol class="memories">'; month = m; }
      body += '<li data-k="' + esc(e.id) + '"><button data-action="event-open" data-id="' + esc(e.id) + '"><span class="soft">' + icon(e.kind === 'first' ? 'star' : 'book') + esc(W.dayNum(e.t) + ' · ' + (e.kind === 'first' ? 'First time' : 'Line of the day')) + '</span><span class="mem">' + esc(e.note) + '</span></button></li>';
    });
    if (month) body += '</ol>';
    return backTop('week', 'Week', 'Memories') + '<div class="flow" data-k="mem">' +
      '<div class="pair">' + btn('btn flat', 'note-open', icon('star') + 'First time', { kind: 'first' }) + btn('btn flat', 'note-open', icon('book') + 'Line of the day', { kind: 'day' }) + '</div>' +
      (memories.state === 'part' ? alertBox('Showing what’s on this phone. Older ones will appear when you’re back online.') : '') +
      (body || (memories.state === 'loading' ? '<div class="ghost"><i></i><i></i><i></i></div>' :
        '<div class="empty">' + face('happy') + '<p class="strong">Nothing here yet</p><p class="soft">First smile. First bath. One line about today. You’ll be glad you wrote it down.</p></div>')) +
      (evs().length ? btn('btn flat', 'story', icon('print') + 'Print our story') : '') + '</div>';
  }

  // ---------- For the health visitor ----------

  const visitor = { days: 7, from: '', to: '' };   // days: 7, 14, 'since' or 'pick'
  function viewVisitor(now) {
    const s = S.settings, opts = [[7, 'Last 7 days'], [14, 'Last 14 days']].concat(s.lastPrinted ? [['since', 'Since ' + W.shortDate(s.lastPrinted)]] : []).concat([['pick', 'Pick dates']]);
    return backTop('week', 'Week', 'For the health visitor') + '<div class="flow" data-k="visitor"><section class="card">' +
      '<p>Feeds, nappies, sleep, medicine and notes on a page or two. Print it, or choose “Save as PDF” to show on your phone.</p>' +
      '<fieldset><legend>Which days?</legend><div class="chips">' + opts.map(x => btn('chip', 'visitor-days', esc(x[1]), { days: x[0], 'aria-pressed': String(visitor.days === x[0]) })).join('') + '</div></fieldset>' +
      (visitor.days === 'pick' ? '<div class="pair"><div class="field"><label for="v-from">From</label><input type="date" id="v-from" data-visitor="from" value="' + esc(visitor.from) + '" max="' + W.ymd(now) + '"></div>' +
        '<div class="field"><label for="v-to">To</label><input type="date" id="v-to" data-visitor="to" value="' + esc(visitor.to) + '" max="' + W.ymd(now) + '"></div></div>' : '') +
      btn('btn solid', 'print', icon('print') + 'Print or save as PDF') + '</section></div>';
  }

  // ---------- Settings ----------

  const TRACK = [['feed', 'Feeds', 'feed'], ['nappy', 'Nappies', 'nappy'], ['sleep', 'Sleep', 'moon'], ['meds', 'Medicine', 'meds']];
  const LOOKS = [['auto', 'Night look from 19:00 to 07:00'], ['system', 'Same as this phone'], ['day', 'Always day'], ['night', 'Always night']];
  // The Overlord shows one screen at a time. Its right-hand key goes to the next screen;
  // the other three keys do what the screen says above them.
  const DEVICE_SCREENS = {
    feed: ['Feed', 'Left, Right, Start or Stop'], sleep: ['Sleep', 'Start, Stop, Undo'], nappy: ['Nappy', 'Wet, Dirty, Undo'],
    meds: ['Medicine', 'Give, Undo'], today: ['Today', 'Totals. Nothing to press'],
  };

  function viewSettings(now) {
    const s = S.settings, st = state(now), off = TRACK.filter(t => !tracking(t[0])).map(t => t[1].toLowerCase());
    return plainTop('Settings', now) + '<div class="flow" data-k="set">' +
      '<section class="card list">' + navRow('settings/phone', 'phone', 'This phone', s.who + ', ' + LOOKS.find(l => l[0] === s.theme)[1].replace(/^N/, 'n').replace(/^S/, 's').replace(/^A/, 'a')) +
        navRow('settings/baby', 'heart', 'Baby', [baby(), W.ageText(s.birthDate, now)].filter(Boolean).join(', ') || 'Add a name and birthday') + '</section>' +
      '<section class="card list">' + navRow('settings/medicines', 'meds', 'Medicines', medicines().map(m => m.name).join(', ') || 'None') +
        navRow('settings/track', 'list', 'What to track', off.length ? cap(off.join(', ')) + ' off' : 'Everything on') + '</section>' +
      '<section class="card list">' + navRow('settings/sharing', 'share', 'Sharing between phones', !S.connected() ? 'Not set up' : S.status.fault || S.refused.length ? 'Needs a look' : S.status.lastSync ? 'On, checked ' + ago(S.status.lastSync, now) : 'On', S.connected() && (S.status.fault || S.refused.length || S.status.backend.bad) ? ' look' : '') +
        navRow('settings/device', 'device', 'The Overlord’s screens', st.devicePages.map(p => DEVICE_SCREENS[p][0]).join(', ')) +
        navRow('settings/widget', 'widget', 'Home-screen widget', 'For Android phones') + '</section>' +
      '<section class="card list">' + navRow('settings/copy', 'download', 'Keep a copy', s.lastDownload ? 'Last saved ' + when(s.lastDownload, now) : 'Save every entry as a spreadsheet') + '</section>' +
      (app.ready ? btn('btn solid', 'update', 'Update ready. Tap to use it') : '') + '</div>';
  }
  const app = { ready: false, install: null, happy: false, seenDoses: [] };

  const field = (id, label, input, hint) => '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' + (hint ? '<p class="soft" id="' + id + '-h">' + esc(hint) + '</p>' : '') + input + '</div>';
  const page = (title, body) => backTop('settings', 'Settings', title) + '<div class="flow" data-k="page">' + body + '</div>';

  const PAGES = {
    phone() {
      const s = S.settings, other = ['Sam', 'Beth'].indexOf(s.who) < 0;
      return page('This phone', '<section class="card"><fieldset><legend>Who uses this phone?</legend><div class="chips">' + ['Sam', 'Beth'].map(w => btn('chip', 'set-who', w, { who: w, 'aria-pressed': String(s.who === w) })).join('') +
        btn('chip', 'who-other', 'Someone else', { 'aria-pressed': String(other) }) + '</div></fieldset>' +
        (other ? field('who-name', 'Name', '<input type="text" id="who-name" data-setting="who" maxlength="30" autocomplete="given-name" value="' + esc(s.who) + '">') : '') + '</section>' +
        '<section class="card"><fieldset><legend>Look</legend><div class="chips tall">' + LOOKS.map(l => btn('chip', 'set-theme', l[1], { theme: l[0], 'aria-pressed': String(s.theme === l[0]) })).join('') + '</div></fieldset></section>' +
        (app.install ? '<section class="card"><h2>Put it on your home screen</h2><p>It opens full screen and works without signal.</p>' + btn('btn solid', 'install', 'Add to home screen') + '</section>' : ''));
    },
    baby(now) {
      const s = S.settings;
      return page('Baby', '<section class="card">' + field('baby-name', 'Name', '<input type="text" id="baby-name" data-setting="babyName" maxlength="60" autocomplete="off" value="' + esc(s.babyName) + '">') +
        field('baby-born', 'Date of birth', '<input type="date" id="baby-born" data-setting="birthDate" max="' + W.ymd(now) + '" value="' + esc(s.birthDate) + '">') + '</section>');
    },
    track() {
      return page('What to track', '<section class="card"><p>Turn things off as you need them less. Both phones follow. Nothing already logged is lost.</p><ul class="switches">' +
        TRACK.map(t => '<li class="k-' + t[0] + '"><button role="switch" aria-checked="' + tracking(t[0]) + '" data-action="track" data-kind="' + t[0] + '">' + icon(t[2]) + '<b>' + t[1] + '</b><span class="sw-word">' + (tracking(t[0]) ? 'On' : 'Off') + '</span><span class="sw"></span></button></li>').join('') + '</ul></section>');
    },
    medicines(now) {
      const list = medicines(), isShared = !!sharedEvent('meds'), on = shared('medPing', 'off') === 'on', b = S.status.backend;
      const pingNote = !S.connected() ? 'Needs sharing set up.' : S.status.lastSync && b.v < 2 ? 'The Google side needs updating first.' : S.status.lastSync && !b.alerts ? 'Alerts aren’t switched on in the Google side yet.' : '';
      return page('Medicines', '<p class="lead">Use the numbers on the packet, or what your pharmacist or GP told you. The app only remembers them for you.</p>' +
        list.map((m, i) => '<section class="card" data-k="med' + i + '">' + field('med-name-' + i, 'Medicine', '<input type="text" id="med-name-' + i + '" data-med="' + i + '" data-field="name" maxlength="40" autocomplete="off" value="' + esc(m.name) + '">') +
          '<fieldset><legend>How often</legend><div class="chips">' + btn('chip', 'med-kind', 'Once a day', { i: i, kind: 'daily', 'aria-pressed': String(m.daily) }) + btn('chip', 'med-kind', 'When needed', { i: i, kind: 'gap', 'aria-pressed': String(!m.daily) }) + '</div></fieldset>' +
          (m.daily ? '' : '<div class="pair">' + field('med-gap-' + i, 'Hours between doses', '<input type="number" inputmode="decimal" min="0" max="72" step="0.5" id="med-gap-' + i + '" data-med="' + i + '" data-field="gapHours" value="' + esc(m.gapHours || '') + '">') +
            field('med-max-' + i, 'Most in 24 hours', '<input type="number" inputmode="numeric" min="0" max="24" step="1" id="med-max-' + i + '" data-med="' + i + '" data-field="maxPer24" value="' + esc(m.maxPer24 || '') + '">') + '</div>' +
            (!m.gapHours || !m.maxPer24 ? alertBox('Fill in both numbers from the packet, or the app can’t warn you when it’s too soon.') : '')) + ageNote(m, now) +
          btn('btn flat', 'med-remove', 'Remove ' + esc(m.name), { i: i }) + '</section>').join('') +
        btn('btn flat add', 'med-add', icon('plus') + 'Add a medicine') +
        (S.connected() ? isShared ? '<p class="soft center">Both phones use this list.</p>' : '<section class="card"><p><b>This list is only on this phone.</b> Share it, so both phones give the same answer.</p>' + btn('btn solid', 'med-share', 'Use this list on both phones') + '</section>' : '') +
        '<section class="card"><ul class="switches"><li class="k-meds"><button role="switch" aria-checked="' + on + '" data-action="med-ping" data-on="' + (on ? 'off' : 'on') + '"><b>Ping when the gap is up</b><span class="sw-word">' + (on ? 'On' : 'Off') + '</span><span class="sw"></span></button></li></ul>' +
        '<p class="soft">One ping to both phones, day or night. It uses the medicine list on the Google side.' + (pingNote ? ' ' + esc(pingNote) : '') + '</p></section>');
    },
    device(now) {
      const pages = state(now).devicePages, spare = O.DEVICE_PAGES.filter(p => pages.indexOf(p) < 0);
      return page('The Overlord’s screens', '<p class="lead">The Overlord shows one screen at a time. Its right-hand key goes to the next one.</p><ol class="screens">' +
        pages.map((p, i) => '<li class="card" data-k="' + p + '"><span class="num">' + (i + 1) + '</span><span class="nav-words"><b>' + DEVICE_SCREENS[p][0] + '</b><span>' + DEVICE_SCREENS[p][1] + '</span></span>' +
          '<div class="screen-btns">' + (i ? btn('btn flat', 'screen-up', 'Move up', { i: i, 'aria-label': 'Move ' + DEVICE_SCREENS[p][0] + ' up' }) : '') + (pages.length > 1 ? btn('btn flat', 'screen-remove', 'Remove', { i: i, 'aria-label': 'Remove ' + DEVICE_SCREENS[p][0] }) : '') + '</div></li>').join('') + '</ol>' +
        (spare.length ? '<section class="card"><fieldset><legend>Add a screen</legend><div class="chips">' + spare.map(p => btn('chip', 'screen-add', DEVICE_SCREENS[p][0], { page: p })).join('') + '</div></fieldset></section>' : '') +
        '<p class="soft center">The Overlord picks this up when it next wakes: within 10 minutes, or when you press a key.</p>');
    },
    sharing(now) {
      const s = S.status, b = s.backend;
      if (!S.connected()) return page('Sharing', '<section class="card"><p>Everything stays on this phone for now. To share, paste the setup link from the other phone.</p>' +
        field('setup-paste', 'Setup link', '<input type="url" id="setup-paste" autocomplete="off" data-enter="connect">') +
        '<details><summary>Or type the address and key</summary>' + field('api-url', 'Backend address', '<input type="url" id="api-url" autocomplete="off" data-enter="connect">', 'It ends in /exec') +
        field('api-token', 'Key', '<input type="password" id="api-token" autocomplete="off" data-enter="connect">') + '</details>' +
        '<p class="form-note" id="connect-note" role="alert"></p>' + btn('btn solid', 'connect', 'Connect') + '</section>' + (S.queueLength || S.allEvents().length ? '<p class="soft center">What’s already on this phone comes with you.</p>' : ''));
      const seen = Object.keys(b.seen || {}).filter(k => k !== S.mySource()).sort();
      return page('Sharing', (s.fault ? alertBox('<b>Not sharing.</b> This phone’s entries reach the sheet but don’t come back, so the other phone may not see them. They are safe here. Tap Check now. If it stays, the backend may need updating.') : '') +
        (S.refused.length ? '<section class="card">' + alertBox('<b>' + plural(S.refused.length, 'entry was', 'entries were') + ' not accepted.</b> ' + esc(S.refused[0].why || '') + '. Safe on this phone, but not shared.') + btn('btn flat', 'retry-refused', 'Try sending again') + '</section>' : '') +
        (s.error === 'refused' ? alertBox('<b>The backend said no.</b> The key may have changed. Paste a fresh setup link after “Stop sharing”.') : s.error || !s.online ? alertBox('Can’t reach the backend right now. Everything is saved on this phone and will be sent later.') : '') +
        '<section class="card"><ul class="seen"><li><b>This phone</b><span>' + (s.lastSync ? 'checked ' + ago(s.lastSync, now) + (s.poked ? ', instant updates on' : '') : 'not checked yet') + '</span></li>' +
          seen.map(k => '<li><b>' + esc(deviceName(k)) + '</b><span>seen ' + ago(b.seen[k], now) + '</span></li>').join('') + '</ul>' +
          (!seen.length && b.v >= 2 ? '<p class="soft">No other phone has checked in the last 6 hours.</p>' : '') + (seen.indexOf('device') >= 0 ? '<p class="soft">The Overlord sleeps between checks, so up to 10 minutes is normal.</p>' : '') +
          btn('btn solid', 'sync-now', 'Check now') + '</section>' +
        (b.bad ? alertBox('<b>The sheet has ' + plural(b.bad, 'row') + ' that ' + (b.bad === 1 ? 'isn’t an entry' : 'aren’t entries') + '.</b> Sharing skips ' + (b.bad === 1 ? 'it' : 'them') + '. To tidy up, show the hidden Log tab and delete rows with no number in the first column.') : '') +
        (s.lastSync && b.v < S.BACKEND_WANTED ? alertBox('The Google side is an older version. Sharing works, and gets quicker once it’s updated.') : '') +
        '<section class="card"><h2>Add another phone</h2><p>Send this link to the other phone and open it there. Keep it private: anyone with it can see and add entries.</p>' + btn('btn flat', 'copy-setup', icon('share') + 'Copy setup link') + '</section>' +
        btn('btn flat', 'stop-sharing', 'Stop sharing on this phone'));
    },
    widget() {
      return page('Home-screen widget', '<section class="card"><p>How ' + esc(babyOr('the baby')) + ' is right now, on your home screen, with one button for the next thing.</p>' +
        (S.connected() ? '<ol class="steps"><li>Tap <b>Download the widget</b>, then open the file. Allow installing when Android asks.</li><li>Tap <b>Copy setup link</b>. Open <b>Overlord widget</b>, paste it, and type your name.</li>' +
          '<li>Press and hold your home screen, tap <b>Widgets</b>, and add <b>The Tiny Overlord</b>.</li></ol><a class="btn solid" href="widget/overlord-widget.apk" download>' + icon('download') + 'Download the widget</a>' + btn('btn flat', 'copy-setup', icon('share') + 'Copy setup link') +
          '<p class="soft">When there’s a new version, the widget says “Update ready”. Tap it, then Update.</p>'
          : '<p class="soft">It needs sharing set up first.</p>' + btn('btn flat', 'go', 'Set up sharing', { to: 'settings/sharing' })) + '</section>');
    },
    copy(now) {
      const last = S.settings.lastDownload, n = evs().length;
      return page('Keep a copy', '<section class="card"><p>Save every entry ever logged as a spreadsheet file. ' + (S.connected() ? 'The Google Sheet is the main copy. This one is yours to keep somewhere else.' : 'Right now this phone holds the only copy.') + '</p>' +
        btn('btn solid', 'download', icon('download') + 'Save a copy') + (last ? '<p class="soft">Last saved ' + esc(when(last, now)) + '.</p>' : '') + '</section>' +
        '<section class="card"><h2>Start again</h2><p>' + (S.connected() ? 'Clear what’s saved on this phone and fetch it fresh from the sheet.' : 'Remove every entry from this phone.') + '</p>' + btn('btn flat', 'clear-ask', S.connected() ? 'Clear and fetch again' : 'Clear this phone') +
        (S.connected() || n ? '' : '<p>Want to look around first? Fill the app with a made-up week. You can clear it here after.</p>' + btn('btn flat', 'seed', 'Add an example week')) + '</section>');
    },
  };

  // NHS advice for paracetamol is different for very young babies. The app's numbers can't know
  // that, so say it. Source: nhs.uk/medicines/paracetamol-for-children (checked December 2026).
  function ageNote(m, now) {
    if (!/calpol|paracetamol|panadol/i.test(m.name)) return '';
    const born = S.settings.birthDate, d = W.ageDays(born, now);
    if (d < 0 || d >= 92) return '';
    const months = d < 61 ? 1 : 2;
    return alertBox(months < 2 ? 'Under 2 months: <b>only if a doctor has said so.</b>' : 'At 2 to 3 months the NHS says <b>usually no more than 2 doses a day</b>, unless you were told differently after vaccinations. Check with a pharmacist or call 111 if unsure.');
  }

  function deviceName(source) {
    if (source === 'device') return 'The Overlord';
    const n = cap(source.replace(/^(app|widget)-/, ''));
    if (/^widget-/.test(source)) return (S.mySource() === 'app-' + n.toLowerCase() ? 'Your' : n + '’s') + ' widget';
    return n + '’s phone';
  }

  // ---------- First time ----------

  const welcome = { step: 1, other: false };
  function viewWelcome(now) {
    if (welcome.step === 1) return '<div class="welcome" data-k="w1"><div class="welcome-face">' + face('awake') + '</div><h1>The Tiny Overlord is watching.</h1><p class="lead">Feeds, nappies, sleep and medicine. For both of you, at any hour.</p>' +
      '<h2>Who are you?</h2><div class="pair">' + ['Sam', 'Beth'].map(w => btn('key big main', 'set-who', w, { who: w })).join('') + '</div>' +
      (welcome.other ? '<div class="field"><label for="who-new">Your name</label><input type="text" id="who-new" maxlength="30" autocomplete="given-name" data-enter="set-who-new"></div>' + btn('btn solid', 'set-who-new', 'Continue') : btn('btn flat', 'welcome-other', 'Someone else')) + (S.connected() ? '' : '<p class="soft">Joining the other phone? Ask for the setup link and open it here.</p>') + '</div>';
    return '<div class="welcome" data-k="w2"><div class="welcome-face">' + face('happy') + '</div><h1>And who’s in charge?</h1><p class="lead">You can change this later in Settings.</p>' +
      field('w-name', 'Baby’s name', '<input type="text" id="w-name" maxlength="60" autocomplete="off" data-enter="welcome-done" value="' + esc(S.settings.babyName) + '">') +
      field('w-born', 'Date of birth', '<input type="date" id="w-born" max="' + W.ymd(now) + '" value="' + esc(S.settings.birthDate) + '">') +
      btn('key big main wide', 'welcome-done', 'Start') + btn('btn flat', 'welcome-skip', 'Not now') + '</div>';
  }

  window.Screens = { viewNow, viewToday, viewWeek, viewMemories, viewVisitor, viewSettings, viewWelcome, PAGES, miniBar, dayBody, plainTop,
    state, evs, labelled, shared, sharedEvent, hiddenKinds, tracking, medicines, whoName, otherName, okTime, ageNote, alertBox, btn, field, deviceName, thanksByRef,
    away, memories, visitor, welcome, doseCheck, unlisted, reallyLogged, app, TRACK, DEVICE_SCREENS };
})();
