// Builds the website into dist/: the tool from public/, the documentation and
// FAQ from site/, and, if present, the files of one installation from
// instance/ (imprint, privacy notice, its config.js). The tool itself runs
// from public/ alone; this script is only for a site like ghostdrop.de.
// Run: npm run build:site
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => join(root, ...parts);
const dist = at('dist');

rmSync(dist, { recursive: true, force: true });
cpSync(at('public'), dist, { recursive: true });
// Fragments (names starting with "_") are parts of pages, not pages.
cpSync(at('site'), dist, { recursive: true, filter: (source) => !/[\\/]_[^\\/]*$/.test(source) });
if (existsSync(at('instance'))) cpSync(at('instance'), dist, { recursive: true });

// The start page of the site is the tool page with the site's navigation and
// a few more sections.
const replaceBetween = (text, start, end, replacement) => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`marker not found: ${start}`);
  return text.slice(0, from) + replacement + text.slice(to + end.length);
};
let page = readFileSync(at('public', 'index.html'), 'utf8');
page = replaceBetween(page, '  <!-- site:nav -->\n', '  <!-- /site:nav -->\n', readFileSync(at('site', '_nav.html'), 'utf8'));
page = replaceBetween(page, '  <!-- site:home -->\n', '', readFileSync(at('site', '_home.html'), 'utf8'));
writeFileSync(join(dist, 'index.html'), page);

// On the site the link to the source becomes a small badge with the version
// from package.json. The pages themselves keep a plain link.
const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
const plainLink = /<a href="(https:\/\/github\.com\/[^"]+)" rel="noopener" data-i18n="nav\.source">GitHub<\/a>/;
const badge = (url) => `<a class="nav-repo" href="${url}" rel="noopener">`
  + '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">'
  + '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="8" r="2.2"/>'
  + '<path d="M6 7.2v9.6M18 10.2c0 4-6 3.3-12 5.3"/></svg>'
  + `<span class="nav-repo-text"><span>GitHub</span><span class="nav-repo-version">v${version}</span></span></a>`;
let badges = 0;
const walk = (folder) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith('.html')) {
      const html = readFileSync(path, 'utf8');
      const next = html.replace(plainLink, (_, url) => badge(url));
      if (next !== html) { writeFileSync(path, next); badges += 1; }
    }
  }
};
walk(dist);
if (badges === 0) throw new Error('no page with a link to the source found');

console.log(`dist/ built${existsSync(at('instance')) ? ' (with instance/)' : ''}`);
