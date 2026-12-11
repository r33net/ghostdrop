// Shared by every page: language switch, navigation texts, footer links.

import { initLang, getLang, setLang, applyTexts } from './i18n.js';

/**
 * Sets up the page frame. `onLanguage` runs after every language change (and
 * once at the start) so a page can re-render its own dynamic texts.
 */
export function initSite(onLanguage = () => {}) {
  const config = globalThis.GHOSTDROP || {};
  initLang();

  for (const [id, key] of [['foot-imprint', 'imprint'], ['foot-privacy', 'privacy']]) {
    const link = document.getElementById(id);
    if (link && config[key]) {
      link.href = config[key];
      link.hidden = false;
    }
  }

  const render = () => {
    applyTexts();
    const title = document.documentElement.dataset[getLang() === 'de' ? 'titleDe' : 'titleEn'];
    if (title) document.title = title;
    for (const button of document.querySelectorAll('[data-lang]')) {
      button.setAttribute('aria-pressed', String(button.dataset.lang === getLang()));
    }
    onLanguage();
  };

  for (const button of document.querySelectorAll('[data-lang]')) {
    button.addEventListener('click', () => {
      setLang(button.dataset.lang);
      render();
    });
  }
  render();
}
