// Limits and clean-up that protect the operator and the visitors: how much a
// chat hands out, the hourly key behind the request counters, client
// addresses, the server key, and what the clean-up leaves alone.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, chmodSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as c from '../public/js/crypto.js';
import { backends } from './backends.mjs';

for (const backend of backends) {
  describe(`limits on ${backend.name}`, { skip: !backend.available }, () => {
    const post = async (a, body) => {
      const res = await fetch(`${backend.base}?a=${a}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      return { status: res.status, body: await res.json() };
    };
    const hour = () => Math.floor(Date.now() / 3600000);
    before(() => backend.start({ powBits: 0, rateWrite: 1000 }));
    after(() => backend.stop());

    async function chat() {
      const a = c.newChat();
      const { body: { id } } = await post('chat.open', { public_key: a.publicKey, commit: a.commit, token_hash: a.tokenHash });
      const b = c.joinChat(a.publicKey, a.commit, a.fingerprint);
      await post('chat.join', { id, ciphertext: b.cipherText, nonce: b.nonce, token_hash: b.tokenHash });
      assert.equal((await post('chat.reveal', { id, token: a.token, nonce: a.nonce })).status, 200);
      return { id, a, b };
    }

    test('messages without ack are repeated up to the cap, then the chat is full', async () => {
      const { id, a, b } = await chat();
      const size = 5900;
      for (let seq = 1; seq <= 25; seq++) {
        assert.equal((await post('chat.send', { id, token: a.token, seq, blob: 'A'.repeat(size) })).status, 201);
      }
      let polls = 0;
      let last;
      for (; polls < 60; polls++) {
        last = await post('chat.poll', { id, token: b.token });
        if (last.status !== 200) break;
        assert.equal(last.body.messages.length, 25);
      }
      assert.equal(last.status, 409);
      assert.equal(last.body.error, 'chat-full');
      assert.equal(polls, Math.floor(6000000 / (25 * size)));
      // Only that side is stopped, and either side can still end the chat.
      assert.equal((await post('chat.poll', { id, token: a.token })).status, 200);
      assert.equal((await post('chat.end', { id, token: b.token })).status, 200);
      assert.equal((await post('chat.poll', { id, token: a.token })).status, 404);
    });

    test('a page that acknowledges gets each message once and never sees the cap', async () => {
      const { id, a, b } = await chat();
      let ack = 0;
      for (let seq = 1; seq <= 25; seq++) {
        await post('chat.send', { id, token: a.token, seq, blob: 'A'.repeat(5900) });
        const { status, body } = await post('chat.poll', { id, token: b.token, ack });
        assert.equal(status, 200);
        assert.deepEqual(body.messages.map((message) => message.seq), [seq]);
        ack = seq;
      }
      for (let i = 0; i < 150; i++) assert.equal((await post('chat.poll', { id, token: b.token, ack })).status, 200);
    });

    test('the key behind the request counters lives for its hour only', async () => {
      const now = hour();
      const keys = await backend.rateKeys();
      assert.equal(keys.length, 1);
      assert.ok(keys[0] >= now - 1 && keys[0] <= now, `${keys[0]}`);
      await backend.addRateKey(now - 5);
      await backend.cleanup();
      assert.ok(!(await backend.rateKeys()).includes(now - 5));
    });

    if (backend.halfRevoke) {
      test('an interrupted revoke is finished: the secret is not handed out', async () => {
        const sealed = await c.sealSecret('geheim');
        const receipt = c.newReceipt();
        const { body: { id } } = await post('secret.create', { blob: sealed.blob, ttl: 3600, receipt_hash: receipt.tokenHash });
        await backend.halfRevoke(id);
        const taken = await post('secret.take', { id });
        assert.equal(taken.status, 404, JSON.stringify(taken.body));
        assert.equal(await backend.stored('secrets', id), null);
        assert.equal((await post('secret.revoke', { id, token: receipt.token })).body.status, 'revoked');
      });
    }
  });
}

describe('PHP helpers', { skip: spawnSync('php', ['-v']).status !== 0 }, () => {
  let dir;
  let config;
  // Root reads every file, so the permission checks run as nobody then.
  const asUser = process.getuid?.() === 0 ? { uid: 65534, gid: 65534 } : {};
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'ghostdrop-limits-'));
    chmodSync(dir, 0o777);
    config = join(dir, 'config.php');
    writeFileSync(config, `<?php return ['data_dir' => '${dir}/data', 'ip_header' => getenv('IP_HEADER') ?: null, 'ip_header_hops' => (int) (getenv('HOPS') ?: 1)];`);
  });
  after(() => rmSync(dir, { recursive: true, force: true }));
  const options = (env) => ({ env: { ...process.env, GHOSTDROP_CONFIG: config, ...env }, encoding: 'utf8', ...asUser });
  const php = (code, env = {}) => {
    const run = spawnSync('php', ['-r', `require 'api/lib.php'; ${code}`], options(env));
    assert.equal(run.status, 0, run.stdout + run.stderr);
    return run.stdout;
  };
  const net = (ip) => php(`echo gd_client_net('${ip}');`);
  const client = (header, hops) => php(
    `$_SERVER['REMOTE_ADDR'] = '192.0.2.9'; $_SERVER['HTTP_X_FORWARDED_FOR'] = '${header}'; echo gd_client_ip();`,
    { IP_HEADER: 'HTTP_X_FORWARDED_FOR', HOPS: String(hops) },
  );

  test('IPv6 clients are counted per /64, IPv4 per address', () => {
    assert.equal(net('2001:db8:1:2::1'), net('2001:db8:1:2:ffff::9'));
    assert.notEqual(net('2001:db8:1:2::1'), net('2001:db8:1:3::1'));
    assert.equal(net('::ffff:192.0.2.1'), '192.0.2.1');
    assert.equal(net('192.0.2.1'), '192.0.2.1');
  });

  test('a forwarded header counts from the right, a bad one falls back', () => {
    assert.equal(client('203.0.113.7, 198.51.100.4', 1), '198.51.100.4');
    assert.equal(client('1.1.1.1, 198.51.100.4, 10.0.0.1', 2), '198.51.100.4');
    assert.equal(client('198.51.100.4', 3), '192.0.2.9');
    assert.equal(client('nonsense', 1), '192.0.2.9');
  });

  test('the server key: one key for parallel starts, a short file is replaced', async () => {
    const keys = await Promise.all(Array.from({ length: 12 }, () => new Promise((resolve) => {
      const child = spawn('php', ['-r', "require 'api/lib.php'; echo bin2hex(gd_server_key());"], options());
      let out = '';
      child.stdout.on('data', (chunk) => (out += chunk));
      child.on('close', () => resolve(out));
    })));
    assert.match(keys[0], /^[0-9a-f]{64}$/);
    assert.equal(new Set(keys).size, 1);
    const file = join(dir, 'data', 'server.key');
    assert.equal(statSync(file).mode & 0o777, 0o600);
    php(`file_put_contents('${file}', 'short');`);
    assert.match(php('echo bin2hex(gd_server_key());'), /^[0-9a-f]{64}$/);
    assert.equal(readFileSync(file).length, 32);
    assert.deepEqual(readdirSync(join(dir, 'data')).filter((name) => name.endsWith('.tmp')), []);
  });

  test('the clean-up leaves a record it cannot read, and removes a broken one', () => {
    const secrets = join(dir, 'data', 'secrets');
    php("gd_dir('secrets');");
    const locked = join(secrets, `${'A'.repeat(22)}.json`);
    const broken = join(secrets, `${'B'.repeat(22)}.json`);
    php(`file_put_contents('${locked}', '{"exp":4102444800}'); chmod('${locked}', 0); file_put_contents('${broken}', '{');`);
    php('gd_sweep();');
    assert.equal(existsSync(locked), true);
    assert.equal(existsSync(broken), false);
  });

  test('a record that cannot be read is a storage error, not "gone"', () => {
    const file = join(dir, 'data', 'secrets', `${'C'.repeat(22)}.json`);
    php(`file_put_contents('${file}', '{"exp":4102444800}'); chmod('${file}', 0);`);
    assert.match(php(`gd_peek('secrets', '${'C'.repeat(22)}');`), /storage/);
    assert.equal(php(`echo json_encode(gd_peek('secrets', '${'D'.repeat(22)}'));`), 'null');
  });

  test('cleanup.php creates no folders and reports a closed data folder', () => {
    const run = (data) => {
      const own = join(dir, 'own.php');
      writeFileSync(own, `<?php return ['data_dir' => '${data}'];`);
      return spawnSync('php', ['api/cleanup.php'], options({ GHOSTDROP_CONFIG: own }));
    };
    const fresh = join(dir, 'fresh');
    assert.equal(run(fresh).status, 0);
    assert.equal(existsSync(fresh), false);
    const closed = join(dir, 'closed');
    mkdirSync(closed);
    chmodSync(closed, 0);
    const out = run(closed);
    assert.equal(out.status, 1);
    assert.match(out.stderr, /no access/);
    chmodSync(closed, 0o700);
  });
});

test('Docker start: a typo in a number stops it instead of turning a limit off', { skip: process.platform === 'win32' }, () => {
  const text = readFileSync('docker/entrypoint.sh', 'utf8');
  const check = text.slice(text.indexOf('# A typo must not'), text.indexOf('exec httpd'));
  const run = (env) => spawnSync('sh', ['-c', `set -eu\n${check}`], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  assert.equal(run({}).status, 0);
  assert.equal(run({ GHOSTDROP_RATE_WRITE: '0', GHOSTDROP_POW_BITS: '18' }).status, 0);
  const bad = run({ GHOSTDROP_MAX_TEXT_BYTES: '64k' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /GHOSTDROP_MAX_TEXT_BYTES must be a whole number/);
});

test('Slack notice: a branch name cannot add markup', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ghostdrop-notify-'));
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin', 'curl'), `#!/bin/sh\ncat > '${dir}/sent'\n`, { mode: 0o755 });
  const run = spawnSync('sh', ['scripts/notify-slack.sh'], {
    encoding: 'utf8',
    env: {
      PATH: `${join(dir, 'bin')}:${process.env.PATH}`, SLACK_WEBHOOK_URL: 'https://hooks.example/x', EVENT: 'workflow_run',
      REPO: 'r/g', RUN_URL: 'https://example.org/1', RUN_NAME: 'CI', RUN_CONCLUSION: 'success', RUN_BRANCH: 'x<!channel>&y',
    },
  });
  assert.equal(run.status, 0, run.stderr);
  const { text } = JSON.parse(readFileSync(join(dir, 'sent'), 'utf8'));
  assert.ok(text.includes('x&lt;!channel&gt;&amp;y'), text);
  assert.ok(!text.includes('Pull Request'), text);
  rmSync(dir, { recursive: true, force: true });
});
