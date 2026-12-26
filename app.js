/* =====================================================================
   The Tiny Overlord — what happens when you tap
   Everything that logs, changes or saves something is in here.
   ===================================================================== */
(function () {
  'use strict';

  const O = window.Overlord, S = window.Store, W = window.Words, V = window.Screens, Sh = window.Sheets, P = window.Print, UI = window.UI;
  const { $, draw, go, openSheet, drawSheet, closeSheet, toast, buzz } = UI;
  const { MIN, HOUR, DAY, clock, duration, cap, sideName, nappyWord, plural } = W;

  // ---------- Drawing ----------

  const wide = matchMedia('(min-width: 900px)');
  const phoneDark = matchMedia('(prefers-color-scheme: dark)');

  function applyLook(mood) {
    const pref = S.settings.theme, h = O.londonHour(Date.now()), root = document.documentElement;
    const t = pref === 'day' || pref === 'night' ? pref : pref === 'system' ? (phoneDark.matches ? 'night' : 'day') : (h >= 19 || h < 7 ? 'night' : 'day');
    if (root.dataset.theme !== t) root.dataset.theme = t;
    if (root.dataset.mood !== mood) root.dataset.mood = mood;
    // The phone's own status bar carries on the colour at the top of the screen
    const colour = getComputedStyle(root).getPropertyValue(mood ? '--stage' : '--bg').trim();
    if ($('#theme-color').content !== colour) $('#theme-color').content = colour;
  }

  // Whatever goes wrong in a screen, the log must stay in reach
  function render() {
    try { drawAll(); }
    catch (err) {
      console.error(err);
      $('#view')._html = null;
      $('#view').innerHTML = '<div class="empty"><p class="strong">This screen didn’t load</p><p class="soft">Your entries are still saved. Try again, or save a copy first.</p><div class="stack" style="margin-top:16px"><button class="btn solid" data-action="reload">Try again</button><button class="btn flat" data-action="download">Save a copy</button></div></div>';
    }
  }
  function drawAll() {
    const now = Date.now(), r = UI.route, base = r.split('/')[0], arg = r.split('/')[1];
    const ready = S.settings.who && V.welcome.step !== 2;
    let html, mood = '';
    if (!ready) html = V.viewWelcome(now);
    else if (base === 'today') html = V.viewToday(now, arg);
    else if (base === 'week') html = V.viewWeek(now, Number(arg) || 0);
    else if (base === 'memories') html = V.viewMemories(now);
    else if (base === 'visitor') html = V.viewVisitor(now);
    else if (base === 'settings') html = arg && V.PAGES[arg] ? V.PAGES[arg](now) : V.viewSettings(now);
    else {
      const n = V.viewNow(now);
      mood = n.mood; html = n.html;
      // On a computer there's room for the day so far, next to it
      if (wide.matches) html = '<div class="main-col" data-k="main">' + html + '</div><aside class="side-col" data-k="aside" aria-label="Today so far"><h2>Today so far</h2><div class="flow">' + V.dayBody(O.londonDayStart(now), now) + '</div></aside>';
    }
    draw($('#view'), html);
    $('#view').className = ready ? 'view-' + base : 'view-welcome';
    document.body.classList.toggle('plain', !ready);
    applyLook(mood);
    const tab = { memories: 'week', visitor: 'week' }[base] || base;
    document.querySelectorAll('#tabs button').forEach(b => { if (b.dataset.to === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('#tabs [data-to="settings"]').classList.toggle('look', S.connected() && !!(S.status.fault || S.refused.length));
    const mini = ready && base !== 'now' ? V.miniBar(now) : '';
    draw($('#mini'), mini);
    document.body.classList.toggle('has-mini', !!mini);
    drawSheet();
    if (ready) autoCloseFeed(now);
  }

  // Draw once per moment, however many things changed in it
  let queued = false;
  function redraw() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; render(); });
  }

  // Running clocks tick every second; the rest of the screen refreshes when a minute turns
  let minute = '';
  function tick() {
    const now = Date.now();
    document.querySelectorAll('[data-since]').forEach(el => { const t = W.ticking(now - Number(el.dataset.since)); if (el.textContent !== t) el.textContent = t; });
    // A feed's own minutes turn at a different second from the clock's
    const r = S.settings.who && running(), turn = Math.floor(now / MIN) + (r ? ':' + r.segments.map(s => Math.floor((now - s.from) / MIN)).join() : '');
    if (turn !== minute) { minute = turn; render(); }
  }

  // A feed left running for 90 minutes is closed for you, and flagged to check
  const autoClosed = new Set();
  function autoCloseFeed(now) {
    const r = V.state(now).feedRunning;
    if (!r || !r.overdue || autoClosed.has(r.id)) return;
    // Someone just corrected the start time, so someone is here: leave it to them for a while
    if (S.allEvents().some(e => e.type === 'edit' && e.ref === r.id && now - Date.parse(e.time) < 30 * MIN)) return;
    autoClosed.add(r.id);
    const done = O.finishFeed(r, r.start + O.FEED_AUTO_CLOSE_MIN * MIN);
    // After this draw finishes, so we don't redraw in the middle of drawing
    setTimeout(() => S.log({ type: 'feed', ref: r.id, time: r.start, kind: 'breast', sides: even(done.sides, done.minutes), minutes: done.minutes, check: true, detail: 'auto-closed' }), 0);
  }

  // ---------- Logging, with a friendly receipt ----------

  const find = id => V.evs().find(e => e.id === id);
  const running = () => V.state(Date.now()).feedRunning;

  function undo(ids, message) {
    const made = S.log([].concat(ids).map(id => ({ type: 'undo', ref: id })));
    buzz();
    toast(message || 'Undone');
    return made;
  }

  // kind: which warm words go above the facts. Leave out for none.
  function logAndTell(partial, message, kind) {
    buzz();
    const twin = twinOf(partial), now = Date.now();
    if (kind) cheer();
    const e = S.log(partial);
    // Did the other parent just log the same thing? Say so, with Undo right there. No extra tap.
    const also = twin ? '. ' + cap(V.whoName(twin.source)) + ' logged one at ' + clock(twin.t) + ' too' : '';
    toast(message + ', ' + W.when(Date.parse(e.time), now) + also, { words: W.kindWords(kind), actions: [
      { label: 'Undo', fn: () => undo(e.id) }, { label: 'Change', fn: () => openEdit(e.id) }] });
    return e;
  }
  // The same kind of entry, by someone else, within 10 minutes: probably the same nappy or feed
  function twinOf(p) {
    if (p.type !== 'nappy' && p.type !== 'feed') return null;
    const t = p.time != null ? Number(p.time) : Date.now(), me = S.mySource();
    return V.evs().filter(e => e.type === p.type && e.source && e.source !== me && Math.abs(e.t - t) <= 10 * MIN).pop() || null;
  }
  // The Overlord is pleased for a moment
  let cheering = null;
  function cheer() {
    V.app.happy = true;
    clearTimeout(cheering);
    cheering = setTimeout(() => { V.app.happy = false; redraw(); }, 2600);
  }
  const openEdit = id => { const e = find(id); if (e) openSheet(Sh.edit, Sh.editDraft(e, Date.now())); };

  // Removing a finished feed must remove its start too, or the timer would start running again.
  // Removing a sleep removes both ends.
  function removeEvent(id) {
    const e = find(id);
    if (!e) return;
    const ids = [id], d = UI.sheet && UI.sheet.draft;
    if (e.type === 'feed' && e.ref && S.allEvents().some(x => x.id === e.ref)) {
      ids.push(e.ref);
      // Two phones may both have finished it. Remove every copy, or the other one shows up.
      S.allEvents().forEach(x => { if (x.type === 'feed' && x.ref === e.ref && x.id !== id) ids.push(x.id); });
      V.evs().forEach(x => { if (x.type === 'feed_switch' && x.t >= e.t && x.t <= O.feedEnd(e) + MIN) ids.push(x.id); });
    }
    if (d && d.pair) ids.push(d.pair);
    closeSheet();
    const undone = undo(ids);
    toast('Removed', { actions: [{ label: 'Bring it back', fn: () => undo(undone.map(u => u.id), 'It’s back') }] });
  }

  function saveEdit(d) {
    const now = Date.now(), e = find(d.id);
    if (!e) return closeSheet();
    const changed = k => String(d[k]) !== String(d.was[k]);
    const edits = [], patch = {};
    if (['at', 'from', 'to'].some(k => k in d.was && !d[k])) return toast('Pick a time');
    if (d.pair) {
      const s = W.sleeps(V.evs(), now).find(x => x.awake && x.awake.id === e.id);
      if (!s) return closeSheet();
      const from = changed('from') ? W.nearestTime(s.from, d.from, now) : s.from, to = changed('to') ? W.nearestTime(s.to, d.to, now) : s.to;
      const clash = to <= from ? 'Waking up has to be after falling asleep.' : Sh.sleepClash(from, to, d.pair, now);
      if (clash) return toast(clash);
      if (changed('from')) edits.push({ type: 'edit', ref: d.pair, patch: { time: new Date(from).toISOString() } });
      if (changed('to')) edits.push({ type: 'edit', ref: e.id, patch: { time: new Date(to).toISOString() } });
    } else {
      if (changed('at') && d.at) patch.time = new Date(W.nearestTime(e.t, d.at, now)).toISOString();
      if (d.detail !== undefined && changed('detail')) patch.detail = d.detail;
      if (d.sides != null && (changed('sides') || changed('mins'))) {
        const mins = whole(d.mins, 300);
        if (!mins) return toast('How many minutes?');
        const total = O.feedMinutes(e) || 1;
        // Same sides: keep their shares. Different sides: split evenly.
        patch.sides = changed('sides') || !(e.sides || []).length ? split(d.sides, mins) : even(e.sides.map(s => ({ side: s.side, minutes: s.minutes * mins / total })), mins);
        patch.minutes = mins; patch.check = false;
      }
      if (d.ml != null && changed('ml')) { patch.ml = whole(d.ml, 500); if (!patch.ml) return toast('How many ml?'); }
      if (d.text != null && changed('text')) { patch.note = d.text.trim(); if (!patch.note) return toast('Write something, or tap Remove'); }
      if (Object.keys(patch).length) edits.push({ type: 'edit', ref: e.id, patch: patch });
    }
    closeSheet();
    if (!edits.length) return;
    const made = S.log(edits);
    buzz();
    toast('Changed', { actions: [{ label: 'Undo', fn: () => undo(made.map(x => x.id), 'Put back') }] });
  }
  const whole = (v, max) => { const n = Math.round(Number(v)); return n >= 1 ? Math.min(n, max) : 0; };
  // Whole minutes that add up to the total
  function even(sides, total) {
    const out = sides.map(s => ({ side: s.side, minutes: Math.round(s.minutes) }));
    if (out.length) out[out.length - 1].minutes = Math.max(0, total - out.slice(0, -1).reduce((a, s) => a + s.minutes, 0));
    return out;
  }
  const split = (order, total) => { const s = String(order).split('-'); return even(s.map(x => ({ side: x, minutes: total / s.length })), total); };

  function saveMeds(list) {
    list = list.map(m => (m.daily ? { name: m.name, daily: true } : { name: m.name, gapHours: m.gapHours, maxPer24: m.maxPer24 }));
    const note = JSON.stringify(list);
    if (note.length > 1000) return toast('That’s as many medicines as the list can hold');
    S.setSettings({ meds: list });
    // Once shared, always shared: the next phone to open gets the change
    if (V.sharedEvent('meds')) S.log({ type: 'note', kind: 'setting', name: 'meds', note: note });
  }
  // The other phone sees "José", not "Jose"
  function shareName() {
    const me = S.settings.who;
    if (me && W.cap(S.slug(me)) !== me && V.shared('name:' + S.mySource()) !== me) S.log({ type: 'note', kind: 'setting', name: 'name:' + S.mySource(), detail: me });
  }
  const setShared = (name, value) => { buzz(); S.log({ type: 'note', kind: 'setting', name: name, detail: value }); };
  const setScreens = pages => {
    buzz();
    const e = S.log({ type: 'device_pages', pages: pages });
    toast('Saved', { actions: [{ label: 'Undo', fn: () => undo(e.id) }] });
  };

  // Shared settings are entries too, and phones and the backend only look back 45 days. So once
  // one is a month old, log it again; otherwise it would quietly go back to how it began.
  let renewed = false;
  function renewSettings() {
    if (renewed || !S.connected() || !S.status.lastSync || S.status.error) return;
    renewed = true;
    const old = Date.now() - 30 * DAY, latest = new Map();
    V.evs().forEach(e => { if (e.type === 'device_pages') latest.set('pages', e); if (e.type === 'note' && e.kind === 'setting') latest.set(e.name, e); });
    const again = Array.from(latest.values()).filter(e => e.t < old).map(e => (e.type === 'device_pages' ? { type: e.type, pages: e.pages } : { type: 'note', kind: 'setting', name: e.name, detail: e.detail, note: e.note }));
    if (again.length) S.log(again);
  }

  // Get everything the backend has, however old. Tells you if it can't.
  async function everything(busy) {
    toast(busy, { ms: 25000 });
    try { return await S.fetchEverything(); }
    catch (e) { toast(S.status.online ? 'Couldn’t reach the backend. Try again in a minute.' : 'You’re offline. Try again when you have signal.'); return null; }
  }
  async function loadMemories() {
    if (!S.connected() || S.hasArchive || V.memories.state === 'loading') return;
    V.memories.state = 'loading'; redraw();
    try { await S.fetchEverything(); V.memories.state = ''; } catch (e) { V.memories.state = 'part'; }
    redraw();
  }

  function example() {
    S.log(window.Example.make());
    V.away.since = Date.now() - 6 * HOUR;
  }

  // Connect to a backend: check it answers before switching to it
  async function connect(to, button) {
    const say = t => { const n = $('#connect-note'); if (n) n.textContent = t; else if (t) toast(t); };
    if (button) { button.setAttribute('aria-busy', 'true'); button.disabled = true; }
    say('');
    const problem = navigator.onLine ? await S.tryBackend(to) : 'offline';
    if (button) { button.removeAttribute('aria-busy'); button.disabled = false; }
    if (problem !== 'offline' && problem !== 'unreachable') keep('joining', null);
    if (problem) {
      say({ key: 'That address works, but the key is wrong. Copy the link again from the other phone.', offline: 'You’re offline. Try again when you have signal.' }[problem] || 'Nothing answered at that address. Check it, or copy the link again.');
      return false;
    }
    const patch = { apiUrl: to.apiUrl, token: to.token };
    if (to.babyName && !S.settings.babyName) patch.babyName = to.babyName;
    if (to.birthDate && !S.settings.birthDate) patch.birthDate = to.birthDate;
    S.setSettings(patch);
    toast('Connected. Both phones now share one log.', { icon: 'tick' });
    return true;
  }

  // ---------- Taps ----------

  const draft = () => (UI.sheet ? UI.sheet.draft : {});
  const change = patch => { Object.assign(draft(), patch); drawSheet(); };
  const dayOf = b => (b.dataset.day ? Number(b.dataset.day) : 0);

  const actions = {
    'go': b => go(b.dataset.to),
    'back': b => go(b.dataset.to, { replace: true }),
    'sheet-close': () => closeSheet(),
    'draft': b => {
      const k = b.dataset.key, v = b.dataset.value;
      const patch = { [k]: /^\d+$/.test(v) ? Number(v) : v };
      if (k === 'ago' && v === 'at') patch.at = clock(Date.now());
      change(patch);
    },
    'nudge': b => {
      const k = b.dataset.key, by = Number(b.dataset.by), v = draft()[k];
      if (/^\d\d:\d\d$/.test(v || '')) { const m = (Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) + by + 1440) % 1440; return change({ [k]: String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') }); }
      const max = k === 'ml' ? 500 : 300, n = Number(v) || 0;
      change({ [k]: Math.max(1, Math.min(max, n === 1 && by > 0 ? by : n + by)) });
    },

    // The pill in the corner: check for the other phone's entries right now
    'sync-now': async () => {
      if (S.status.unsaved) return go('now');
      if (!S.connected()) return go('settings/sharing');
      if (S.refused.length || S.status.fault) go('settings/sharing');
      if (!S.status.online) return toast('You’re offline. Everything is saved here, and sends itself later.');
      toast('Checking…', { ms: 25000 });
      await S.sync({ full: true });
      const s = S.status, seen = s.backend.seen || {};
      const k = Object.keys(seen).filter(x => /^app-/.test(x) && x !== S.mySource()).sort((a, b) => seen[b] - seen[a])[0];
      if (s.fault) toast('Not sharing yet. Your entries are safe here.');
      else if (s.error) toast('Couldn’t connect just now. Everything is saved on this phone.');
      else toast('Up to date' + (k ? '. ' + V.deviceName(k) + ' checked ' + W.ago(seen[k], Date.now()) + '.' : ''), { icon: 'tick' });
    },
    'save-again': () => { S.setSettings({}); if (S.saveAll()) toast('Saving works again', { icon: 'tick' }); else toast('Still full. Try clearing photos or apps you don’t use.'); },
    'reload': () => location.reload(),
    'doses-seen': b => { V.app.seenDoses = V.app.seenDoses.concat(b.dataset.id).slice(-20); keep('seenDoses', V.app.seenDoses); redraw(); },
    'fetch-older': async () => { if (await everything('Getting older days…')) toast('Older days are here now', { icon: 'tick' }); redraw(); },
    'away-open': () => { V.away.open = !V.away.open; redraw(); },
    'away-done': () => { V.away.since = 0; V.away.open = false; S.setSettings({ lastSeen: Date.now() }); },

    'feed-start': b => {
      if (running()) return;
      logAndTell({ type: 'feed_start', side: b.dataset.side }, sideName(b.dataset.side) + ' side', 'feed_start');
      window.scrollTo({ top: 0 });
    },
    'feed-side': b => {
      const r = running();
      if (!r || r.side === b.dataset.side) return;
      buzz();
      const e = S.log({ type: 'feed_switch', side: b.dataset.side });
      toast('Switched to ' + sideName(b.dataset.side), { actions: [{ label: 'Undo', fn: () => undo(e.id) }] });
    },
    'feed-finish': () => {
      const r = running();
      if (!r) return;
      const done = O.finishFeed(r, Date.now());
      cheer();
      const e = S.log({ type: 'feed', ref: r.id, time: r.start, kind: 'breast', sides: even(done.sides, done.minutes), minutes: done.minutes });
      buzz();
      toast(duration(done.minutes) + '. ' + sideName(O.opposite(done.sides[0].side)) + ' side next.', { words: W.kindWords('feed'), actions: [{ label: 'Undo', fn: () => undo(e.id, 'Still feeding') }, { label: 'Change', fn: () => openEdit(e.id) }] });
    },
    'feed-cancel': () => {
      const r = running();
      if (!r) return;
      const u = undo(r.id);
      toast('Feed removed', { actions: [{ label: 'Bring it back', fn: () => undo(u[0].id, 'It’s back') }] });
    },
    'feed-earlier': () => { const r = running(); if (r) openSheet(Sh.earlier, { at: clock(r.start) }); },
    'earlier-by': b => { const r = running(); if (r) moveStart(r, r.start - Number(b.dataset.mins) * MIN); },
    'earlier-save': () => { const r = running(); if (r && draft().at) moveStart(r, W.nearestTime(r.start, draft().at, Date.now())); },
    'fix-feed': b => {
      const f = V.state(Date.now()).lastFeed, m = Number(b.dataset.mins);
      if (!f) return;
      const total = O.feedMinutes(f) || 1;
      S.log({ type: 'edit', ref: f.id, patch: { minutes: m, sides: even((f.sides || []).map(s => ({ side: s.side, minutes: s.minutes * m / total })), m), check: false } });
      buzz(); toast('Thanks. Set to ' + duration(m) + '.', { icon: 'tick' });
    },
    'feed-add': b => {
      const last = V.evs().filter(e => e.type === 'feed' && e.kind === 'bottle' && e.ml).pop();
      openSheet(Sh.feed, { kind: b.dataset.kind, sides: V.state(Date.now()).nextSide, mins: 15, ml: last ? last.ml : 90, ago: 0, day: dayOf(b), at: '12:00' });
    },
    'feed-save': () => {
      const d = Object.assign({}, draft()), now = Date.now(), bottle = d.kind === 'bottle';
      const n = whole(bottle ? d.ml : d.mins, bottle ? 500 : 300);
      if (!n) return toast(bottle ? 'How many ml?' : 'How many minutes?');
      const at = Sh.pickedTime(d, now);
      closeSheet();
      logAndTell(bottle ? { type: 'feed', time: at, kind: 'bottle', ml: n } : { type: 'feed', time: at - n * MIN, kind: 'breast', minutes: n, sides: split(d.sides, n) }, bottle ? n + ' ml' : duration(n), 'feed');
    },

    'nappy-open': b => openSheet(Sh.nappy, { ago: 0, day: dayOf(b), at: '12:00' }),
    'nappy': b => { const t = Sh.pickedTime(draft(), Date.now()); closeSheet(); logAndTell({ type: 'nappy', detail: b.dataset.detail, time: t }, nappyWord(b.dataset.detail), 'nappy'); },

    'sleep': b => logAndTell({ type: b.dataset.type }, b.dataset.type === 'asleep' ? 'Asleep' : 'Awake', b.dataset.type),
    'sleep-open': b => { const now = Date.now(); openSheet(Sh.sleep, { ago: 0, day: dayOf(b), mode: b.dataset.mode || '', from: b.dataset.day && dayOf(b) !== O.londonDayStart(now) ? '13:00' : clock(now - HOUR), to: b.dataset.day && dayOf(b) !== O.londonDayStart(now) ? '14:00' : clock(now) }); },
    'sleep-save': b => {
      const now = Date.now(), t = Sh.pickedTime(draft(), now), s = V.state(now).sleep;
      if (s.since && t < s.since) return toast((s.asleep ? 'Fell asleep' : 'Woke up') + ' at ' + W.when(s.since, now) + '. Pick a time after that.');
      closeSheet();
      logAndTell({ type: b.dataset.type, time: t }, b.dataset.type === 'asleep' ? 'Asleep' : 'Awake', b.dataset.type);
    },
    'sleep-add': () => {
      const now = Date.now(), s = Sh.sleepTimes(draft(), now);
      if (s.error) return toast(s.error);
      closeSheet();
      buzz();
      const made = S.log([{ type: 'asleep', time: s.from }, { type: 'awake', time: s.to }]);
      toast('Slept ' + duration((s.to - s.from) / MIN) + ', until ' + W.when(s.to, now), { icon: 'tick', actions: [{ label: 'Undo', fn: () => undo(made.map(e => e.id)) }] });
    },

    'meds-open': b => openSheet(Sh.meds, { ago: 0, day: dayOf(b), at: '12:00' }),
    // No cheerful words for a dose logged sooner than the packet says
    'med-give': b => { const t = Sh.pickedTime(draft(), Date.now()); closeSheet(); logAndTell({ type: 'meds', name: b.dataset.name, time: t }, b.dataset.name, b.dataset.force ? '' : 'meds'); },
    'med-remember': b => { closeSheet(); go('settings/medicines'); if (!V.medicines().some(m => m.name.toLowerCase() === b.dataset.name.toLowerCase())) saveMeds(V.medicines().concat([{ name: b.dataset.name, daily: false, gapHours: 0, maxPer24: 0 }])); render(); const el = $('#med-gap-' + (V.medicines().length - 1)); if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } },
    'med-other': () => {
      const name = (draft().other || '').trim();
      if (!name) return $('#med-other').focus();
      if (V.doseCheck(name, Sh.pickedTime(draft(), Date.now()), Date.now()).last) return toast('That one is already here, just above');
      const t = Sh.pickedTime(draft(), Date.now());
      closeSheet(); logAndTell({ type: 'meds', name: name, time: t }, name, 'meds');
    },

    // A half-written note survives the app being closed
    'note-open': b => { const saved = keep('note') || {}; openSheet(Sh.note, { kind: b.dataset.kind || saved.kind || '', text: saved.text || '', day: dayOf(b), at: '12:00' }); $('#note-text').focus(); },
    'note-save': () => {
      const d = Object.assign({}, draft()), text = (d.text || '').trim(), kind = d.kind || '';
      if (!text) return $('#note-text').focus();
      const e = { type: 'note', note: text, time: Sh.pickedTime(d, Date.now()) };
      if (kind) e.kind = kind;
      if (kind === 'for') e.name = V.otherName();
      keep('note', null);
      closeSheet(); buzz();
      const made = S.log(e);
      toast({ first: 'Saved in Memories', day: 'Saved in Memories', for: 'Left for ' + e.name }[kind] || 'Note saved', { icon: { first: 'star', day: 'book', for: 'heart' }[kind] || 'note', actions: [{ label: 'Undo', fn: () => undo(made.id) }] });
    },
    'add-open': b => openSheet(Sh.add, { day: dayOf(b) }),

    'event-open': b => openEdit(b.dataset.id),
    'event-save': () => saveEdit(draft()),
    'event-remove': () => removeEvent(draft().id),
    'thanks': () => { const e = find(draft().id); if (!e) return; buzz(); S.log({ type: 'note', kind: 'thanks', ref: e.id }); toast(cap(V.whoName(e.source)) + ' will see it', { icon: 'heart' }); },

    'visitor-days': b => {
      const v = b.dataset.days, now = Date.now();
      V.visitor.days = /^\d+$/.test(v) ? Number(v) : v;
      if (v === 'pick' && !V.visitor.from) { V.visitor.from = W.ymd(now - 13 * DAY); V.visitor.to = W.ymd(now); }
      redraw();
    },
    'print': async () => {
      const now = Date.now(), range = P.visitorRange(now);
      // This phone keeps 45 days. Older than that: ask the backend.
      const all = S.connected() && range.from < now - 44 * DAY ? await everything('Getting the older days…') : S.allEvents();
      if (!all) return;
      UI.hideToast();
      P.show(P.visitorSummary(all, range, now), (S.settings.babyName || 'Baby') + ' summary ' + W.ymd(now));
      S.setSettings({ lastPrinted: now });
    },
    'story': async () => { const all = await everything('Gathering your story…'); if (all) { UI.hideToast(); P.show(P.story(all, Date.now()), 'The story of ' + (S.settings.babyName || 'our baby')); } },
    'download': async () => {
      const all = await everything('Getting everything…');
      if (!all) return;
      if (!all.length) return toast('Nothing to save yet');
      P.save(P.csv(all), 'tiny-overlord-' + W.ymd(Date.now()) + '.csv');
      S.setSettings({ lastDownload: Date.now() });
      toast('Saved ' + plural(all.length, 'entry', 'entries') + '. Look in your downloads.', { icon: 'tick' });
    },

    'set-who': b => { S.setSettings({ who: b.dataset.who }); shareName(); if (!welcomed()) V.welcome.step = 2; redraw(); },
    'welcome-other': () => { V.welcome.other = true; render(); $('#who-new').focus(); },
    'set-who-new': () => { const v = $('#who-new').value.trim(); if (!v) return $('#who-new').focus(); actions['set-who']({ dataset: { who: v } }); },
    'welcome-done': () => { S.setSettings({ babyName: $('#w-name').value.trim(), birthDate: $('#w-born').value }); actions['welcome-skip'](); },
    'welcome-skip': () => { V.welcome.step = 1; keep('welcomed', true); S.setSettings({ lastSeen: Date.now() }); redraw(); window.scrollTo(0, 0); },
    'who-other': () => { if (['Sam', 'Beth'].indexOf(S.settings.who) >= 0) S.setSettings({ who: 'Someone' }); render(); const i = $('#who-name'); if (i) { i.focus(); i.select(); } },
    'set-theme': b => S.setSettings({ theme: b.dataset.theme }),
    'track': b => {
      const k = b.dataset.kind, off = V.hiddenKinds().filter(x => x !== k);
      if (V.tracking(k)) off.push(k);
      setShared('hidden', off.join(','));
    },
    'med-kind': b => {
      const list = V.medicines().map(m => Object.assign({}, m)), m = list[b.dataset.i];
      if (b.dataset.kind === 'daily') { m.daily = true; } else { m.daily = false; m.gapHours = m.gapHours || 0; m.maxPer24 = m.maxPer24 || 0; }
      saveMeds(list);
    },
    'med-add': () => {
      const list = V.medicines(), taken = n => list.some(m => m.name === n);
      let name = 'New medicine', i = 2;
      while (taken(name)) name = 'New medicine ' + i++;
      saveMeds(list.concat([{ name: name, daily: false, gapHours: 0, maxPer24: 0 }]));
      render();
      const el = $('#med-name-' + list.length);
      if (el) { el.focus(); el.select(); }
    },
    'med-remove': b => {
      const was = V.medicines(), i = Number(b.dataset.i);
      saveMeds(was.filter((m, j) => j !== i)); buzz();
      toast('Removed ' + was[i].name, { actions: [{ label: 'Undo', fn: () => saveMeds(was) }] });
    },
    'med-share': () => {
      const list = V.medicines().map(m => (m.daily ? { name: m.name, daily: true } : { name: m.name, gapHours: m.gapHours, maxPer24: m.maxPer24 }));
      S.log({ type: 'note', kind: 'setting', name: 'meds', note: JSON.stringify(list) }); buzz(); toast('Both phones now use this list', { icon: 'tick' });
    },
    'med-ping': b => setShared('medPing', b.dataset.on),
    'screen-up': b => { const p = V.state(Date.now()).devicePages.slice(), i = Number(b.dataset.i); [p[i - 1], p[i]] = [p[i], p[i - 1]]; setScreens(p); },
    'screen-remove': b => { const p = V.state(Date.now()).devicePages.slice(); p.splice(Number(b.dataset.i), 1); setScreens(p); },
    'screen-add': b => setScreens(V.state(Date.now()).devicePages.concat([b.dataset.page])),

    'connect': async b => {
      const pasted = $('#setup-paste').value.trim(), link = S.readSetupLink(pasted);
      const to = link || { apiUrl: $('#api-url').value.trim(), token: $('#api-token').value.trim() };
      if (pasted && !link) { $('#connect-note').textContent = 'That doesn’t look like a setup link. It should have “#setup=” in it.'; return $('#setup-paste').focus(); }
      if (!/^(https:\/\/|http:\/\/localhost[:/])/.test(to.apiUrl) || !to.token) { $('#connect-note').textContent = 'Paste the setup link first.'; return $('#setup-paste').focus(); }
      await connect(to, b.closest ? b.closest('button') || document.querySelector('[data-action="connect"]') : null);
    },
    'stop-sharing': () => openSheet(Sh.ask, { title: 'Stop sharing on this phone?', text: 'New entries will stay on this phone only. What’s here now stays here' + (S.queueLength ? ', including ' + plural(S.queueLength, 'entry', 'entries') + ' not sent yet' : '') + '.', yes: 'Stop sharing', no: 'Keep sharing', action: 'stop-sharing-yes' }),
    'stop-sharing-yes': () => { closeSheet(); S.setSettings({ apiUrl: '', token: '' }); toast('This phone is on its own now'); },
    'retry-refused': async () => { toast('Sending again…', { ms: 25000 }); await S.retryRefused(); toast(S.refused.length ? 'Still not accepted. They are safe on this phone.' : S.queueLength ? 'Will send when there’s signal' : 'Sent', S.refused.length || S.queueLength ? {} : { icon: 'tick' }); },
    'copy-setup': async () => {
      const link = S.setupLink();
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'The Tiny Overlord', url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(link); toast('Link copied. Send it to the other phone.', { icon: 'tick' }); }
      catch (e) { openSheet(() => ({ title: 'Copy this link', body: '<textarea rows="5" readonly aria-label="Setup link">' + W.esc(link) + '</textarea>' })); $('#sheet textarea').select(); }
    },
    'seed': () => { example(); go('now', { replace: true }); toast('Example week added'); },
    'clear-ask': () => {
      const unsent = S.connected() ? S.queueLength + S.refused.length : 0;
      openSheet(Sh.ask, S.connected() ? { title: 'Clear this phone?', text: 'The Google Sheet keeps everything that has been shared, and this phone fetches it again.' + (unsent ? ' <b>But ' + plural(unsent, 'entry hasn’t', 'entries haven’t') + ' been shared yet and would be lost.</b>' : ''), yes: 'Clear and fetch again', action: 'clear' }
        : { title: 'Clear this phone?', text: '<b>This is the only copy.</b> Every entry on this phone will be gone for good. You may want to save a copy first.', yes: 'Clear ' + plural(S.allEvents().length, 'entry', 'entries'), action: 'clear' });
    },
    'clear': () => { closeSheet(); S.clearLocal(); if (S.connected()) S.sync({ full: true }); toast('Cleared'); },
    'install': async () => { const p = V.app.install; if (!p) return; p.prompt(); await p.userChoice; V.app.install = null; redraw(); },
    'update': () => applyUpdate(true),
    'join-yes': async () => { const to = draft().to; closeSheet(); toast('Connecting…', { ms: 25000 }); await connect(to); },
  };
  function moveStart(r, t) {
    closeSheet(); buzz();
    const e = S.log({ type: 'edit', ref: r.id, patch: { time: new Date(t).toISOString() } });
    toast('Started at ' + clock(t), { icon: 'tick', actions: [{ label: 'Undo', fn: () => undo(e.id, 'Put back') }] });
  }

  // Small things to remember on this phone, outside the log
  function keep(name, value) {
    try {
      const k = 'tto.' + name;
      if (value === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      if (value === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(value));
    } catch (e) { /* not important enough to stop for */ }
    return null;
  }
  const welcomed = () => keep('welcomed') || !!S.settings.babyName;

  // These log something. A second tap within half a second is a slip (the button under the
  // finger may have changed from "Fell asleep" to "Woke up"), so it is ignored.
  const LOGS = new Set(['feed-start', 'feed-side', 'feed-finish', 'feed-cancel', 'feed-save', 'nappy', 'sleep', 'sleep-save', 'sleep-add', 'med-give', 'med-other', 'note-save', 'earlier-by', 'earlier-save', 'fix-feed', 'event-remove', 'event-save', 'thanks']);
  let lastLog = -1e6;

  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-action]');
    if (!b || b.disabled) return;
    const name = b.dataset.action;
    if (!actions[name]) return;
    ev.preventDefault();
    if (LOGS.has(name)) {
      if (performance.now() - lastLog < 500) return;
      lastLog = performance.now();
    }
    actions[name](b);
    // With a keyboard: if the button just used has gone, carry on at the main one in its place
    if (ev.detail === 0) setTimeout(() => { if (document.activeElement === document.body && !UI.sheet) { const next = $('#view .key.main') || $('#view'); next.focus({ preventScroll: true }); } }, 0);
  });
  $('#backdrop').addEventListener('click', () => closeSheet());

  // Typing in a pop-up goes into its draft as you type
  document.addEventListener('input', ev => {
    const el = ev.target;
    if (!el.dataset || !el.dataset.draft || !UI.sheet) return;
    draft()[el.dataset.draft] = el.value;
    if (el.dataset.draft === 'text' && !draft().id) keep('note', el.value.trim() ? { text: el.value, kind: draft().kind } : null);
    drawSheet();
  });

  // Settings save when you leave the box
  document.addEventListener('change', ev => {
    const el = ev.target, d = el.dataset;
    if (d.setting) {
      const v = el.value.trim();
      if (d.setting === 'who' && !v) { el.value = S.settings.who; return; }
      if (d.setting === 'birthDate' && v && W.ageDays(v, Date.now()) < 0) return toast('That birthday is in the future');
      if (S.settings[d.setting] === v) return;
      S.setSettings({ [d.setting]: v }); if (d.setting === 'who') shareName();
      toast('Saved', { icon: 'tick' });
    }
    if (d.visitor) { V.visitor[d.visitor] = el.value; redraw(); }
    if (d.med) {
      const list = V.medicines().map(m => Object.assign({}, m)), m = list[d.med], v = el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value.trim();
      if (!m || m[d.field] === v) return;
      if (d.field === 'name' && (!v || list.some((x, i) => i !== Number(d.med) && x.name.toLowerCase() === v.toLowerCase()))) { el.value = m.name; return toast(v ? 'That one is already on the list' : 'It needs a name'); }
      // A new name would lose track of the doses given under the old one, and with them the wait
      if (d.field === 'name' && V.evs().some(e => e.type === 'meds' && Date.now() - e.t < DAY && String(e.name).toLowerCase() === m.name.toLowerCase())) { el.value = m.name; return toast(m.name + ' was given in the last day, so keep its name for now. Or add a new medicine.'); }
      m[d.field] = v; saveMeds(list); toast('Saved', { icon: 'tick' });
    }
  });

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') { if (UI.sheet) closeSheet(); else UI.hideToast(); }
    if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.enter) { ev.preventDefault(); actions[ev.target.dataset.enter](ev.target); }
  });

  // ---------- Coming and going ----------

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      // While "While you were away" is up, keep its start time until "Got it"
      if (!V.away.showing) S.setSettings({ lastSeen: Date.now() });
      applyUpdate();
    } else {
      if (!V.away.showing) { V.away.since = S.settings.lastSeen || 0; V.away.open = false; }
      render();
    }
  });

  S.subscribe(() => { redraw(); renewSettings(); });
  wide.addEventListener('change', redraw);
  phoneDark.addEventListener('change', redraw);
  window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); V.app.install = ev; redraw(); });

  // A setup link opened directly: #setup=…
  function readLink(hash) {
    const to = S.readSetupLink(typeof hash === 'string' ? hash : location.hash);
    if (!to) return false;
    try { history.replaceState(history.state, '', location.pathname + '#now'); } catch (e) { location.hash = 'now'; }
    if (S.connected() && S.settings.apiUrl === to.apiUrl && S.settings.token === to.token) { toast('This phone is already sharing', { icon: 'tick' }); return true; }
    if (S.connected() || S.allEvents().length) {
      openSheet(Sh.ask, { title: S.connected() ? 'Switch to a different log?' : 'Share with the other phone?', to: to, text: S.connected() ? 'This phone already shares a log. The link is for another one. Only switch if you know who sent it.' : 'Entries on this phone will be added to the shared log. Only join if you know who sent the link.', yes: S.connected() ? 'Switch' : 'Join', action: 'join-yes' });
    } else { keep('joining', to); connect(to); }
    return true;
  }
  // A link opened with no signal, or closed too soon: carry on with it until it works
  const finishJoining = () => { const to = keep('joining'); if (to && !S.connected()) connect(to); };
  window.addEventListener('online', finishJoining);
  window.addEventListener('hashchange', readLink);

  // ---------- New versions ----------
  // A new version is fetched quietly and put in place while the app is in the background,
  // so the screen never changes under someone's thumb.
  let waiting = null, reloading = false;
  function applyUpdate(now) {
    if (!waiting || (!now && (UI.sheet || document.visibilityState !== 'hidden'))) return;
    reloading = true;
    waiting.postMessage('use-new-version');
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const ready = w => { if (w && navigator.serviceWorker.controller) { waiting = w; V.app.ready = true; redraw(); } };
      ready(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => { /* works without it, just not offline */ });
  }

  // ---------- Start ----------

  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = W.icon(el.dataset.icon); });
  const openedWith = location.hash;     // before the first screen puts its own name there
  UI.startRouting((to, from) => {
    const enter = to.split('/')[0] !== from.split('/')[0] || to.indexOf('settings/') === 0;
    render();
    window.scrollTo(0, 0);
    if (enter) { const v = $('#view'); v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
    $('#view').focus({ preventScroll: true });
    if (to === 'memories') loadMemories();
  });
  if (S.settings.who && !keep('welcomed')) keep('welcomed', true);
  V.away.since = S.settings.lastSeen || 0;
  if (!V.away.since) S.setSettings({ lastSeen: Date.now() });
  V.app.seenDoses = keep('seenDoses') || [];
  if (!readLink(openedWith)) finishJoining();
  render();
  if (UI.route === 'memories') loadMemories();
  document.documentElement.classList.add('ready');
  setInterval(tick, 1000);
  S.startPolling();
})();
