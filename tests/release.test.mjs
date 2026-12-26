// G2 and G3: the release scripts with a simulated npm and simulated tags. Nothing is published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const scripts = resolve('scripts');
const project = (version) => {
  const dir = mkdtempSync(join(tmpdir(), 'ghostdrop-release-'));
  writeFileSync(join(dir, 'package.json'), `{\n  "name": "ghostdrop-cli",\n  "version": "${version}",\n  "private": true\n}\n`);
  return dir;
};
const versionOf = (tag, existing) => {
  const r = spawnSync('sh', [join(scripts, 'release-version.sh'), tag], { cwd: project(tag.slice(1)), env: { PATH: process.env.PATH, RELEASE_TAGS: existing.join(' ') }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return Object.fromEntries(r.stdout.trim().split('\n').map((l) => l.split('=')));
};

test('G3: the newest version takes the floating tags', () => {
  assert.deepEqual(versionOf('v0.4.2', ['v0.4.0', 'v0.4.1']), { version: '0.4.2', tags: '0.4.2 0.4 latest', npm_tag: 'latest' });
});
test('G3: a rerun of 0.4.1 after 0.4.2 keeps 0.4 and latest on 0.4.2', () => {
  assert.deepEqual(versionOf('v0.4.1', ['v0.4.0', 'v0.4.1', 'v0.4.2']), { version: '0.4.1', tags: '0.4.1', npm_tag: 'old-0.4.1' });
});
test('G3: a fix for an older series moves only its own series tag', () => {
  assert.deepEqual(versionOf('v0.3.9', ['v0.3.8', 'v0.4.2']), { version: '0.3.9', tags: '0.3.9 0.3', npm_tag: 'maint-0.3' });
});
test('G3: versions compare as numbers, 0.10 is newer than 0.9', () => {
  assert.equal(versionOf('v0.10.0', ['v0.9.5']).tags, '0.10.0 0.10 latest');
  assert.equal(versionOf('v0.9.6', ['v0.9.5', 'v0.10.0']).tags, '0.9.6 0.9');
});
test('G3: a pre-release only gets its own tag, also as the first release', () => {
  assert.deepEqual(versionOf('v0.5.0-rc.1', ['v0.4.2']), { version: '0.5.0-rc.1', tags: '0.5.0-rc.1', npm_tag: 'next' });
  assert.equal(versionOf('v0.1.0', []).tags, '0.1.0 0.1 latest');
});

// A fake npm: answers `view` from a list of results, logs `publish`.
const npm = (answers) => {
  const dir = project('0.4.2');
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'cli'));
  writeFileSync(join(dir, 'cli', 'README.md'), 'cli readme\n');
  writeFileSync(join(dir, 'README.md'), 'repo readme\n');
  writeFileSync(join(dir, 'answers.json'), JSON.stringify(answers));
  writeFileSync(join(dir, 'bin', 'npm'), `#!/usr/bin/env node
const fs = require('fs'), dir = ${JSON.stringify(dir)};
const a = JSON.parse(fs.readFileSync(dir + '/answers.json'));
fs.appendFileSync(dir + '/calls', process.argv.slice(2).join(' ') + '\\n');
if (process.argv[2] === 'publish') { fs.writeFileSync(dir + '/published', fs.readFileSync('README.md')); process.exit(0); }
const next = a.shift(); fs.writeFileSync(dir + '/answers.json', JSON.stringify(a));
if (next.out) process.stdout.write(next.out); if (next.err) process.stderr.write(next.err); process.exit(next.code || 0);
`);
  chmodSync(join(dir, 'bin', 'npm'), 0o755);
  // git checkout of README.md in the script: a fake git that restores it
  writeFileSync(join(dir, 'bin', 'git'), `#!/bin/sh\nprintf 'repo readme\\n' > README.md\n`);
  chmodSync(join(dir, 'bin', 'git'), 0o755);
  const r = spawnSync('sh', [join(scripts, 'release-npm.sh'), '0.4.2', 'latest'], { cwd: dir, env: { PATH: `${join(dir, 'bin')}:${process.env.PATH}`, NPM_RETRY_SECONDS: '0' }, encoding: 'utf8' });
  const calls = existsSync(join(dir, 'calls')) ? readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') : [];
  return { ...r, calls, published: existsSync(join(dir, 'published')) ? readFileSync(join(dir, 'published'), 'utf8') : null, readme: readFileSync(join(dir, 'README.md'), 'utf8') };
};
const E404 = { code: 1, err: 'npm error code E404\nnpm error 404 Not Found - GET https://registry.npmjs.org/ghostdrop-cli - Not found\n' };
const NETZ = { code: 1, err: 'npm error code ECONNRESET\nnpm error network aborted\n' };
const LIMIT = { code: 1, err: 'npm error code E429\nnpm error 429 Too Many Requests\n' };

