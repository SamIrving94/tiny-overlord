// Two phones, one backend: the real webapp/store.js, loaded twice, talking to the real
// backend/Code.gs on the fake Google services. Run with:  npm test
// This is the check that would have caught the hour when the phones stopped sharing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { load } = require('../../backend/test/fake-apps-script');

const TOKEN = 'secret-token';
const START = Date.parse('2026-12-13T09:00:00Z');
const STORE = fs.readFileSync(path.join(__dirname, '..', 'store.js'), 'utf8');

// One shared clock for the backend and both phones
function world() {
  const clock = { now: START };
  const b = load({ now: START, props: { TOKEN } });
  b.gs.setup();
  const lines = [];    // poke lines the phones have open
  return {
    b, clock, lines,
    tick(ms) { clock.now += ms; b.setNow(clock.now); },
    // The backend's posts to ntfy reach every open line on that topic
    deliverPokes() {
      const sent = b.fetched.splice(0);
      sent.forEach(f => lines.filter(l => !l.closed && f.url === 'https://ntfy.sh/' + l.topic)
        .forEach(l => l.onmessage({ data: JSON.stringify({ event: 'message', message: f.payload }) })));
    },
  };
}

function phone(w, who, opts) {
  opts = opts || {};
  const store = opts.storage || new Map();
  const RealDate = Date;
  class PhoneDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(w.clock.now); else super(...a); }
    static now() { return w.clock.now; }
  }
  class FakeEventSource {
    constructor(url) {
      this.topic = url.replace('https://ntfy.sh/', '').replace('/sse', '');
      w.lines.push(this);
      setImmediate(() => this.onopen && this.onopen());
    }
    close() { this.closed = true; }
  }
  const sandbox = {
    console, URL, JSON, Math, Promise, setImmediate,
    Date: PhoneDate,
    setTimeout: () => 0, clearTimeout: () => {},          // the test decides when phones check
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { if (w.storageFull) throw new Error('QuotaExceededError'); store.set(k, String(v)); },
    },
    navigator: { onLine: true },
    document: { visibilityState: 'visible', addEventListener: () => {} },
    location: { origin: 'https://example.test', pathname: '/' },
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    EventSource: FakeEventSource,
    fetch: async (url, opts) => {
      if (w.noSignal) throw new TypeError('Failed to fetch');
      const params = Object.fromEntries(new URL(url).searchParams);
      const out = opts && opts.method === 'POST' ? w.b.post(params, opts.body) : w.b.get(params);
      return { json: async () => out };
    },
  };
  sandbox.window = { addEventListener: () => {} };
  vm.createContext(sandbox);
  vm.runInContext(STORE, sandbox, { filename: 'store.js' });
  const S = sandbox.window.Store;
  if (opts.alone) S.setSettings({ who });
  else S.setSettings({ who, apiUrl: 'https://script.google.com/macros/s/TEST/exec', token: TOKEN });
  return S;
}

const has = (S, pred) => S.allEvents().some(pred);
// A first entry, so both phones have a real row number to ask "what's new since" (as in real life)
async function startWith(w, sam, beth) {
  sam.log({ type: 'awake' });
  await sam.sync(); await beth.sync();
  w.tick(1000);
}
const settle = () => new Promise(r => setImmediate(r));

test('Sam logs a nappy, Beth sees it on her next check', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  await sam.sync(); await beth.sync();
  sam.log({ type: 'nappy', detail: 'wet' });
  await sam.sync();
  w.tick(5000);
  await beth.sync();
  assert.ok(has(beth, e => e.type === 'nappy' && e.source === 'app-sam'));
  assert.equal(beth.status.fault, false);
});

test('a stray row with a date in the Log does not stop sharing', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  await sam.sync(); await beth.sync();
  w.b.ss.getSheetByName('Log').appendRow([new Date(START), 'state']);
  for (let i = 0; i < 3; i++) {
    sam.log({ type: 'nappy', detail: i ? 'dirty' : 'wet', time: w.clock.now });
    await sam.sync();
    w.tick(5000);
    await beth.sync();
    assert.equal(beth.allEvents().filter(e => e.type === 'nappy').length, i + 1, 'nappy ' + (i + 1) + ' arrived');
  }
  assert.equal(beth.status.backend.bad, 1, 'and the odd row is reported');
});

