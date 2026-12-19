// Shows one language of the help page (?lang=sv|en, else the browser
// language) and wires up the language toggle. Without JS both are shown.
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');
  var q = new URLSearchParams(location.search).get('lang');
  var lang = q === 'sv' || q === 'en' ? q : ((navigator.language || '').toLowerCase().indexOf('sv') === 0 ? 'sv' : 'en');

  function apply(l) {
    lang = l;
    root.lang = l;
    var secs = document.querySelectorAll('section.lang');
    for (var i = 0; i < secs.length; i++) secs[i].classList.toggle('off', secs[i].getAttribute('lang') !== l);
    var btn = document.getElementById('langtoggle');
    if (btn) { btn.textContent = btn.getAttribute('data-' + l); btn.classList.remove('hidden'); }
    var back = document.getElementById('backlink');
    if (back) back.textContent = l === 'sv' ? '← Tillbaka till spelet' : '← Back to the game';
    document.title = l === 'sv' ? 'Raccoon Rally – Onlinehjälp' : 'Raccoon Rally – Online help';
  }

  document.addEventListener('DOMContentLoaded', function () {
    apply(lang);
    document.getElementById('langtoggle').addEventListener('click', function () {
      var next = lang === 'sv' ? 'en' : 'sv';
      apply(next);
      var u = new URL(location.href);
      u.searchParams.set('lang', next);
      u.hash = '';
      history.replaceState(null, '', u);
      window.scrollTo(0, 0);
    });
  });
})();
