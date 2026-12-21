/** Shared UI helpers */
(function (global) {
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function hashRoute() { return (location.hash || '#').replace(/^#/, '') || 'home'; }
  function setActiveTabs() {
    var h = hashRoute().split('_')[0];
    $all('[data-tab]').forEach(function (a) {
      a.classList.toggle('on', a.getAttribute('data-tab') === h || a.getAttribute('data-tab') === hashRoute());
    });
  }
  function guardAuth() {
    if (!global.KC.getUser()) { location.replace('/start.html#signin'); return false; }
    return true;
  }
  async function fetchMedia(url) {
    var r = await fetch('/api/fetch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url }) });
    return r.json();
  }
  async function createShare(payload) {
    var r = await fetch('/api/share?action=create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    return r.json();
  }
  function dualShare(code) {
    if (!code) return null;
    return {
      vercel: 'https://keepclip.vercel.app/share/' + code,
      duckdns: 'https://keepclip.duckdns.org/share/' + code,
      current: location.origin + '/share/' + code,
    };
  }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }
  function renderSavedList(el, items, cloud) {
    if (!items.length) { el.innerHTML = '<p class="muted">No saves yet. Paste a link in #link.</p>'; return; }
    el.innerHTML = '<ul class="list">' + items.map(function (it) {
      var thumb = it.thumb ? '<img src="' + esc(it.thumb) + '" alt="" loading="lazy"/>' : '<div class="thumb"></div>';
      return '<li>' + thumb + '<div><div><strong>' + esc(it.title || it.platform || 'Clip') + '</strong></div><div class="fine">' + esc(it.platform) + ' · ' + esc(it.author || '') + '</div></div><div class="actions row"><a class="btn" href="#saved_view" data-open="' + esc(it.id) + '">Open</a></div></li>';
    }).join('') + '</ul>';
    el.querySelectorAll('[data-open]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        sessionStorage.setItem('kc_view_id', btn.getAttribute('data-open'));
        sessionStorage.setItem('kc_view_cloud', String(cloud));
        location.hash = 'saved_view';
      });
    });
  }
  global.KCUI = { $: $, $all: $all, hashRoute: hashRoute, setActiveTabs: setActiveTabs, guardAuth: guardAuth, fetchMedia: fetchMedia, createShare: createShare, dualShare: dualShare, renderSavedList: renderSavedList, esc: esc };
})(window);