test('both log at the same moment: each sees both', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  sam.log({ type: 'asleep' });
  beth.log({ type: 'nappy', detail: 'wet' });
  await Promise.all([sam.sync(), beth.sync()]);
  w.tick(5000);
  await Promise.all([sam.sync(), beth.sync()]);
  for (const p of [sam, beth]) {
    assert.ok(has(p, e => e.type === 'asleep'));
    assert.ok(has(p, e => e.type === 'nappy'));
  }
});

test('if "what is new" breaks, the phone notices its own entry did not come back and fetches everything', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  await startWith(w, sam, beth);
  // Break the quick way: any "since" above 0 gets nothing back
  const real = w.b.gs.readEvents_;
  w.b.gs.readEvents_ = (since, from) => (since > 0 ? Object.assign(real(since, from), { events: [] }) : real(since, from));
  beth.log({ type: 'nappy', detail: 'wet' });
  sam.log({ type: 'asleep' });
  await sam.sync(); await beth.sync();
  assert.ok(!has(sam, e => e.type === 'nappy'), 'broken: Sam does not get it the quick way');
  w.tick(40000);
  await sam.sync();
  assert.ok(has(sam, e => e.type === 'nappy'), 'Sam noticed and fetched everything');
  assert.equal(sam.status.fault, false, 'nothing to warn about: it put itself right');
  w.b.gs.readEvents_ = real;
});

test('if entries never come back at all, the phone says sharing is broken', async () => {
  const w = world();
  const sam = phone(w, 'Sam');
  sam.log({ type: 'awake' });
  await sam.sync();
  // A backend that accepts entries but never hands them back
  const real = w.b.gs.readEvents_;
  w.b.gs.readEvents_ = (since, from) => Object.assign(real(since, from), { events: [] });
  sam.log({ type: 'nappy', detail: 'wet' });
  await sam.sync();
  assert.equal(sam.status.fault, false, 'not yet: give it time');
  w.tick(40000);
  await sam.sync();
  assert.equal(sam.status.fault, true);
  w.b.gs.readEvents_ = real;
  w.tick(5000);
  sam.log({ type: 'asleep' });
  await sam.sync();
  assert.equal(sam.status.fault, false, 'and the warning goes once it works again');
});

test('every 10 minutes a phone fetches everything, so a missed entry turns up', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  await startWith(w, sam, beth);
  // An entry Beth's quick check will never see: it goes in below her cursor
  const real = w.b.gs.readEvents_;
  w.b.gs.readEvents_ = (since, from) => (since > 0 ? Object.assign(real(since, from), { events: [] }) : real(since, from));
  sam.log({ type: 'nappy', detail: 'dirty' });
  await sam.sync();
  w.tick(60000); await beth.sync();
  assert.ok(!has(beth, e => e.type === 'nappy'));
  w.tick(10 * 60000); await beth.sync();
  assert.ok(has(beth, e => e.type === 'nappy'));
  w.b.gs.readEvents_ = real;
});

test('the poke: Beth fetches as soon as Sam logs, without waiting for her next check', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  await sam.sync(); await beth.sync();
  await settle();
  assert.equal(beth.status.poked, true, 'Beth is listening');
  sam.log({ type: 'nappy', detail: 'both' });
  await sam.sync();
  w.deliverPokes();
  await settle(); await beth.sync();   // the sync the poke started
  assert.ok(has(beth, e => e.type === 'nappy' && e.detail === 'both'));
});

test('each phone knows when the other phone and the device were last seen', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  w.b.get({ a: 'state', token: TOKEN });
  await beth.sync();
  w.tick(20000);
  await sam.sync();
  assert.equal(sam.status.backend.seen['app-beth'], START);
  assert.equal(sam.status.backend.seen.device, START);
  assert.equal(sam.status.backend.v, 2);
});

// ---------- Nothing is ever lost ----------

