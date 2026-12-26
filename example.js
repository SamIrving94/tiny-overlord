/* =====================================================================
   The Tiny Overlord — a made-up week, for looking around before real use
   Only offered on a phone that isn't sharing. Every entry is marked `example`, and
   those are never sent to the backend.
   ===================================================================== */
(function () {
  'use strict';

  const O = window.Overlord;
  const { MIN, HOUR, DAY } = window.Words;

  function make() {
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
      const sleepFrom = fed + (night ? 8 : 25 + Math.round(r() * 35)) * MIN;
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
    list.push({ type: 'note', kind: 'first', time: jabs + 16 * HOUR, note: 'First proper smile. At the washing machine.', source: 'app-beth' });
    return list.map(e => Object.assign(e, { example: true }));
  }

  window.Example = { make };
})();
