// Bundles the pinned @noble packages into one ES module that the browser can
// load without a build step. The output is committed so that a plain file
// upload is enough to deploy ghostdrop.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const out = 'public/js/vendor/noble.js';
const pkg = (name) => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
const versions = ['@noble/post-quantum', '@noble/curves', '@noble/hashes']
  .map((n) => `${n} ${pkg(n).version}`).join(', ');

await build({
  entryPoints: ['vendor-src/noble-entry.mjs'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  outfile: out,
  banner: { js: `/*! ${versions} | MIT License | (c) Paul Miller (paulmillr.com) | see noble.LICENSE.txt */` },
});
copyFileSync('node_modules/@noble/post-quantum/LICENSE', 'public/js/vendor/noble.LICENSE.txt');

const hash = createHash('sha256').update(readFileSync(out)).digest('hex');
writeFileSync('public/js/vendor/noble.sha256', `${hash}  noble.js\n`);
console.log(`${out}: ${versions}\nsha256 ${hash}`);
