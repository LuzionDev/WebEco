// Modo oscuro: alterna data-theme en <html>, recuerda la elección y, si no hay elección, sigue al sistema.
(function () {
  'use strict';
  var KEY = 'ecorutina-theme', root = document.documentElement;
  var btn = document.getElementById('themeBtn');
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function paint(theme) {
    root.setAttribute('data-theme', theme);
    if (btn) btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
  }
  paint(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
  if (btn) btn.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    paint(next);
    try { localStorage.setItem(KEY, next); } catch (e) {}
  });
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { if (!stored()) paint(e.matches ? 'dark' : 'light'); });
})();
