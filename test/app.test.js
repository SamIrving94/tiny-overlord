// The words and times the app uses, and that the saved copy's version is up to date.
// Run with:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const W = require('../words.js');
const O = require('../derive.js');

const at = iso => Date.parse(iso);
const app = path.join(__dirname, '..');

test('sw.js has the version that matches the files (run npm run stamp)', () => {
  assert.equal(fs.readFileSync(path.join(app, 'sw.js'), 'utf8'), require('../../scripts/stamp-app.js').expected().text);
});

test('every file the page loads is in the offline copy', () => {
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8') + fs.readFileSync(path.join(app, 'styles.css'), 'utf8');
  const wanted = Array.from(html.matchAll(/(?:src|href)="([^"#]+)"|url\("([^"]+)"\)/g)).map(m => m[1] || m[2]);
  const { files } = require('../../scripts/stamp-app.js').expected();
  assert.ok(wanted.length > 10);
  wanted.forEach(f => assert.ok(files.includes(f), f + ' is missing from FILES in sw.js'));
  assert.ok(!/https?:\/\//.test(wanted.join(' ')), 'nothing is loaded from another site');
});

test('durations use the same words as the Overlord\'s own screen', () => {
  assert.equal(W.duration(0), '0 min');
  assert.equal(W.duration(59.9), '59 min');
  assert.equal(W.duration(60), '1 hr');
  assert.equal(W.duration(133), '2 hr 13 min');
  assert.equal(W.duration(49 * 60), '2 days');
  assert.equal(W.ticking(249000), '4:09');
  assert.equal(W.ticking(3753000), '1:02:33');
});

test('correcting a time picks the nearest moment, across midnight and never in the future', () => {
  const now = at('2026-12-26T09:40:00Z');
  assert.equal(W.nearestTime(at('2026-12-25T23:55:00Z'), '00:10', now), at('2026-12-26T00:10:00Z'));
  assert.equal(W.nearestTime(at('2026-12-26T00:10:00Z'), '23:50', now), at('2026-12-25T23:50:00Z'));
  assert.equal(W.nearestTime(at('2026-12-26T09:30:00Z'), '10:30', now), at('2026-12-25T10:30:00Z'));
});

test('clock times are right in British Summer Time and on the days the clocks change', () => {
  assert.equal(W.londonTimeOn(at('2026-07-01T12:00:00Z'), '03:00'), at('2026-07-01T02:00:00Z'));
  assert.equal(W.londonTimeOn(at('2026-03-29T12:00:00Z'), '09:00'), at('2026-03-29T08:00:00Z'));
  assert.equal(W.londonTimeOn(at('2026-10-25T12:00:00Z'), '09:00'), at('2026-10-25T09:00:00Z'));
  // Stepping through days never skips or repeats one
  let d = O.londonDayStart(at('2026-03-27T12:00:00Z'));
  const seen = [];
  for (let i = 0; i < 5; i++) { seen.push(W.ymd(d)); d = W.addDays(d, 1); }
  assert.deepEqual(seen, ['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
});

test('ages', () => {
  const now = at('2026-12-26T09:40:00Z');
  assert.equal(W.ageText('2026-12-26', now), 'Day 1');
  assert.equal(W.ageText('2026-11-02', now), 'Day 55');
  assert.equal(W.ageText('2026-10-01', now), '12 weeks');
  assert.equal(W.ageText('2026-05-01', now), '7 months');
  assert.equal(W.ageText('2027-01-01', now), '');
  assert.equal(W.ageText('', now), '');
});

test('two ends of a sleep become one entry; a stray end stands alone', () => {
  const e = (type, t) => ({ id: type + t, type, t });
  const now = 10 * W.HOUR;
  const s = W.sleeps([e('awake', 1), e('asleep', W.HOUR), e('asleep', 2 * W.HOUR), e('awake', 3 * W.HOUR), e('asleep', 9 * W.HOUR)], now);
  assert.deepEqual(s.map(x => [x.from / W.HOUR, x.to / W.HOUR, x.open]), [[1, 3, false], [9, 10, true]]);
});

test('what people type is never treated as code', () => {
  assert.equal(W.esc('<img src=x onerror="a">\'&'), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;&amp;');
});
