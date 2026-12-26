/* =====================================================================
   The Tiny Overlord — local store and sync
   Every press is saved on this phone first, shown at once, then sent.
   What you see = the events we have from the server + our unsent ones.
   ===================================================================== */
(function () {
  'use strict';

  const K = { settings: 'tto.settings', events: 'tto.events', queue: 'tto.queue', seq: 'tto.seq', cursor: 'tto.cursor', refused: 'tto.refused', lastSync: 'tto.lastSync' };
  const KEEP_DAYS = 45;          // how much history this phone keeps when connected
  // How often to check for the other phone's entries while the app is open:
  // every 5 seconds while someone is using it, every 20 seconds once it has sat untouched for 2 minutes.
  const FAST_MS = 5000;
  const SLOW_MS = 20000;
  const FAST_FOR = 2 * 60000;
  // While the poke line is open (see listenForPokes), the other phone's entries arrive within
  // seconds anyway, so the regular check only needs to be a safety net.
  const POKED_MS = 30000;
  // Every 10 minutes, fetch everything again rather than "what's new". If the quick way ever
  // goes wrong (it once did, for an hour), this puts it right.
  const FULL_EVERY = 10 * 60000;
  // An entry this phone sent should come back from the backend within this long
  const COME_BACK_MS = 30000;
  // Give up on an answer after this long, so one lost reply can't stop all later checks
  const ANSWER_MS = 25000;
  // The backend version this app is made for (see backend/Code.gs, VERSION)
  const BACKEND_WANTED = 2;

  const DEFAULT_SETTINGS = {
    who: '',
    babyName: '',
    birthDate: '',
    theme: 'auto',               // auto | day | night
    apiUrl: '',
    token: '',
    lastSeen: 0,
    meds: [
      { name: 'Vitamin D', daily: true },
    ],
  };

  function read(key, fallback) {
    let v = null;
    try { v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) {
      // Damaged: put it to one side rather than write over it
      try { if (v) localStorage.setItem(key + '.damaged', v); } catch (err) { /* no room */ }
      return fallback;
    }
  }

  // One odd entry must never stop the rest from showing. Skips what isn't an entry and drops
  // parts that make no sense.
  const isSide = x => x && typeof x === 'object' && (x.side === 'left' || x.side === 'right');
  function tidyParts(e) {
    const out = Object.assign({}, e);
    if ('sides' in out) out.sides = (Array.isArray(out.sides) ? out.sides : []).filter(isSide).map(x => ({ side: x.side, minutes: Number(x.minutes) || 0 }));
    ['minutes', 'ml'].forEach(k => { if (k in out && !isFinite(Number(out[k]))) delete out[k]; });
    ['note', 'name', 'detail', 'source', 'kind'].forEach(k => { if (out[k] != null && typeof out[k] !== 'string') out[k] = String(out[k]); });
    return out;
  }
  function tidy(list) {
    return (Array.isArray(list) ? list : []).filter(e => e && typeof e === 'object' && typeof e.id === 'string' && typeof e.type === 'string' && isFinite(Date.parse(e.time)))
      .map(e => { const x = tidyParts(e); if ('patch' in x) { if (x.patch && typeof x.patch === 'object' && !Array.isArray(x.patch)) x.patch = tidyParts(x.patch); else delete x.patch; } return x; });
  }
  // Every entry depends on this working, so when it doesn't, say so (see status.unsaved)
  function write(key, value) {
    let ok = true;
    try { localStorage.setItem(key, JSON.stringify(value)); failed.delete(key); }
    catch (e) { ok = false; failed.add(key); }
    // Small things may still fit when the log doesn't, so go by the log
    status.unsaved = [K.events, K.queue, K.refused].some(k => failed.has(k));
    return ok;
  }

  const listeners = new Set();
  const failed = new Set();     // what couldn't be saved
  // lastSync: when this phone last heard from the backend.
  // fault: entries this phone sent are not coming back, so sharing is broken. Shown, never hidden.
  // unsaved: the phone's storage is full or blocked, so entries would be lost on closing the app.
  // backend: what the backend last said about itself and the other phones.
  const status = { online: navigator.onLine, syncing: false, error: '', lastSync: read(K.lastSync, 0) || 0, fault: false, poked: false,
    unsaved: false, backend: { v: 0, seen: {}, bad: 0, alerts: false } };
  let settings = Object.assign({}, DEFAULT_SETTINGS, read(K.settings, {}));
  let events = tidy(read(K.events, []));    // confirmed by the server (or everything, in demo mode)
  let queue = tidy(read(K.queue, []));      // not yet confirmed
  let refused = tidy(read(K.refused, []));  // the backend would not take these: kept, shown, never thrown away
  let archive = [];                   // older days, fetched when asked for. Not saved.
  let version = 0;                    // goes up whenever the entries change
  let all = null;                     // the joined list, kept until the next change
  let pollTimer = null;
  let lastFull = 0;
  const awaiting = new Map();   // id → when it was sent

  function connected() { return !!(settings.apiUrl && settings.token); }

  function changed() { version++; all = null; }
  function emit() { listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

  // ---------- Reading ----------

  // Treat the list as read-only: the same one is handed out until something changes
  function allEvents() {
    if (!all) {
      const seen = new Set(events.map(e => e.id));
      all = events.concat(queue.concat(refused, archive).filter(e => !seen.has(e.id) && seen.add(e.id)));
    }
    return all;
  }

  // The app may be open twice on one phone (a tab and the installed app). Before adding or
  // removing anything, take in what the other copy has saved, so neither overwrites the other.
  function reread() {
    if (status.unsaved) return;       // what's in memory is better than what's saved
    queue = tidy(read(K.queue, []));
    events = tidy(read(K.events, []));
    refused = tidy(read(K.refused, []));
    changed();
  }

  // ---------- Writing ----------

  // "José" → "jose". A name with no such letters gets a number of its own, so two people never look like one.
  function slug(name) {
    const plain = String(name || 'phone').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12);
    return plain || 'p' + Array.from(String(name)).reduce((h, c) => (h * 31 + c.codePointAt(0)) % 1000003, 7);
  }

  function newId() {
    const seq = (read(K.seq, 0) || 0) + 1;
    write(K.seq, seq);
    const rand = Math.random().toString(36).slice(2, 6);
    return 'app-' + slug(settings.who) + '-' + Math.floor(Date.now() / 1000) + '-' + seq + '-' + rand;
  }

  // Adds one event (or several) and starts sending. Returns the event(s).
  function log(partial) {
    const list = Array.isArray(partial) ? partial : [partial];
    const made = list.map(p => {
      const e = Object.assign({ id: newId(), time: new Date().toISOString(), source: mySource() }, p);
      if (typeof e.time === 'number') e.time = new Date(e.time).toISOString();
      return e;
    });
    reread();
    if (connected()) { queue = queue.concat(made); write(K.queue, queue); }
    else { events = events.concat(made); write(K.events, events); }
    changed();
    emit();
    // Send it, then check straight away for anything the other phone has logged
    if (connected()) { active(); sync({ again: true }); }
    return Array.isArray(partial) ? made : made[0];
  }

  // ---------- Talking to the backend ----------

  function apiUrl(params, base) {
    const u = new URL(base || settings.apiUrl);
    Object.keys(params).forEach(k => u.searchParams.set(k, params[k]));
    return u.toString();
  }

  // `to` ({ apiUrl, token }) tries a backend before this phone switches to it
  async function call(params, body, to) {
    const token = to ? to.token : settings.token;
    const opts = { redirect: 'follow', cache: 'no-store' };
    if (body) {
      opts.method = 'POST';
      opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };  // avoids a CORS preflight
      opts.body = JSON.stringify(Object.assign({ token: token }, body));
    }
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    if (stop) opts.signal = stop.signal;
    const timer = stop && setTimeout(() => stop.abort(), ANSWER_MS);
    try {
      const res = await fetch(apiUrl(Object.assign({ token: token }, params), to && to.apiUrl), opts);
      const data = await res.json();
      if (!data.ok) { const err = new Error(data.error || 'The backend said no'); err.answered = true; throw err; }
      return data;
    } finally { if (timer) clearTimeout(timer); }
  }

  let flushing = null;
  function flush() {
    if (!connected() || !queue.length || !navigator.onLine) return Promise.resolve();
    if (flushing) return flushing;
    flushing = (async () => {
      try {
        const batch = queue.slice(0, 50);
        const data = await call({ a: 'log', who: whoAsks() }, { events: batch });
        const done = new Set([].concat(data.accepted || [], data.duplicate || [], (data.rejected || []).map(r => r.id)));
        const no = new Map((data.rejected || []).map(r => [r.id, r.error || 'not accepted']));
        const sent = batch.filter(e => done.has(e.id) && !no.has(e.id));
        (data.accepted || []).forEach(id => awaiting.set(id, Date.now()));
        reread();                       // more may have been logged while this was on its way
        if (no.size) {
          refused = refused.concat(batch.filter(e => no.has(e.id)).map(e => Object.assign({ why: no.get(e.id) }, e)));
          write(K.refused, refused);
        }
        events = mergeEvents(events, sent);
        queue = queue.filter(e => !done.has(e.id));
        write(K.events, events); write(K.queue, queue);
        changed();
        status.error = '';
      } catch (err) {
        status.error = !navigator.onLine ? '' : err.answered ? 'refused' : 'unreachable';
      } finally {
        flushing = null;
        emit();
      }
      if (queue.length && !status.error && navigator.onLine) return flush();
    })();
    return flushing;
  }

  // Row numbers are small whole numbers. Anything else is not a cursor.
  function saneCursor(c) {
    return typeof c === 'number' && Math.floor(c) === c && c > 0 && c < 1e9 ? c : 0;
  }

  function mergeEvents(base, extra) {
    const map = new Map(base.map(e => [e.id, e]));
    extra.forEach(e => map.set(e.id, e));
    const cutoff = Date.now() - KEEP_DAYS * 86400000;
    return Array.from(map.values()).filter(e => Date.parse(e.time) >= cutoff || e.type === 'undo' || e.type === 'edit');
  }

  async function pull(opts) {
    if (!connected() || !navigator.onLine) return;
    status.syncing = true; emit();
    try {
      const full = (opts && opts.full) || Date.now() - lastFull > FULL_EVERY;
      const cursor = full ? 0 : saneCursor(read(K.cursor, 0));
      const params = { a: 'events', since: cursor, who: whoAsks() };
      if (!cursor) params.from = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
      const data = await call(params);
      data.events = tidy(data.events);
      // A cursor that is not a sensible row number means the backend's Log has a bad row in it.
      // Never remember one: with no cursor every check asks for everything again, which is
      // slower but always right. (Remembering one is how two phones once stopped sharing.)
      const theirs = saneCursor(data.cursor);
      if (cursor && theirs < cursor) {
        // The backend is newer than what we remember (e.g. a fresh sheet): start again from it
        write(K.cursor, 0);
        status.syncing = false;
        return pull({ full: true });
      }
      reread();
      // A full fetch replaces what's here, except entries accepted so recently that this
      // answer may have been on its way before they landed (they must not blink out and back)
      const base = cursor ? events : events.filter(e => awaiting.has(e.id) && Date.now() - awaiting.get(e.id) < COME_BACK_MS);
      events = mergeEvents(base, data.events || []);
      write(K.events, events);
      write(K.cursor, theirs);
      const have = new Set(events.map(e => e.id));
      queue = queue.filter(e => !have.has(e.id));
      write(K.queue, queue);
      changed();
      status.error = ''; status.lastSync = Date.now(); write(K.lastSync, status.lastSync);
      if (!cursor) lastFull = Date.now();
      noteHealth(data);
      (data.events || []).forEach(e => awaiting.delete(e.id));
      // Did what we sent come back? If not, the quick way is broken: fetch everything.
      // If even that doesn't bring it back, say so (the pill shows "Not sharing").
      const late = Array.from(awaiting.values()).some(t => Date.now() - t > COME_BACK_MS);
      if (late && cursor) { status.syncing = false; return pull({ full: true }); }
      if (late && !cursor) { status.fault = true; awaiting.clear(); }
      else if (!awaiting.size) status.fault = false;
    } catch (err) {
      status.error = !navigator.onLine ? '' : err.answered ? 'refused' : 'unreachable';
    } finally {
      status.syncing = false; emit();
    }
  }

  function noteHealth(data) {
    const b = status.backend;
    b.v = Number(data.v) || 0;
    b.seen = data.seen && typeof data.seen === 'object' ? data.seen : {};
    b.bad = Number(data.bad) || 0;
    b.alerts = !!data.alerts;
    if (data.poke !== undefined) listenForPokes(data.poke);
  }

  // ---------- The poke: near-instant updates ----------
  // After every new entry the backend posts "1" to a private ntfy topic (no names, times or
  // baby data). While this app is open it listens, and fetches as soon as one arrives.
  // If the line drops, the regular checks carry on as before.
  let pokeTopic = '';
  let pokeLine = null;
  function listenForPokes(topic) {
    if (topic !== undefined) pokeTopic = /^[A-Za-z0-9_-]{8,64}$/.test(topic || '') ? topic : '';
    const want = !!pokeTopic && connected() && document.visibilityState === 'visible' && typeof EventSource === 'function';
    if (pokeLine && (!want || pokeLine.topic !== pokeTopic)) { pokeLine.close(); pokeLine = null; status.poked = false; }
    if (!want || pokeLine) return;
    const line = new EventSource('https://ntfy.sh/' + pokeTopic + '/sse');
    line.topic = pokeTopic;
    line.onopen = () => { status.poked = true; };
    line.onerror = () => { status.poked = false; };
    line.onmessage = ev => {
      let m = {};
      try { m = JSON.parse(ev.data); } catch (e) { /* not for us */ }
      if (m.event === 'open' || m.event === 'keepalive') { status.poked = true; return; }
      if (m.event === 'message') { status.poked = true; sync(); }
    };
    pokeLine = line;
  }

  // Send what's waiting, then fetch what's new. Only one at a time. `again`: something new was
  // logged, so if a check is already under way, do one more after it.
  let syncing = null;
  let goAgain = false;
  function sync(opts) {
    if (syncing) { if (opts && (opts.again || opts.full)) goAgain = opts; return syncing; }
    syncing = (async () => {
      try {
        await flush(); await pull(opts);
        while (goAgain) { const o = goAgain; goAgain = false; await flush(); await pull(o); }
      } finally { syncing = null; goAgain = false; }
    })();
    return syncing;
  }

  // Tries an address and key without changing anything. Resolves to '' (works), 'key' or 'unreachable'.
  async function tryBackend(to) {
    try { await call({ a: 'events', since: 1e8, who: whoAsks() }, null, to); return ''; }
    catch (err) { return err.answered ? 'key' : 'unreachable'; }
  }

  // Entries the backend would not take: put them back in the line and try once more
  function retryRefused() {
    reread();
    queue = queue.concat(refused.map(e => { const x = Object.assign({}, e); delete x.why; return x; }));
    refused = [];
    write(K.queue, queue); write(K.refused, refused);
    changed(); emit();
    return sync({ again: true });
  }

  // Each check is booked when the one before has finished, so slow answers never pile up
  let lastActive = Date.now();
  function schedule() {
    stopPolling();
    if (!connected()) return;
    const fast = !status.error && Date.now() - lastActive < FAST_FOR;
    pollTimer = setTimeout(async () => {
      if (document.visibilityState === 'visible') await sync();
      schedule();
    }, status.poked ? POKED_MS : fast ? FAST_MS : SLOW_MS);
  }
  // Someone is using the app: check often again (and at once, if it had gone quiet)
  function active() {
    const wasQuiet = Date.now() - lastActive >= FAST_FOR;
    lastActive = Date.now();
    if (wasQuiet && connected()) { sync(); schedule(); }
  }

  function startPolling() {
    if (!connected()) return stopPolling();
    lastActive = Date.now();
    sync();
    schedule();
  }
  function stopPolling() { if (pollTimer) clearTimeout(pollTimer); pollTimer = null; }

  document.addEventListener('pointerdown', active, { passive: true });
  document.addEventListener('visibilitychange', () => {
    listenForPokes();
    if (document.visibilityState === 'visible' && connected()) { lastActive = Date.now(); sync(); schedule(); }
  });
  window.addEventListener('online', () => { status.online = true; emit(); if (connected()) sync(); });
  window.addEventListener('offline', () => { status.online = false; emit(); });
  // The other open copy of the app saved something: show it here too
  window.addEventListener('storage', ev => {
    if (ev.key === K.settings) { settings = Object.assign({}, DEFAULT_SETTINGS, read(K.settings, {})); emit(); }
    if (ev.key === K.events || ev.key === K.queue || ev.key === K.refused) { reread(); emit(); }
  });

  // ---------- Settings ----------

  function setSettings(patch) {
    const wasConnected = connected();
    const oldUrl = settings.apiUrl;
    settings = Object.assign({}, settings, patch);
    write(K.settings, settings);
    if ('who' in patch) changed();
    if (connected() && (!wasConnected || oldUrl !== settings.apiUrl)) {
      // Moving to a real backend: start fresh from the server.
      // Coming from "on this phone only", keep what was logged here and send it
      // (but not the example week). The backend skips ids it has already seen.
      if (!wasConnected) {
        const have = new Set(queue.map(e => e.id));
        queue = queue.concat(events.filter(e => !e.example && !have.has(e.id)));
        write(K.queue, queue);
      }
      write(K.cursor, 0);
      events = []; write(K.events, events);
      changed();
      lastFull = 0; status.lastSync = 0; write(K.lastSync, 0);
      startPolling();
    }
    if (!connected() && wasConnected) { stopPolling(); listenForPokes(''); }
    emit();
  }

  // Every entry the backend holds, however old: for "Save a copy" and memories
  async function fetchEverything() {
    if (!connected()) return allEvents();
    const data = await call({ a: 'events', since: 0, who: whoAsks() });
    const got = tidy(data.events);
    archive = got; changed();
    const have = new Set(got.map(e => e.id));
    return got.concat(queue.concat(refused).filter(e => !have.has(e.id)));   // and what hasn't been sent yet
  }

  // Setup link: <app url>#setup=<base64 of {url, token}>
  function setupLink() {
    // The baby's name and birthday travel too, for the home-screen widget's special days
    const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ url: settings.apiUrl, token: settings.token, name: settings.babyName || '', born: settings.birthDate || '' }))));
    return location.origin + location.pathname + '#setup=' + encodeURIComponent(payload);
  }
  function readSetupLink(text) {
    const m = String(text || '').match(/setup=([^&\s]+)/);
    if (!m) return null;
    try {
      const v = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
      if (!v || !/^(https:\/\/|http:\/\/localhost[:/])/.test(v.url || '') || !v.token) return null;
      return { apiUrl: v.url, token: String(v.token), babyName: String(v.name || '').slice(0, 60), birthDate: /^\d{4}-\d\d-\d\d$/.test(v.born || '') ? v.born : '' };
    } catch (e) { return null; }
  }

  function clearLocal() {
    events = []; queue = []; refused = []; archive = [];
    awaiting.clear(); status.fault = false;
    write(K.events, events); write(K.queue, queue); write(K.refused, refused); write(K.cursor, 0);
    changed(); emit();
  }

  // After "can't save": try writing everything again
  function saveAll() { return write(K.events, events) && write(K.queue, queue) && write(K.refused, refused) && write(K.settings, settings); }

  // For the backend's "last seen" list. Nobody yet, if this phone hasn't been given a name.
  function whoAsks() { return settings.who ? mySource() : ''; }
  function mySource() { return 'app-' + slug(settings.who); }

  window.Store = {
    get settings() { return settings; },
    get status() { return status; },
    get queueLength() { return queue.length; },
    get refused() { return refused; },
    get version() { return version; },
    get hasArchive() { return archive.length > 0; },
    KEEP_DAYS, slug,
    BACKEND_WANTED,
    mySource, fetchEverything, tryBackend, retryRefused, saveAll,
    connected, allEvents, log, setSettings, sync, startPolling, setupLink, readSetupLink, clearLocal,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();
