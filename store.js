/* =====================================================================
   The Tiny Overlord — local store and sync
   Every press is saved on this phone first, shown at once, then sent.
   What you see = the events we have from the server + our unsent ones.
   ===================================================================== */
(function () {
  'use strict';

  const K = { settings: 'tto.settings', events: 'tto.events', queue: 'tto.queue', seq: 'tto.seq', cursor: 'tto.cursor' };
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
      { name: 'Calpol', gapHours: 4, maxPer24: 4 },
    ],
  };

  function read(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
  }

  const listeners = new Set();
  let settings = Object.assign({}, DEFAULT_SETTINGS, read(K.settings, {}));
  let events = read(K.events, []);    // confirmed by the server (or everything, in demo mode)
  let queue = read(K.queue, []);      // not yet confirmed
  // lastSync: when this phone last heard from the backend.
  // fault: entries this phone sent are not coming back, so sharing is broken. Shown, never hidden.
  // backend: what the backend last said about itself and the other phones.
  let status = { online: navigator.onLine, syncing: false, error: '', lastSync: 0, fault: false, poked: false,
    backend: { v: 0, seen: {}, bad: 0, alerts: false } };
  let pollTimer = null;
  let lastFull = 0;
  const awaiting = new Map();   // id → when it was sent

  function connected() { return !!(settings.apiUrl && settings.token); }

  function emit() { listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

  // ---------- Reading ----------

  function allEvents() {
    const seen = new Set(events.map(e => e.id));
    return events.concat(queue.filter(e => !seen.has(e.id)));
  }

  // ---------- Writing ----------

  function slug(name) { return String(name || 'phone').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'phone'; }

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
    if (connected()) { queue = queue.concat(made); write(K.queue, queue); }
    else { events = events.concat(made); write(K.events, events); }
    emit();
    // Send it, then check straight away for anything the other phone has logged
    if (connected()) { active(); flush().then(pull); }
    return Array.isArray(partial) ? made : made[0];
  }

  // ---------- Talking to the backend ----------

  function apiUrl(params) {
    const u = new URL(settings.apiUrl);
    Object.keys(params).forEach(k => u.searchParams.set(k, params[k]));
    return u.toString();
  }

  async function call(params, body) {
    const opts = { redirect: 'follow', cache: 'no-store' };
    if (body) {
      opts.method = 'POST';
      opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' };  // avoids a CORS preflight
      opts.body = JSON.stringify(Object.assign({ token: settings.token }, body));
    }
    const res = await fetch(apiUrl(Object.assign({ token: settings.token }, params)), opts);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'The backend said no');
    return data;
  }

  let flushing = null;
  function flush() {
    if (!connected() || !queue.length) return Promise.resolve();
    if (flushing) return flushing;
    flushing = (async () => {
      try {
        const batch = queue.slice(0, 50);
        const data = await call({ a: 'log', who: mySource() }, { events: batch });
        const done = new Set([].concat(data.accepted || [], data.duplicate || [], (data.rejected || []).map(r => r.id)));
        (data.rejected || []).forEach(r => console.warn('Rejected by backend', r));
        const sent = batch.filter(e => done.has(e.id) && !(data.rejected || []).some(r => r.id === e.id));
        (data.accepted || []).forEach(id => awaiting.set(id, Date.now()));
        events = mergeEvents(events, sent);
        queue = queue.filter(e => !done.has(e.id));
        write(K.events, events); write(K.queue, queue);
        status.error = '';
      } catch (err) {
        status.error = navigator.onLine ? 'Could not reach the backend' : '';
      } finally {
        flushing = null;
        emit();
      }
      if (queue.length && !status.error) return flush();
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
    if (!connected()) return;
    status.syncing = true; emit();
    try {
      const full = (opts && opts.full) || Date.now() - lastFull > FULL_EVERY;
      const cursor = full ? 0 : saneCursor(read(K.cursor, 0));
      const params = { a: 'events', since: cursor, who: mySource() };
      if (!cursor) params.from = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
      const data = await call(params);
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
      events = cursor ? mergeEvents(events, data.events || []) : mergeEvents([], data.events || []);
      write(K.events, events);
      write(K.cursor, theirs);
      const have = new Set(events.map(e => e.id));
      queue = queue.filter(e => !have.has(e.id));
      write(K.queue, queue);
      status.error = ''; status.lastSync = Date.now();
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
      status.error = navigator.onLine ? 'Could not reach the backend' : '';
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

  // Send what's waiting, then fetch what's new. Only one at a time.
  let syncing = null;
  function sync(opts) {
    if (!syncing) syncing = (async () => { try { await flush(); await pull(opts); } finally { syncing = null; } })();
    return syncing;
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

  // ---------- Settings ----------

  function setSettings(patch) {
    const wasConnected = connected();
    const oldUrl = settings.apiUrl;
    settings = Object.assign({}, settings, patch);
    write(K.settings, settings);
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
      startPolling();
    }
    if (!connected() && wasConnected) { stopPolling(); listenForPokes(''); }
    emit();
  }

  // Every entry the backend holds, however old: for "Download everything"
  async function fetchEverything() {
    if (!connected()) return allEvents();
    const data = await call({ a: 'events', since: 0, who: mySource() });
    return data.events || [];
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
      return v && v.url ? { apiUrl: v.url, token: v.token || '' } : null;
    } catch (e) { return null; }
  }

  function clearLocal() {
    events = []; queue = [];
    write(K.events, events); write(K.queue, queue); write(K.cursor, 0);
    emit();
  }

  function mySource() { return 'app-' + slug(settings.who); }

  window.Store = {
    get settings() { return settings; },
    get status() { return status; },
    get queueLength() { return queue.length; },
    BACKEND_WANTED,
    mySource, fetchEverything,
    connected, allEvents, log, setSettings, sync, startPolling, setupLink, readSetupLink, clearLocal,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();
