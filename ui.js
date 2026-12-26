/* =====================================================================
   The Tiny Overlord — plumbing for the screens
   Drawing without flicker, pop-ups, receipts, and the phone's Back button.
   ===================================================================== */
(function () {
  'use strict';

  const { esc, icon } = window.Words;
  const $ = sel => document.querySelector(sel);

  // ---------- Drawing ----------
  // Each screen is written as HTML. Only the parts that differ are changed on the page, so
  // nothing flickers, the keyboard keeps its place, and a tap never lands on a vanished button.

  function sameThing(a, b) {
    return a.nodeType === b.nodeType && a.nodeName === b.nodeName &&
      (a.nodeType !== 1 || (a.getAttribute('data-k') === b.getAttribute('data-k') && a.getAttribute('data-action') === b.getAttribute('data-action')));
  }
  function patch(from, to) {
    if (from.nodeType === 3) { if (from.data !== to.data) from.data = to.data; return; }
    if (from.nodeType !== 1) return;
    if (from.outerHTML === to.outerHTML && from.nodeName !== 'INPUT') return;
    Array.from(from.attributes).forEach(a => { if (!to.hasAttribute(a.name)) from.removeAttribute(a.name); });
    Array.from(to.attributes).forEach(a => { if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value); });
    if ((from.nodeName === 'INPUT' || from.nodeName === 'TEXTAREA')) {
      const v = from.nodeName === 'INPUT' ? to.getAttribute('value') || '' : to.textContent;
      if (from !== document.activeElement && from.value !== v) from.value = v;
      return;
    }
    patchChildren(from, to);
  }
  function patchChildren(from, to) {
    const olds = Array.from(from.childNodes), news = Array.from(to.childNodes);
    // Lists with keys: find the matching old item, so adding one at the top doesn't redraw the rest
    const keyed = new Map();
    olds.forEach(o => { const k = o.nodeType === 1 && o.getAttribute('data-k'); if (k) keyed.set(k, o); });
    let at = from.firstChild;
    news.forEach(n => {
      const k = n.nodeType === 1 && n.getAttribute('data-k');
      let match = k ? keyed.get(k) : at;
      if (match && match.parentNode !== from) match = null;
      if (match && sameThing(match, n)) {
        if (match === at) at = at.nextSibling; else from.insertBefore(match, at);
        patch(match, n);
      } else {
        // Not a match: put the new one in, and drop the old one here unless it is wanted later
        from.insertBefore(n, at);
        if (at && !(at.nodeType === 1 && at.getAttribute('data-k') && news.some(x => x.nodeType === 1 && x.getAttribute('data-k') === at.getAttribute('data-k')))) {
          const gone = at; at = at.nextSibling; gone.remove();
        }
      }
    });
    while (at) { const gone = at; at = at.nextSibling; gone.remove(); }
  }
  function draw(el, html) {
    if (el._html === html) return;
    el._html = html;
    const t = document.createElement('template');
    t.innerHTML = html;
    patchChildren(el, t.content);
  }

  // ---------- Where you are (and the Back button) ----------
  // Screens live in the address: #today, #today/2026-12-25, #settings/meds. An open pop-up adds
  // one step, so Back closes it rather than leaving the app.

  let route = 'now';
  let onRoute = () => {};
  let guard = false;        // the top step in the history belongs to a pop-up
  const TABS = ['now', 'today', 'week', 'settings'];
  const KNOWN = /^(now|today(\/\d{4}-\d\d-\d\d)?|week(\/\d{1,3})?|settings(\/[a-z]+)?|memories|visitor)$/;
  const parse = () => { const h = location.hash.replace(/^#\/?/, ''); return KNOWN.test(h) ? h : 'now'; };
  const safely = fn => { try { fn(); } catch (e) { /* history is not available here, e.g. in a preview */ } };

  function go(to, opts) {
    if (to === route) return;
    const isTab = r => TABS.indexOf(r) >= 0 || /^(today|week)\//.test(r);
    const swap = guard || (opts && opts.replace) || (isTab(route) && route !== 'now' && isTab(to));
    guard = false;
    const from = route;
    route = to;
    safely(() => history[swap ? 'replaceState' : 'pushState']({}, '', '#' + to));
    onRoute(to, from);
  }
  window.addEventListener('popstate', () => {
    const wasGuard = guard;
    guard = false;
    if (sheet) { closeSheet(true); return; }
    const to = parse();
    if (to === route) { if (wasGuard || to === 'now') safely(() => history.length > 1 && !atStart() && history.back()); return; }
    const from = route;
    route = to;
    onRoute(to, from);
  });
  const atStart = () => !!(history.state && history.state.start);
  function startRouting(fn) {
    onRoute = fn;
    route = parse();
    safely(() => history.replaceState({ start: true }, '', location.pathname + location.search + '#' + route));
  }

  // ---------- Pop-ups from the bottom ----------

  let sheet = null;         // { draw, draft }
  let opener = null;        // where the keyboard was, to go back to
  let leaving = null;

  function openSheet(drawFn, draft) {
    if (!sheet) opener = document.activeElement;
    clearTimeout(leaving);
    sheet = { draw: drawFn, draft: draft || {} };
    const el = $('#sheet');
    el._html = null; el.replaceChildren();
    el.classList.remove('leaving'); $('#backdrop').classList.remove('leaving');
    el.style.transform = '';
    el.hidden = false; $('#backdrop').hidden = false;
    $('#app').inert = true;
    document.documentElement.classList.add('has-sheet');
    if (!guard) { guard = true; safely(() => history.pushState({ sheet: true }, '')); }
    drawSheet();
    el.scrollTop = 0;
    el.focus({ preventScroll: true });
  }
  function drawSheet() {
    if (!sheet) return;
    const s = sheet.draw(sheet.draft, Date.now());
    draw($('#sheet'), '<div class="sheet-top" data-k="top"><span class="grab"></span><h2 id="sheet-title">' + esc(s.title) + '</h2>' +
      '<button class="btn-text" data-action="sheet-close">Close</button></div>' +
      '<div class="sheet-body" data-k="body">' + s.body + '</div>' +
      (s.foot ? '<div class="sheet-foot" data-k="foot">' + s.foot + '</div>' : ''));
  }
  function closeSheet(fromBack) {
    if (!sheet) return;
    sheet = null;
    const el = $('#sheet'), back = $('#backdrop');
    el.classList.add('leaving'); back.classList.add('leaving');
    $('#app').inert = false;
    document.documentElement.classList.remove('has-sheet');
    leaving = setTimeout(() => { el.hidden = true; back.hidden = true; el._html = null; el.replaceChildren(); el.style.transform = ''; }, 200);
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    opener = null;
    // The step added for the pop-up stays on top until it is reused (see go) or Back is pressed
    if (fromBack) guard = false;
  }

  // Pull the pop-up down to close it
  (function drag() {
    let y0 = null, dy = 0, t0 = 0;
    const el = $('#sheet');
    el.addEventListener('pointerdown', ev => {
      if (!ev.target.closest('.sheet-top') || ev.target.closest('button')) return;
      y0 = ev.clientY; dy = 0; t0 = ev.timeStamp;
      el.setPointerCapture(ev.pointerId); el.classList.add('dragging');
    });
    el.addEventListener('pointermove', ev => {
      if (y0 == null) return;
      dy = Math.max(0, ev.clientY - y0);
      el.style.transform = 'translateY(' + dy + 'px)';
    });
    const end = ev => {
      if (y0 == null) return;
      const fast = dy > 24 && dy / Math.max(1, ev.timeStamp - t0) > 0.5;
      y0 = null; el.classList.remove('dragging');
      if (dy > 110 || fast) closeSheet(); else el.style.transform = '';
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  })();

  // ---------- Receipts ----------

  let toastTimer = null, toastActions = [];
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // actions: [{ label, fn }]. words: a few warm ones to put above the facts.
  function toast(message, opts) {
    opts = opts || {};
    const el = $('#toast');
    toastActions = opts.actions || [];
    el.innerHTML = (opts.icon ? icon(opts.icon) : '') +
      '<span class="toast-msg">' + (opts.words ? '<b>' + esc(opts.words) + '</b>' : '') + '<span>' + esc(message) + '</span></span>' +
      toastActions.map((a, i) => '<button data-toast="' + i + '">' + esc(a.label) + '</button>').join('');
    el.classList.remove('in');
    el.style.transform = '';
    el.hidden = false;
    document.body.classList.add('has-toast');
    if (!reduceMotion()) void el.offsetWidth;    // start the entrance again, even if one is showing
    el.classList.add('in');
    const ms = opts.ms || (toastActions.length ? 8000 : Math.min(7000, 2200 + message.length * 45));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms);
  }
  function hideToast() {
    // Don't take the buttons away from someone who is on them with a keyboard
    if ($('#toast').contains(document.activeElement)) { toastTimer = setTimeout(hideToast, 2000); return; }
    putAway();
  }
  function putAway() { clearTimeout(toastTimer); $('#toast').hidden = true; toastActions = []; document.body.classList.remove('has-toast'); }
  // Swipe a receipt down or sideways to clear it
  (function swipe() {
    const el = $('#toast');
    let from = null, dx = 0, dy = 0;
    el.addEventListener('pointerdown', ev => { if (!ev.target.closest('button')) { from = [ev.clientX, ev.clientY]; dx = dy = 0; el.classList.remove('in'); el.setPointerCapture(ev.pointerId); } });
    el.addEventListener('pointermove', ev => { if (from) { dx = ev.clientX - from[0]; dy = Math.max(0, ev.clientY - from[1]); el.style.transform = 'translate(' + (Math.abs(dx) > dy ? dx : 0) + 'px,' + (Math.abs(dx) > dy ? 0 : dy) + 'px)'; } });
    const end = () => { if (!from) return; from = null; if (Math.abs(dx) > 70 || dy > 28) putAway(); el.style.transform = ''; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  })();
  $('#toast').addEventListener('click', ev => {
    const b = ev.target.closest('[data-toast]');
    if (!b) return;
    const a = toastActions[Number(b.dataset.toast)];
    if ($('#toast').contains(document.activeElement)) document.activeElement.blur();
    putAway();
    if (a) a.fn();
  });

  function buzz() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* no buzzer */ } }

  window.UI = { $, draw, go, startRouting, openSheet, drawSheet, closeSheet, toast, hideToast, buzz,
    get route() { return route; }, get sheet() { return sheet; } };
})();
