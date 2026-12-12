// Applies the theme the visitor chose before the page paints. Without a
// choice the system setting decides (see css/ghostdrop.css). Loaded as a
// classic script in the head; js/site.js handles the switch.
(function () {
  try {
    var theme = localStorage.getItem('ghostdrop-theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch (e) { /* storage blocked */ }
})();
