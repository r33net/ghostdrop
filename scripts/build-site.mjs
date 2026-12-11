// Builds the website into dist/: the tool from public/, the documentation and
// FAQ from site/, and, if present, the files of one installation from
// instance/ (imprint, privacy notice, its config.js). The tool itself runs
// from public/ alone; this script is only for a site like ghostdrop.de.
// Run: npm run build:site
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

console.log(`dist/ built${existsSync(at('instance')) ? ' (with instance/)' : ''}`);