test('G2: a registry that does not know the package fails the release instead of skipping npm', () => {
  const r = npm([E404]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /does not know ghostdrop-cli/);
  assert.equal(r.published, null);
});
test('G2: a network error is retried and then fails the release', () => {
  const r = npm([NETZ, NETZ, NETZ]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /failed 3 times/);
  assert.equal(r.published, null);
});
test('G2: a rate limit while checking the version fails instead of skipping', () => {
  const r = npm([{ out: '0.4.1\n' }, LIMIT, LIMIT, LIMIT]);
  assert.notEqual(r.status, 0);
  assert.equal(r.published, null);
});
test('G2: one hiccup, then the new version is published with the cli readme', () => {
  const r = npm([NETZ, { out: '0.4.1\n' }, E404]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.published, 'cli readme\n');
  assert.ok(r.calls.includes('publish --access public --tag latest'));
  assert.equal(r.readme, 'repo readme\n', 'repository readme restored');
});
test('G2: a version that is out already is not published again', () => {
  const r = npm([{ out: '0.4.1\n' }, { out: '0.4.2\n' }]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /published already/);
  assert.equal(r.published, null);
});
test('G2: an older npm that answers a missing version with empty output counts as missing', () => {
  const r = npm([{ out: '0.4.1\n' }, { out: '' }]);
  assert.equal(r.status, 0);
  assert.equal(r.published, 'cli readme\n');
});

// GD-15: overlapping releases. The floating tags are worked out after the
// build, from the tags at that moment, with a simulated docker. Nothing is pushed.
const floating = (version, existing) => {
  const dir = project(version);
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin', 'docker'), `#!/bin/sh\necho "$*" >> ${JSON.stringify(join(dir, 'docker.log'))}\n`);
  chmodSync(join(dir, 'bin', 'docker'), 0o755);
  mkdirSync(join(dir, 'scripts'));
  writeFileSync(join(dir, 'scripts', 'release-version.sh'), readFileSync(join(scripts, 'release-version.sh')));
  writeFileSync(join(dir, 'scripts', 'release-floating.sh'), readFileSync(join(scripts, 'release-floating.sh')));
  const r = spawnSync('sh', ['scripts/release-floating.sh', version], {
    cwd: dir, encoding: 'utf8',
    env: { PATH: `${join(dir, 'bin')}:${process.env.PATH}`, RELEASE_TAGS: existing.join(' '), IMAGES: 'example/ghostdrop' },
  });
  assert.equal(r.status, 0, r.stderr);
  const log = existsSync(join(dir, 'docker.log')) ? readFileSync(join(dir, 'docker.log'), 'utf8').trim().split('\n') : [];
  return { out: Object.fromEntries(r.stdout.trim().split('\n').map((l) => l.split('='))), log };
};

test('GD-15: 0.4.1 started first but finishing after 0.4.2 does not take latest back', () => {
  // When 0.4.1 started, it was the newest version …
  assert.equal(versionOf('v0.4.1', ['v0.4.0']).tags, '0.4.1 0.4 latest');
  // … but 0.4.2 was released while 0.4.1 was still building.
  const late = floating('0.4.1', ['v0.4.0', 'v0.4.1', 'v0.4.2']);
  assert.deepEqual(late.out, { floating: '', npm_tag: 'old-0.4.1' });
  assert.deepEqual(late.log, []);
  const newest = floating('0.4.2', ['v0.4.0', 'v0.4.1', 'v0.4.2']);
  assert.deepEqual(newest.out, { floating: '0.4 latest', npm_tag: 'latest' });
  assert.deepEqual(newest.log, [
    'buildx imagetools create -t example/ghostdrop:0.4 example/ghostdrop:0.4.2',
    'buildx imagetools create -t example/ghostdrop:latest example/ghostdrop:0.4.2',
  ]);
});

test('GD-15: the workflow queues releases and builds only the version tag', () => {
  const yml = readFileSync('.github/workflows/release.yml', 'utf8');
  assert.match(yml, /concurrency:\s*\n\s*group: release-publish\s*\n\s*cancel-in-progress: false\s*\n\s*queue: max/);
  const build = yml.slice(yml.indexOf('- name: Build and push the version'), yml.indexOf('- name: Floating tags'));
  assert.ok(build.length > 0, 'floating tags come after the build');
  assert.doesNotMatch(build, /TAGS|latest/);
  assert.match(yml, /NPM_TAG: \$\{\{ steps\.floating\.outputs\.npm_tag \}\}[\s\S]*NPM_TAG: \$\{\{ steps\.floating\.outputs\.npm_tag \}\}/);
});
