// Shared by every page: language switch, theme switch, footer links.

import { initLang, getLang, setLang, applyTexts, t } from './i18n.js';

const THEME_KEY = 'ghostdrop-theme';

/** Light or dark as shown right now: the visitor's choice, else the system's. */
function currentTheme() {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try {
    // Back on the system's setting: forget the choice and follow the system again.
    if (next === system) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
  } catch { /* storage blocked */ }
  if (next === system) delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = next;
}

/**
 * Sets up the page frame. `onLanguage` runs after every language change (and
 * once at the start) so a page can re-render its own dynamic texts.
 */
export function initSite(onLanguage = () => {}) {
  const config = globalThis.GHOSTDROP || {};
  initLang();

  for (const [id, key] of [['foot-support', 'support'], ['foot-imprint', 'imprint'], ['foot-privacy', 'privacy']]) {
    const link = document.getElementById(id);
    if (link && config[key]) {
      link.href = config[key];
      link.hidden = false;
    }
  }

  const render = () => {
    applyTexts();
    delete document.documentElement.dataset.pending; // set by js/boot.js
    const title = document.documentElement.dataset[getLang() === 'de' ? 'titleDe' : 'titleEn'];
    if (title) document.title = title;
    for (const button of document.querySelectorAll('[data-lang-toggle]')) button.setAttribute('aria-label', t('switch.lang'));
    for (const button of document.querySelectorAll('[data-theme-toggle]')) button.setAttribute('aria-label', t('switch.theme'));
    onLanguage();
  };

  for (const button of document.querySelectorAll('[data-lang-toggle]')) {
    button.addEventListener('click', () => {
      setLang(getLang() === 'de' ? 'en' : 'de');
      render();
    });
  }
  for (const button of document.querySelectorAll('[data-theme-toggle]')) button.addEventListener('click', toggleTheme);
  render();
}
