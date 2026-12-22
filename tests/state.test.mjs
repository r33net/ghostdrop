// G1: several ghostdrop processes on one state file. `forget` of a sent entry needs no server,
// so many processes can run against the same file at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, statSync, existsSync, readdirSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (args, env) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['cli/ghostdrop.mjs', ...args], { env: { PATH: process.env.PATH, ...env } });
  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr += chunk));
  child.on('close', (code) => resolve({ code, stderr }));
  child.stdin.end('');
});
const fresh = (count) => {
  const dir = mkdtempSync(join(tmpdir(), 'ghostdrop-state-'));
  const path = join(dir, 'state.json');
  const sent = Array.from({ length: count }, (_, i) => ({ id: `id${i}`, server: 'https://ghostdrop.invalid/', token: 't', expires: 0, created: 0 }));
  const requests = [{ id: 'keep', server: 'https://ghostdrop.invalid/', secretKey: 'k', token: 't', fingerprint: 'f', note: '', expires: 0 }];
  writeFileSync(path, JSON.stringify({ requests, sent }), { mode: 0o600 });
  return { dir, path };
};

test('parallel forget loses no change and keeps unrelated entries', async () => {
  const { dir, path } = fresh(24);
  const results = await Promise.all(Array.from({ length: 24 }, (_, i) => run(['forget', `id${i}`], { GHOSTDROP_STATE: path })));
  assert.deepEqual(results.filter((r) => r.code !== 0), []);
  const state = JSON.parse(readFileSync(path, 'utf8'));
  assert.deepEqual(state.sent.map((e) => e.id), [], 'every forget took effect');
  assert.deepEqual(state.requests.map((e) => e.id), ['keep'], 'the open request with its key survives');
  // Unix mode only means something on POSIX; Windows is checked by its ACL below.
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(dir).filter((n) => n !== 'state.json'), [], 'no lock or temp file left');
});

test('a stale lock from a crashed process is taken over', async () => {
  const { path } = fresh(1);
  writeFileSync(path + '.lock', JSON.stringify({ pid: 999999999, at: 0 }));
  const old = new Date(Date.now() - 120_000);
  utimesSync(path + '.lock', old, old);
  const result = await run(['forget', 'id0'], { GHOSTDROP_STATE: path });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(existsSync(path + '.lock'), false);
});

test('a live lock makes ghostdrop wait and then fail without touching the file', async () => {
  const { path } = fresh(1);
  writeFileSync(path + '.lock', JSON.stringify({ pid: process.pid, at: Date.now() }));
  const before = readFileSync(path, 'utf8');
  const result = await run(['forget', 'id0'], { GHOSTDROP_STATE: path, GHOSTDROP_LOCK_WAIT_MS: '500' });
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /state file is in use/);
  assert.equal(readFileSync(path, 'utf8'), before);
});

// GD-16: on Windows the file has no Unix mode; it must not be open to everyone.
// The ACL is read as SIDs, so the check works whatever the system language.
test('Windows: the state file is not readable by Everyone, Users or Authenticated Users', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
  const { spawnSync } = await import('node:child_process');
  const { path } = fresh(1);
  const result = await run(['forget', 'id0'], { GHOSTDROP_STATE: path, SystemRoot: process.env.SystemRoot });
  assert.equal(result.code, 0, result.stderr);
  const script = `(Get-Acl -LiteralPath '${path.replace(/'/g, "''")}').Access | ForEach-Object { $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value }`;
  // PowerShell 7 (pwsh) if present. Windows PowerShell 5 fails to load Get-Acl when it
  // inherits the module path of PowerShell 7 (as on GitHub runners), so it runs without it.
  const { PSModulePath: _, ...plain } = process.env;
  let acl = spawnSync('pwsh', ['-NoProfile', '-Command', script], { encoding: 'utf8' });
  if (acl.error || acl.status !== 0) acl = spawnSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', env: plain });
  assert.equal(acl.status, 0, acl.stderr);
  const sids = acl.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const open of ['S-1-1-0', 'S-1-5-32-545', 'S-1-5-11']) assert.ok(!sids.includes(open), `${open} may read the state file`);
});
