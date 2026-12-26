/* =====================================================================
   The Tiny Overlord — pop-ups for adding and changing entries
   Each takes its draft (what's been picked so far) and returns { title, body, foot }.
   ===================================================================== */
(function () {
  'use strict';

  const O = window.Overlord, S = window.Store, W = window.Words, V = window.Screens;
  const { MIN, HOUR, DAY, esc, cap, icon, clock, when, ago, duration, sideName, nappyWord } = W;
  const { btn, field, alertBox } = V;

  const today = now => O.londonDayStart(now);
  const pick = (d, key, value, label) => btn('chip', 'draft', label, { key: key, value: value, 'aria-pressed': String(String(d[key]) === String(value)) });
  const group = (label, inner) => '<fieldset><legend>' + label + '</legend>' + inner + '</fieldset>';

  // ---------- When? ----------
  // draft.ago: minutes ago, or 'at' with draft.at as "HH:MM". On an earlier day it's always a clock time.

  const timeBox = (key, label, value) => '<div class="timebox"><button class="step" data-action="nudge" data-key="' + key + '" data-by="-5" aria-label="5 minutes earlier">−5</button>' +
    '<input type="time" id="t-' + key + '" data-draft="' + key + '" aria-label="' + esc(label) + '" value="' + esc(value) + '">' +
    '<button class="step" data-action="nudge" data-key="' + key + '" data-by="5" aria-label="5 minutes later">+5</button></div>';

  function whenField(d, now, label, choices, nowWord) {
    if (d.day && d.day !== today(now)) return group(label + ' ' + W.dayLabel(d.day, now).replace('Yesterday', 'Yesterday,'), timeBox('at', label, d.at));
    return group(label, '<div class="chips">' + [0].concat(choices).map(m => pick(d, 'ago', m, m === 0 ? nowWord || 'Now' : duration(m) + ' ago')).join('') + pick(d, 'ago', 'at', 'Pick a time') + '</div>' +
      (d.ago === 'at' ? timeBox('at', label, d.at) : ''));
  }
  // The moment picked. A clock time that hasn't happened yet today means yesterday.
  function pickedTime(d, now) {
    if (d.day && d.day !== today(now)) return W.londonTimeOn(d.day + 12 * HOUR, d.at || '12:00');
    if (d.ago === 'at') { const t = W.londonTimeOn(now, d.at || clock(now)); return t > now + MIN ? W.londonTimeOn(W.addDays(today(now), -1) + 12 * HOUR, d.at) : t; }
    return now - (Number(d.ago) || 0) * MIN;
  }

  const numberBox = (d, key, label, unit, step, max) => '<div class="timebox"><button class="step" data-action="nudge" data-key="' + key + '" data-by="-' + step + '" aria-label="' + step + ' ' + unit + ' less">−' + step + '</button>' +
    '<span class="unit"><input type="number" inputmode="numeric" min="1" max="' + max + '" id="n-' + key + '" data-draft="' + key + '" aria-label="' + esc(label) + '" value="' + esc(d[key]) + '"><span>' + unit + '</span></span>' +
    '<button class="step" data-action="nudge" data-key="' + key + '" data-by="' + step + '" aria-label="' + step + ' ' + unit + ' more">+' + step + '</button></div>';

  // ---------- Adding ----------

  function nappy(d, now) {
    return { title: 'Log a nappy', body: whenField(d, now, 'When?', [10, 30, 60]) +
      '<div class="trio k-nappy">' + ['wet', 'dirty', 'both'].map(x => btn('key big main', 'nappy', x === 'both' ? 'Both' : nappyWord(x), { detail: x, 'aria-label': nappyWord(x) + ' nappy' })).join('') + '</div>' };
  }

  function sleep(d, now) {
    const st = V.state(now).sleep, past = d.day && d.day !== today(now);
    if (!past && d.mode !== 'done') return { title: st.asleep ? 'Woke up' : 'Fell asleep', body: whenField(d, now, 'When?', [5, 10, 15, 30, 60]) +
      '<div class="k-sleep">' + btn('key big main wide', 'sleep-save', st.asleep ? 'Woke up' : 'Fell asleep', { type: st.asleep ? 'awake' : 'asleep' }) + '</div>' + (st.asleep ? '' : btn('btn flat', 'draft', 'Add a sleep that’s finished', { key: 'mode', value: 'done' })) };
    const s = sleepTimes(d, now);
    return { title: 'Add a sleep', body: group('Fell asleep', timeBox('from', 'Fell asleep', d.from)) + group('Woke up', timeBox('to', 'Woke up', d.to)) +
      '<p class="sum">' + (s.error ? esc(s.error) : '<b>' + duration((s.to - s.from) / MIN) + '</b><br>' + esc(dated(s.from, now) + ' to ' + (W.ymd(s.from) === W.ymd(s.to) ? clock(s.to) : dated(s.to, now)))) + '</p>',
      foot: '<div class="k-sleep">' + btn('key big main wide', 'sleep-add', 'Add this sleep') + '</div>' };
  }
  // From and to for a finished sleep. It starts on the day being looked at and ends at the next
  // such time, so 22:00 to 03:00 runs into the next morning. If that hasn't happened yet, it was the night before.
  function sleepTimes(d, now) {
    if (!d.from || !d.to) return { from: 0, to: 0, error: 'Pick both times.' };
    const night = day => { const from = W.londonTimeOn(day + 12 * HOUR, d.from), same = W.londonTimeOn(day + 12 * HOUR, d.to); return { from: from, to: same > from ? same : W.londonTimeOn(W.addDays(day, 1) + 12 * HOUR, d.to) }; };
    const day = d.day || today(now);
    let s = night(day);
    if (s.to > now + MIN) s = night(W.addDays(day, -1));
    return Object.assign(s, { error: s.to - s.from > 16 * HOUR ? 'That’s more than 16 hours. Check the two times.' : sleepClash(s.from, s.to, null, now) });
  }
  // Another sleep at the same time, in words, or ''. `not`: the sleep being changed.
  function sleepClash(from, to, not, now) {
    const c = W.sleeps(V.evs(), now).find(s => s.from < to && s.to > from && s.asleep.id !== not);
    return c ? 'There’s already a sleep from ' + clock(c.from) + (c.open ? '' : ' to ' + clock(c.to)) + '.' : '';
  }
  const dated = (t, now) => W.dayWord(t, now) + ' ' + clock(t);

  const SIDES = [['left', 'Left'], ['right', 'Right'], ['left-right', 'Left, then Right'], ['right-left', 'Right, then Left']];
  function feed(d, now) {
    const bottle = d.kind === 'bottle';
    return { title: bottle ? 'Log a bottle' : 'Add a past feed', body:
      '<div class="seg" role="group" aria-label="Kind of feed">' + btn('', 'draft', icon('feed') + 'Breast', { key: 'kind', value: 'breast', 'aria-pressed': String(!bottle) }) + btn('', 'draft', icon('bottle') + 'Bottle', { key: 'kind', value: 'bottle', 'aria-pressed': String(bottle) }) + '</div>' +
      (bottle ? group('How much?', numberBox(d, 'ml', 'Amount in millilitres', 'ml', 10, 500))
        : group('Which side?', '<div class="chips two">' + SIDES.map(x => pick(d, 'sides', x[0], x[1])).join('') + '</div>') + group('How long in total?', numberBox(d, 'mins', 'Minutes', 'min', 5, 300))) +
      whenField(d, now, bottle ? 'When?' : 'When did it finish?', [15, 30, 60, 120], 'Just now'),
      foot: '<div class="k-feed">' + btn('key big main wide', 'feed-save', bottle ? 'Log this bottle' : 'Add this feed') + '</div>' };
  }

  function earlier(d, now) {
    const r = V.state(now).feedRunning;
    return { title: 'When did it really start?', body: r ? '<div class="chips three">' + [5, 10, 15, 20, 30, 45].map(m => btn('chip', 'earlier-by', m + ' min earlier', { mins: m })).join('') + '</div>' + group('Or pick the time', timeBox('at', 'Start time', d.at)) : '<p>That feed has finished.</p>',
      foot: r ? '<div class="k-feed">' + btn('key big main wide', 'earlier-save', 'Save start time') + '</div>' : '' };
  }

  function meds(d, now) {
    const st = V.state(now), t = pickedTime(d, now), isNow = t > now - MIN;
    const give = (name, label, force) => btn(force ? 'btn solid amber' : 'key main', 'med-give', esc(label), force ? { name: name, force: 1 } : { name: name });
    const card = (name, daily, listed) => {
      const c = V.doseCheck(name, t, now), sure = d.confirm === name;
      const last = c.last ? 'Last given ' + when(c.last.t, now) + ' by ' + V.whoName(c.last.source) + '.' : daily ? 'Once a day.' : 'Not given yet.';
      const warn = !c.soon ? '' : daily ? 'Given ' + (isNow ? 'today' : 'that day') : isNow && c.okFrom > now ? 'Not before ' + V.okTime(c, now) : c.over && !c.near ? 'Over the most for 24 hours' : 'Too close to the dose at ' + clock((c.near || c.last).t);
      const act = !c.soon ? give(name, (isNow ? 'Give ' : 'Log ') + name) : sure ? give(name, 'Tap again to log it anyway', true) : btn('btn flat', 'draft', daily ? 'Log another dose' : 'Log it anyway', { key: 'confirm', value: name });
      return '<section class="med" data-k="med-' + esc(name) + '"><h3>' + esc(name) + '</h3>' + (warn ? '<p class="not-yet' + (daily ? ' done' : '') + '">' + icon(daily ? 'tick' : 'today') + esc(warn) + '</p>' : '') +
        '<p class="soft">' + esc(last + (!daily && c.count ? ' ' + W.plural(c.count, 'dose') + ' in ' + (isNow ? 'the last' : 'those') + ' 24 hours.' : '')) + '</p>' + (daily ? '' : V.ageNote({ name: name }, now)) + act +
        (listed ? '' : btn('btn flat', 'med-remember', 'Set its gap from the packet', { name: name })) + '</section>';
    };
    const typed = (d.other || '').trim(), known = typed && st.meds.map(m => m.name).concat(V.unlisted(now)).some(n => n.toLowerCase() === typed.toLowerCase());
    return { title: 'Medicine', body: '<div class="k-meds">' + whenField(d, now, 'When?', [10, 30, 60]) + st.meds.map(m => card(m.name, m.daily, true)).join('') + V.unlisted(now).map(n => card(n, false, false)).join('') +
      '<section class="med" data-k="other">' + field('med-other', 'Something else', '<input type="text" id="med-other" data-draft="other" maxlength="40" autocomplete="off" data-enter="med-other" value="' + esc(d.other || '') + '">') +
        (known ? '<p class="soft">That one is already here, just above.</p>' : V.ageNote({ name: typed }, now) + btn('btn flat', 'med-other', 'Log it')) + '</section></div>' +
      '<p class="soft">Always check the dose on the packet. If you’re unsure, ask a pharmacist or call 111.</p>' };
  }

  // You write them. No checklist, no ages, nothing to keep up.
  function note(d, now) {
    const other = V.otherName(), k = d.kind || '';
    const kinds = [['', 'A note', 'What happened?', 'It shows on the day, and on the health visitor’s summary.', 'Save note'],
      ['first', 'A first time', 'What was the first?', 'Kept in Memories, and on the health visitor’s summary.', 'Save this first'],
      ['day', 'Line of the day', 'One line about today', 'Kept in Memories.', 'Save the line'],
      ['for', 'For ' + other, 'A line for ' + other, cap(other) + ' sees it at the top of the app for a day.', 'Leave it for ' + other]];
    const c = kinds.find(x => x[0] === k) || kinds[0], past = d.day && d.day !== today(now);
    return { title: c[1], body: '<div class="chips two">' + kinds.filter(x => !past || x[0] !== 'for').map(x => pick({ kind: k }, 'kind', x[0], esc(x[1]))).join('') + '</div>' +
      '<div class="field"><label for="note-text">' + esc(c[2]) + '</label><textarea id="note-text" data-draft="text" rows="3" maxlength="900">' + esc(d.text || '') + '</textarea><p class="soft">' + esc(c[3]) + '</p></div>' + (past ? whenField(d, now, 'What time?', []) : ''),
      foot: btn('btn solid', 'note-save', esc(c[4])) };
  }

  function add(d, now) {
    const items = [['feed', 'feed', 'Breastfeed', 'feed-add', { kind: 'breast' }], ['feed', 'bottle', 'Bottle', 'feed-add', { kind: 'bottle' }], ['nappy', 'nappy', 'Nappy', 'nappy-open', {}], ['sleep', 'moon', 'Sleep', 'sleep-open', { mode: 'done' }], ['meds', 'meds', 'Medicine', 'meds-open', {}],
      ['note', 'note', 'Note', 'note-open', {}], ['note', 'star', 'First time', 'note-open', { kind: 'first' }], ['note', 'book', 'Line of the day', 'note-open', { kind: 'day' }]].filter(x => x[0] === 'note' || V.tracking(x[0]));
    return { title: d.day && d.day !== today(now) ? 'Add to ' + W.dayLabel(d.day, now).replace('Yesterday', 'yesterday') : 'Add something', body: '<div class="add-grid">' + items.map(x => btn('add-item k-' + x[0], x[3], icon(x[1]) + '<span>' + x[2] + '</span>', Object.assign({ day: d.day || '' }, x[4]))).join('') + '</div>' };
  }

  // ---------- Changing an entry ----------

  // The draft starts as what's saved; Save writes only what's different
  function editDraft(e, now) {
    const d = { id: e.id, at: clock(e.t), was: {} };
    if (e.type === 'awake') { const s = W.sleeps(V.evs(), now).find(x => x.awake && x.awake.id === e.id); if (s) { d.pair = s.asleep.id; d.from = clock(s.from); d.to = clock(s.to); d.at = d.to; } }
    if (e.type === 'nappy') d.detail = e.detail;
    if (e.type === 'feed' && (e.kind || 'breast') === 'breast') { d.sides = (e.sides || []).map(s => s.side).join('-') || 'left'; d.mins = O.feedMinutes(e); }
    if (e.type === 'feed' && e.kind === 'bottle') d.ml = e.ml || '';
    if (e.type === 'note') d.text = e.note || '';
    Object.keys(d).forEach(k => { if (k !== 'was') d.was[k] = d[k]; });
    return d;
  }

  function edit(d, now) {
    const e = V.evs().find(x => x.id === d.id);
    if (!e) return { title: 'Gone', body: '<p>That entry was removed on another phone.</p>', foot: btn('btn solid', 'sheet-close', 'OK') };
    const l = W.eventLine(e) || { text: e.type, kind: '' }, me = S.mySource(), who = V.whoName(e.source);
    let body = '', title = l.kind === 'note' ? l.label : e.type === 'feed' ? 'Feed' : l.text;
    if (d.pair) {
      const s = W.sleeps(V.evs(), now).find(x => x.awake && x.awake.id === e.id);
      title = 'Sleep';
      if (s) { const from = W.nearestTime(s.from, d.from || clock(s.from), now), to = W.nearestTime(s.to, d.to || clock(s.to), now);
        body += group('Fell asleep', timeBox('from', 'Fell asleep', d.from)) + group('Woke up', timeBox('to', 'Woke up', d.to)) + '<p class="sum">' + (!d.from || !d.to ? 'Pick both times.' : to <= from ? 'Waking up has to be after falling asleep.' : esc(sleepClash(from, to, d.pair, now)) || 'Slept <b>' + duration((to - from) / MIN) + '</b>') + '</p>'; }
    } else {
      if (e.type === 'nappy') body += group('What kind?', '<div class="chips three">' + ['wet', 'dirty', 'both'].map(x => pick(d, 'detail', x, x === 'both' ? 'Both' : nappyWord(x))).join('') + '</div>');
      if (d.sides != null) body += group('Which side?', '<div class="chips two">' + (SIDES.some(x => x[0] === d.was.sides) ? SIDES : SIDES.concat([[d.was.sides, d.was.sides.split('-').map(sideName).join(', then ')]])).map(x => pick(d, 'sides', x[0], x[1])).join('') + '</div>') + group('How long in total?', numberBox(d, 'mins', 'Minutes', 'min', 5, 300));
      if (d.ml != null) body += group('How much?', numberBox(d, 'ml', 'Amount in millilitres', 'ml', 10, 500));
      if (e.type === 'note') body += '<div class="field"><label for="note-text">Your words</label><textarea id="note-text" data-draft="text" rows="3" maxlength="900">' + esc(d.text) + '</textarea></div>';
      const day = W.dayLabel(O.londonDayStart(e.t), now);
      body += group((e.type === 'feed' || e.type === 'feed_start' ? 'Started at' : 'Time') + (day === 'Today' ? '' : ', ' + (day === 'Yesterday' ? 'yesterday' : day)), timeBox('at', 'Time', d.at));
    }
    const canThank = e.source && who !== 'you' && e.source !== 'device' && e.type !== 'note';
    const thanked = (V.thanksByRef().get(e.id) || []).some(t => t.source === me);
    body = (who ? '<p class="soft by">' + esc(cap((e.type === 'note' ? 'written' : 'logged') + ' by ' + who)) + (canThank && thanked ? ' · you said thanks' : '') + '</p>' : '') +
      (canThank && !thanked ? btn('btn flat', 'thanks', icon('heart') + 'Say thanks to ' + esc(who)) : '') + body;
    const same = Object.keys(d.was).every(k => String(d[k]) === String(d.was[k]));
    return { title: title, body: body, foot: '<div class="pair">' + btn('btn flat', 'event-remove', 'Remove') + (same ? btn('btn solid', 'sheet-close', 'Done') : btn('btn solid', 'event-save', 'Save')) + '</div>' };
  }

  // A plain yes/no question before something that can't be undone
  const ask = d => ({ title: d.title, body: '<p>' + d.text + '</p>', foot: '<div class="stack">' + btn('btn solid amber', d.action, esc(d.yes), d.data) + btn('btn flat', 'sheet-close', esc(d.no || 'Cancel')) + '</div>' });

  window.Sheets = { nappy, sleep, sleepTimes, sleepClash, feed, earlier, meds, note, add, edit, editDraft, ask, pickedTime };
})();
