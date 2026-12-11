// Builds the animated drawing for the README (docs/flow-*.svg) and for the
// documentation pages (site/img/flow-*.svg). Markup, texts and animation come from the page itself
// (public/index.html, public/js/i18n.js, public/css/ghostdrop.css), so the
// documentation shows what the page shows. Run: npm run build:docs
import { readFileSync, writeFileSync } from 'node:fs';
import { texts } from '../public/js/i18n.js';

const html = readFileSync('public/index.html', 'utf8');
const css = readFileSync('public/css/ghostdrop.css', 'utf8');

const between = (text, start, end) => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`marker not found: ${start}`);
  return text.slice(from + start.length, to);
};

const svgBody = between(html, '<div class="flow">', '</div>').trim();
const inner = svgBody.slice(svgBody.indexOf('>') + 1, svgBody.lastIndexOf('</svg>'));
const viewBox = svgBody.match(/viewBox="([^"]+)"/)[1];
const [x, y, width, height] = viewBox.split(' ').map(Number);

const light = between(css, ':root {', '}');
const dark = between(css, '@media (prefers-color-scheme: dark) {\n  :root {', '}');
const rules = between(css, '/* docs-svg:start */', '/* docs-svg:end */');

for (const lang of Object.keys(texts)) {
  const body = inner.replace(/ data-i18n="([^"]+)">/g, (_, key) => {
    if (!(key in texts[lang])) throw new Error(`missing text ${lang}/${key}`);
    return `>${texts[lang][key].replace(/&/g, '&amp;').replace(/</g, '&lt;')}`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width * 1.5}" height="${height * 1.5}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<style>
svg {${light}  --cycle: 14s; color: var(--ink); }
@media (prefers-color-scheme: dark) { svg {${dark}} }
.docs-bg { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.5; stroke-dasharray: 4 4; }
${rules.trim()}
</style>
<rect class="docs-bg" x="${x + 1}" y="${y + 1}" width="${width - 2}" height="${height - 2}" rx="8"/>${body}</svg>
`;
  writeFileSync(`docs/flow-${lang}.svg`, svg);
  // The same drawing for the documentation pages of the site.
  writeFileSync(`site/img/flow-${lang}.svg`, svg);
  console.log(`docs/flow-${lang}.svg`);
}
