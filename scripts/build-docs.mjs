// Builds the animated drawings for the README (docs/flow-*.svg), one per tab. Markup, texts
// and animation come from the page itself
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

const light = between(css, ':root {', '}');
const dark = between(css, '@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {', '}');
const rules = between(css, '/* docs-svg:start */', '/* docs-svg:end */');

// One drawing per tab. The send flow keeps its old file name (docs/flow-de.svg),
// links from elsewhere point to it.
const FLOWS = [
  { name: 'send', file: (lang) => `docs/flow-${lang}.svg`, cycle: '14s' },
  { name: 'request', file: (lang) => `docs/flow-request-${lang}.svg`, cycle: '28s' },
  { name: 'chat', file: (lang) => `docs/flow-chat-${lang}.svg`, cycle: '40s' },
];

for (const flow of FLOWS) {
  const open = html.indexOf(`<div class="flow" data-flow="${flow.name}"`);
  if (open < 0) throw new Error(`flow not found: ${flow.name}`);
  const svgBody = html.slice(html.indexOf('<svg', open), html.indexOf('</svg>', open) + 6);
  const inner = svgBody.slice(svgBody.indexOf('>') + 1, svgBody.lastIndexOf('</svg>'));
  const viewBox = svgBody.match(/viewBox="([^"]+)"/)[1];
  const [x, y, width, height] = viewBox.split(' ').map(Number);
  for (const lang of Object.keys(texts)) {
    const body = inner.replace(/ data-i18n="([^"]+)">/g, (_, key) => {
      if (!(key in texts[lang])) throw new Error(`missing text ${lang}/${key}`);
      return `>${texts[lang][key].replace(/&/g, '&amp;').replace(/</g, '&lt;')}`;
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" data-flow="${flow.name}" viewBox="${viewBox}" width="${width * 1.5}" height="${height * 1.5}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<style>
svg {${light}  --cycle: ${flow.cycle}; color: var(--ink); }
@media (prefers-color-scheme: dark) { svg {${dark}} }
.docs-bg { fill: var(--surface); stroke: var(--line-strong); stroke-width: 1.5; stroke-dasharray: 4 4; }
${rules.trim()}
</style>
<rect class="docs-bg" x="${x + 1}" y="${y + 1}" width="${width - 2}" height="${height - 2}" rx="8"/>${body}</svg>
`;
    writeFileSync(flow.file(lang), svg);
    console.log(flow.file(lang));
  }
}
