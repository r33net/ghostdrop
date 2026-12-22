// PHP backend with a storage that fails (GD-08): a write that did not reach
// the disk completely must not be reported as stored, and a storage error is
// a 500, never a 409 "answered".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as c from '../public/js/crypto.js';

const havePhp = spawnSync('php', ['-v']).status === 0;
let server;
let dir;
let base;
let mounted = false;

async function start(dataDir) {
  server?.kill();
  const config = join(dir, 'config.php');
  writeFileSync(config, `<?php return ['data_dir' => '${dataDir}', 'pow_bits' => 0, 'rate_limits' => ['write' => 0, 'read' => 0]];`);
  const port = 22000 + Math.floor(Math.random() * 2000);
  server = spawn('php', ['-S', `127.0.0.1:${port}`, 'scripts/dev-router.php'], {
    env: { ...process.env, GHOSTDROP_CONFIG: config }, stdio: 'ignore',
  });
  base = `http://127.0.0.1:${port}/api/`;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${base}?a=info`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
}

const post = async (a, body) => {
  const res = await fetch(`${base}?a=${a}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

before(() => {
  if (havePhp) dir = mkdtempSync(join(tmpdir(), 'ghostdrop-storage-'));
});
after(() => {
  server?.kill();
  if (mounted) spawnSync('umount', [join(dir, 'full')]);
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('a broken receipt folder: no secret without its receipt', { skip: !havePhp }, async () => {
  const data = join(dir, 'broken');
  mkdirSync(data);
  writeFileSync(join(data, 'receipts'), 'a file where the folder should be');
  await start(data);
  const sealed = await c.sealSecret('mit Beleg');
  const receipt = c.newReceipt();
  const created = await post('secret.create', { blob: sealed.blob, ttl: 3600, receipt_hash: receipt.tokenHash });
  assert.equal(created.status, 500);
  assert.equal(created.body.error, 'storage');
  assert.deepEqual(existsSync(join(data, 'secrets')) ? readdirSync(join(data, 'secrets')) : [], []);
  // Without a receipt the same server still works.
  assert.equal((await post('secret.create', { blob: sealed.blob, ttl: 3600 })).status, 201);
});

test('a broken answer folder is a storage error, not "answered"', { skip: !havePhp }, async () => {
  // A data folder of its own: the cleanup that runs now and then creates every subfolder.
  const data = join(dir, 'broken-answers');
  mkdirSync(data);
  writeFileSync(join(data, 'answers'), 'a file where the folder should be');
  await start(data);
  const req = c.newRequest();
  const { body } = await post('request.create', { public_key: req.publicKey, token_hash: req.tokenHash, ttl: 3600 });
  const answer = await post('request.answer', { id: body.id, blob: await c.sealAnswer('x', req.publicKey, req.fingerprint) });
  assert.equal(answer.status, 500);
  assert.equal(answer.body.error, 'storage');
});

test('a full disk: a half written record is not confirmed', async (t) => {
  if (!havePhp) return t.skip('no php');
  const full = join(dir, 'full');
  mkdirSync(full);
  // A tiny RAM disk. Needs root (Linux); elsewhere the test is skipped.
  mounted = spawnSync('mount', ['-t', 'tmpfs', '-o', 'size=64k', 'tmpfs', full]).status === 0;
  if (!mounted) return t.skip('cannot mount a small tmpfs here (needs root on Linux)');
  await start(join(full, 'data'));
  const req = c.newRequest();
  const { body } = await post('request.create', { public_key: req.publicKey, token_hash: req.tokenHash, ttl: 3600 });
  // Fill the disk so the answer only fits halfway.
  const filler = join(full, 'filler');
  spawnSync('dd', ['if=/dev/zero', `of=${filler}`, 'bs=1k', 'count=60'], { stdio: 'ignore' });
  const blob = await c.sealAnswer('x'.repeat(20000), req.publicKey, req.fingerprint);
  const answer = await post('request.answer', { id: body.id, blob });
  assert.equal(answer.status, 500);
  assert.equal(answer.body.error, 'storage');
  assert.equal(existsSync(join(full, 'data', 'answers', `${body.id}.json`)), false);
  // With room again the same answer goes through.
  rmSync(filler);
  assert.equal((await post('request.answer', { id: body.id, blob })).status, 201);
});
