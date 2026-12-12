// Runs before the page paints, as a classic script in the head, so that the
// page does not flash in the wrong theme or language:
// - applies the theme the visitor chose (without a choice the system setting
//   decides, see css/ghostdrop.css),
// - sets the language of the page the same way js/i18n.js picks it,
// - hides texts that js/site.js is about to fill in, for three seconds at most.
(function () {
  var root = document.documentElement;
  var stored = {};
  try {
    stored.theme = localStorage.getItem('ghostdrop-theme');
    stored.lang = localStorage.getItem('ghostdrop-lang');
  } catch (e) { /* storage blocked */ }
  if (stored.theme === 'light' || stored.theme === 'dark') root.dataset.theme = stored.theme;

  var fromUrl = new URLSearchParams(location.search).get('lang');
  var wanted = fromUrl || stored.lang || (navigator.language || 'en').slice(0, 2);
  root.lang = wanted === 'de' ? 'de' : 'en';

  root.dataset.pending = '';
  setTimeout(function () { delete root.dataset.pending; }, 3000);
})();