test('stopping sharing keeps entries that have not been sent yet, and sends them on rejoining', async () => {
  const w = world();
  const sam = phone(w, 'Sam');
  await sam.sync();
  w.noSignal = true;
  sam.log({ type: 'nappy', detail: 'wet' });
  await sam.sync();
  assert.equal(sam.queueLength, 1);
  sam.setSettings({ apiUrl: '', token: '' });
  assert.ok(has(sam, e => e.type === 'nappy'), 'still on the phone');
  w.noSignal = false;
  sam.setSettings({ apiUrl: 'https://script.google.com/macros/s/TEST/exec', token: TOKEN });
  await sam.sync();
  const beth = phone(w, 'Beth');
  await beth.sync();
  assert.equal(beth.allEvents().filter(e => e.type === 'nappy').length, 1);
});

test('the app open twice on one phone: neither copy overwrites the other', () => {
  const w = world();
  const storage = new Map();
  const a = phone(w, 'Sam', { storage, alone: true }), b = phone(w, 'Sam', { storage, alone: true });
  a.log({ type: 'nappy', detail: 'wet' });
  b.log({ type: 'nappy', detail: 'dirty' });
  a.log({ type: 'asleep' });
  assert.equal(phone(w, 'Sam', { storage, alone: true }).allEvents().length, 3);
});

test('an entry the backend refuses is kept and shown, not dropped', async () => {
  const w = world();
  const sam = phone(w, 'Sam');
  sam.log({ type: 'nappy', detail: 'sparkly' });
  await sam.sync();
  assert.equal(sam.refused.length, 1);
  assert.match(sam.refused[0].why, /nappy/);
  await sam.sync({ full: true });
  assert.ok(has(sam, e => e.detail === 'sparkly'));
  assert.equal(sam.queueLength, 0, 'and it does not block the ones behind it');
});

test('when the phone cannot save, it says so and carries on, then recovers', () => {
  const w = world();
  const storage = new Map();
  const sam = phone(w, 'Sam', { storage, alone: true });
  w.storageFull = true;
  sam.log({ type: 'nappy', detail: 'wet' });
  assert.equal(sam.status.unsaved, true);
  assert.ok(has(sam, e => e.type === 'nappy'));
  w.storageFull = false;
  assert.equal(sam.saveAll(), true);
  assert.equal(phone(w, 'Sam', { storage, alone: true }).allEvents().length, 1);
});

test('an entry logged while a check is under way goes out straight after it', async () => {
  const w = world();
  const sam = phone(w, 'Sam'), beth = phone(w, 'Beth');
  const first = sam.sync();
  sam.log({ type: 'nappy', detail: 'wet' });
  await first;
  await beth.sync();
  assert.ok(has(beth, e => e.type === 'nappy'));
});

test('trying a backend tells a wrong key from no answer, and changes nothing', async () => {
  const w = world();
  const sam = phone(w, 'Sam', { alone: true });
  const to = { apiUrl: 'https://script.google.com/macros/s/TEST/exec', token: 'wrong' };
  assert.equal(await sam.tryBackend(to), 'key');
  assert.equal(await sam.tryBackend(Object.assign({}, to, { token: TOKEN })), '');
  w.noSignal = true;
  assert.equal(await sam.tryBackend(Object.assign({}, to, { token: TOKEN })), 'unreachable');
  assert.equal(sam.connected(), false);
});

test('a setup link brings the baby\'s name too, and odd links are ignored', () => {
  const w = world();
  const sam = phone(w, 'Sam');
  sam.setSettings({ babyName: 'Fern 🌿', birthDate: '2026-11-02' });
  const got = sam.readSetupLink(sam.setupLink());
  assert.deepEqual(JSON.parse(JSON.stringify(got)), { apiUrl: 'https://script.google.com/macros/s/TEST/exec', token: TOKEN, babyName: 'Fern 🌿', birthDate: '2026-11-02' });
  const link = o => '#setup=' + Buffer.from(JSON.stringify(o)).toString('base64');
  assert.equal(sam.readSetupLink(link({ url: 'javascript:alert(1)', token: 'x' })), null);
  assert.equal(sam.readSetupLink(link({ url: 'https://ok.test', token: '' })), null);
  assert.equal(sam.readSetupLink('#setup=%%%'), null);
});
