/* =====================================================================
   The Tiny Overlord — things to print and keep
   The health visitor summary, the story of the first weeks, and the spreadsheet copy.
   ===================================================================== */
(function () {
  'use strict';

  const O = window.Overlord, S = window.Store, W = window.Words, V = window.Screens;
  const { MIN, HOUR, DAY, esc, clock, duration, plural, fullDate, ymd } = W;

  const pct = (x, total) => (Math.max(0, Math.min(1, x / total)) * 100).toFixed(2) + '%';
  const fullDay = d => fullDate(d.start + HOUR).replace(/ \d{4}$/, '');
  const by = source => (V.whoName(source) === 'you' ? S.settings.who : V.whoName(source));
  const born = () => (S.settings.birthDate ? Date.parse(S.settings.birthDate + 'T12:00:00Z') : NaN);

  // One bar per day, midnight to midnight
  function bars(days, now, what, valueText) {
    return '<div class="p-axis">' + ['00:00', '06:00', '12:00', '18:00'].map((t, i) => '<span style="left:' + i * 25 + '%">' + t + '</span>').join('') + '</div>' +
      days.map(d => {
        const len = d.end - d.start;
        return '<div class="p-day"><div class="p-dayhead"><b>' + esc(W.dayNum(d.start + HOUR)) + '</b><span>' + esc(d.logged ? valueText(d) : 'Nothing logged') + '</span></div><div class="p-track">' +
          (what === 'feeds' ? d.feedBlocks : d.sleepBlocks).map(b => '<i class="' + what + (b.kind === 'bottle' ? ' bottle' : '') + '" style="left:' + pct(b.from - d.start, len) + ';width:' + pct(b.to - b.from, len) + '"></i>').join('') + '</div></div>';
      }).join('');
  }
  const bottles = d => (d.bottleFeeds ? ' (' + plural(d.bottleFeeds, 'bottle') + (d.bottleMl ? ', ' + d.bottleMl + ' ml' : '') + ')' : '');

  // Which days: { from, to } as London day starts
  function visitorRange(now) {
    const v = V.visitor, today = O.londonDayStart(now);
    if (v.days === 'pick' && v.from && v.to) {
      let from = Math.min(W.dayOf(v.from), today), to = Math.min(W.dayOf(v.to), today);
      if (from > to) [from, to] = [to, from];
      return { from: from, to: to, exact: true };
    }
    if (v.days === 'since' && S.settings.lastPrinted) return { from: O.londonDayStart(S.settings.lastPrinted), to: today, exact: true };
    return { from: W.addDays(today, 1 - (v.days === 14 ? 14 : 7)), to: today, exact: false };
  }

  function visitorSummary(all, range, now) {
    const n = Math.max(1, Math.min(120, Math.round((range.to - range.from) / DAY) + 1));
    const days = V.reallyLogged(O.daySummaries(all, { now: now, days: n, end: range.to + 12 * HOUR }));
    // For "last 7 days", don't start with empty days from before the app was used
    if (!range.exact) while (days.length > 1 && !days[0].logged) days.shift();
    const first = days[0], last = days[days.length - 1];
    const name = S.settings.babyName || 'Baby';
    const best = O.longestSleep(all, first.start, last.end, now);
    const rows = days.map(d => '<tr><th scope="row">' + esc(fullDay(d)) + '</th>' + (d.logged
      ? '<td>' + d.feeds + esc(bottles(d)) + '</td><td>' + d.wet + '</td><td>' + d.dirty + '</td><td>' + (d.sleepMinutes ? duration(d.sleepMinutes) : '–') + '</td><td>' + (d.longestSleep ? duration(d.longestSleep) : '–') + '</td>'
      : '<td colspan="5">Nothing logged</td>') + '</tr>').join('');
    const meds = days.filter(d => d.meds.length).map(d => {
      const byName = {};
      d.meds.forEach(m => { (byName[m.name] = byName[m.name] || []).push(clock(m.t)); });
      return '<li><b>' + esc(fullDay(d)) + ':</b> ' + Object.keys(byName).map(k => esc(k) + ' at ' + byName[k].join(', ')).join('; ') + '</li>';
    }).join('');
    const notes = days.reduce((a, d) => a.concat(d.notes.filter(x => x.kind !== 'day').map(x => Object.assign({ day: d }, x))), [])
      .map(x => '<li><b>' + esc(fullDay(x.day)) + ', ' + clock(x.t) + ':</b> ' + (x.kind === 'first' ? 'First time: ' : '') + esc(x.note) + (x.source ? ' <span class="p-soft">(' + esc(by(x.source)) + ')</span>' : '') + '</li>').join('');
    const key = items => '<p class="p-key">' + items.map(i => '<span><i class="' + i[0] + '"></i>' + i[1] + '</span>').join('') + '</p>';
    return '<header><h1>' + esc(name) + ': feeds, nappies and sleep</h1><p class="p-soft">' + (isFinite(born()) ? 'Born ' + esc(fullDate(born())) + ' · ' + esc(W.ageText(S.settings.birthDate, now).toLowerCase()) + ' · ' : '') +
        plural(days.length, 'day') + ': ' + esc(W.rangeText(first.start, last.start)) + '</p></header>' +
      '<table><thead><tr><th scope="col">Day</th><th scope="col">Feeds</th><th scope="col">Wet nappies</th><th scope="col">Dirty nappies</th><th scope="col">Sleep</th><th scope="col">Longest sleep</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (best ? '<p><b>Longest sleep in these days:</b> ' + duration(best.minutes) + ', from ' + clock(best.from) + ' on ' + esc(W.dayNum(best.from)) + (best.open ? ', still asleep.' : ' to ' + clock(best.to) + '.') + '</p>' : '') +
      '<h2>Sleep each day</h2>' + bars(days, now, 'sleep', d => (d.sleepMinutes ? duration(d.sleepMinutes) + ' asleep' : 'No sleep logged')) +
      '<h2>Feeds each day</h2>' + key([['feeds', 'Breastfeed'], ['feeds bottle', 'Bottle']]) + bars(days, now, 'feeds', d => (d.feeds ? plural(d.feeds, 'feed') + bottles(d) : 'No feeds logged')) +
      '<h2>Medicine given</h2>' + (meds ? '<ul>' + meds + '</ul>' : '<p>None logged.</p>') + '<h2>Notes</h2>' + (notes ? '<ul>' + notes + '</ul>' : '<p>None.</p>') +
      '<footer>Logged at home by ' + esc(name === 'Baby' ? 'the' : name + '’s') + ' parents with The Tiny Overlord. UK times. Made ' + esc(fullDate(now)) + ' at ' + clock(now) + '.</footer>';
  }

  // Memories and a few plain totals. Nothing compared with anyone, no scores.
  function story(all, now) {
    const evs = O.effectiveEvents(all).filter(e => e.t <= now && (e.type !== 'note' || O.isStoryNote(e)) && e.type !== 'device_pages');
    const name = S.settings.babyName || 'our baby', first = evs.length ? evs[0].t : now;
    const days = Math.max(1, Math.round((O.londonDayStart(now) - O.londonDayStart(first)) / DAY) + 1);
    const count = type => evs.filter(e => e.type === type).length;
    const sleepHours = Math.round(O.sleepPeriods(evs, now).reduce((a, p) => a + (p.to - p.from), 0) / HOUR);
    const best = O.longestSleep(all, first, now, now);
    const list = (title, kind) => { const l = evs.filter(e => e.kind === kind); return l.length ? '<h2>' + title + '</h2><ul>' + l.map(e => '<li><b>' + esc(fullDate(e.t)) + ':</b> ' + esc(e.note) + '</li>').join('') + '</ul>' : ''; };
    const people = Array.from(new Set(evs.map(e => e.source).filter(x => /^app-/.test(x || '')))).map(by);
    return '<div class="p-story"><header><h1>The story of ' + esc(name) + '’s first ' + (days === 1 ? 'day' : days < 14 ? days + ' days' : Math.round(days / 7) + ' weeks') + '</h1>' +
        '<p class="p-soft">' + (isFinite(born()) ? 'Born ' + esc(fullDate(born())) + '. ' : '') + 'From ' + esc(fullDate(first)) + ' to ' + esc(fullDate(now)) + '.</p></header>' +
      '<h2>Together you looked after ' + esc(name) + ' through</h2><ul class="p-big"><li><b>' + count('feed') + '</b> feeds</li><li><b>' + count('nappy') + '</b> nappies</li><li><b>' + sleepHours + ' hours</b> of sleep (theirs, not yours)</li>' + (count('meds') ? '<li><b>' + count('meds') + '</b> doses of medicine</li>' : '') + '</ul>' +
      (best ? '<p>The longest sleep was <b>' + duration(best.minutes) + '</b>, on ' + esc(fullDate(best.from)) + '.</p>' : '') +
      (list('First times', 'first') || '<h2>First times</h2><p>None written down. There were lots.</p>') + list('Lines of the day', 'day') +
      '<footer>Made with love, and not much sleep, by ' + esc(people.length ? people.join(' and ') : 'two tired parents') + '. Kept with The Tiny Overlord.</footer></div>';
  }

  function show(html, title) {
    const was = document.title;
    document.querySelector('#print').innerHTML = html;
    document.title = title;            // the PDF's file name
    const done = () => { document.title = was; document.querySelector('#print').innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  // Every entry as a spreadsheet file. The last column keeps the whole entry, so nothing is lost.
  function csv(all) {
    const cols = ['day', 'time', 'what', 'who', 'id', 'type', 'side', 'minutes', 'detail', 'name', 'note', 'source', 'ref', 'json'];
    // A leading ' stops a spreadsheet treating what someone typed as a formula
    const cell = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const rows = all.slice().sort((a, b) => Date.parse(a.time) - Date.parse(b.time)).map(e => {
      const t = Date.parse(e.time), l = W.eventLine(e);
      return [ymd(t), clock(t), l ? l.text : e.type, by(e.source), e.id, e.type, e.side, e.minutes, e.detail, e.name, e.note, e.source, e.ref, JSON.stringify(e)].map(cell).join(',');
    });
    return '\ufeff' + cols.join(',') + '\r\n' + rows.join('\r\n') + '\r\n';
  }
  function save(text, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  window.Print = { visitorRange, visitorSummary, story, show, csv, save };
})();
