// The command-line tool against both backends: what it prints, what it keeps
// in its state file and what it sends to a webhook.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backends } from './backends.mjs';

function run(args, { input = '', env = {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['cli/ghostdrop.mjs', ...args], {
      env: { PATH: process.env.PATH, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

for (const backend of backends) {
  describe(`CLI on ${backend.name}`, { skip: !backend.available }, () => {
    let dir;
    let env;
    const cli = (args, options = {}) => run(args, { ...options, env: { ...env, ...options.env } });

    before(async () => {
      await backend.start();
      dir = mkdtempSync(join(tmpdir(), 'ghostdrop-cli-'));
      env = { GHOSTDROP_SERVER: backend.base.replace(/api\/$/, ''), GHOSTDROP_STATE: join(dir, 'state.json') };
    });
    after(async () => {
      await backend.stop();
      rmSync(dir, { recursive: true, force: true });
    });

    test('send without password, open once', async () => {
      const sent = await cli(['send', '--no-password', '--ttl', '1h', '--json'], { input: 'Zugang: geheim\n' });
      assert.equal(sent.code, 0, sent.stderr);
      const { link, password } = JSON.parse(sent.stdout);
      assert.match(link, /#s\/[\w-]{22}\/[\w-]{43}$/);
      assert.equal(password, null);

      const opened = await cli(['open', link]);
      assert.equal(opened.code, 0, opened.stderr);
      assert.equal(opened.stdout, 'Zugang: geheim');

      const again = await cli(['open', link]);
      assert.equal(again.code, 1);
      assert.match(again.stderr, /not found/);
    });

    test('generated password protects the link', async () => {
      const sent = await cli(['send', '--json'], { input: 'pä$$wort' });
      const { link, password } = JSON.parse(sent.stdout);
      assert.match(password, /^([a-z2-9]{4}-){3}[a-z2-9]{4}$/);

      const missing = await cli(['open', link]);
      assert.equal(missing.code, 1);
      assert.match(missing.stderr, /needs a password/);

      // The failed attempt above consumed the secret: send again for the good path.
      const second = JSON.parse((await cli(['send', '--json'], { input: 'pä$$wort' })).stdout);
      const wrong = await cli(['open', second.link], { env: { GHOSTDROP_PASSWORD: 'falsch' } });
      assert.equal(wrong.code, 1);
      assert.match(wrong.stderr, /wrong password/);

      const third = JSON.parse((await cli(['send', '--json'], { input: 'pä$$wort' })).stdout);
      const opened = await cli(['open', third.link, '--json'], { env: { GHOSTDROP_PASSWORD: ` ${third.password} ` } });
      assert.deepEqual(JSON.parse(opened.stdout), { secret: 'pä$$wort' });
    });

    test('read receipt shows up in status', async () => {
      const { link, id } = JSON.parse((await cli(['send', '--no-password', '--json'], { input: 'x' })).stdout);
      const entry = () => cli(['status', '--json']).then((result) => JSON.parse(result.stdout).find((item) => item.id === id));
      assert.equal((await entry()).status, 'waiting');
      await cli(['open', link]);
      assert.equal((await entry()).status, 'read');
    });

    test('revoke deletes an unread secret', async () => {
      const { link, id } = JSON.parse((await cli(['send', '--no-password', '--json'], { input: 'x' })).stdout);
      const done = await cli(['revoke', id, '--json']);
      assert.equal(done.code, 0, done.stderr);
      assert.equal(JSON.parse(done.stdout).status, 'revoked');
      assert.equal((await cli(['open', link])).code, 1);
      const status = JSON.parse((await cli(['status', '--json'])).stdout).find((item) => item.id === id);
      assert.equal(status.status, 'revoked');

      // Too late once it was opened.
      const second = JSON.parse((await cli(['send', '--no-password', '--json'], { input: 'x' })).stdout);
      await cli(['open', second.link]);
      const late = await cli(['revoke', second.id, '--json']);
      assert.equal(late.code, 1);
      assert.equal(JSON.parse(late.stdout).status, 'read');
      assert.equal((await cli(['revoke', 'AAAAAAAAAAAAAAAAAAAAAA'])).code, 1);
    });

    test('request, answer, collect', async () => {
      const made = await cli(['request', '--note', 'PSK Partner', '--json']);
      assert.equal(made.code, 0, made.stderr);
      const { link, id } = JSON.parse(made.stdout);
      assert.match(link, /#r\/[\w-]{22}\/[\w-]{22}$/);
      if (process.platform !== 'win32') assert.equal(statSync(env.GHOSTDROP_STATE).mode & 0o777, 0o600);
      assert.ok(JSON.parse(readFileSync(env.GHOSTDROP_STATE, 'utf8')).requests.some((entry) => entry.id === id));

      const first = await cli(['collect', id, '--json']);
      assert.equal(first.code, 0, first.stderr);
      const pending = JSON.parse(first.stdout);
      assert.equal(pending[0].status, 'pending');

      const answered = await cli(['answer', link], { input: 'der PSK' });
      assert.equal(answered.code, 0, answered.stderr);
      const twice = await cli(['answer', link], { input: 'noch einer' });
      assert.equal(twice.code, 1);
      assert.match(twice.stderr, /already has an answer/);

      const collected = JSON.parse((await cli(['collect', id, '--json'])).stdout);
      assert.deepEqual(collected, [{ id, note: 'PSK Partner', status: 'answered', secret: 'der PSK' }]);
      assert.ok(!JSON.parse(readFileSync(env.GHOSTDROP_STATE, 'utf8')).requests.some((entry) => entry.id === id));
    });

    test('answer refuses a link with a changed check code', async () => {
      const { link } = JSON.parse((await cli(['request', '--json'])).stdout);
      const forged = link.replace(/.$/, (last) => (last === 'A' ? 'B' : 'A'));
      const result = await cli(['answer', forged], { input: 'nicht senden' });
      assert.equal(result.code, 1);
      assert.match(result.stderr, /does not match the link/);
    });

    test('forget withdraws a request', async () => {
      const { link, id } = JSON.parse((await cli(['request', '--json'])).stdout);
      assert.equal((await cli(['forget', id])).code, 0);
      const result = await cli(['answer', link], { input: 'zu spät' });
      assert.equal(result.code, 1);
      assert.match(result.stderr, /not found/);
    });

    test('an id that begins with "--" is an id, not an option', async () => {
      const id = '--8T2_zdtD4glnsuej4mbQ';
      const state = join(dir, 'dashes.json');
      writeFileSync(state, JSON.stringify({ requests: [{ id, server: env.GHOSTDROP_SERVER, token: 'A'.repeat(43), secretKey: 'A'.repeat(43) }], sent: [], pending: [] }), { mode: 0o600 });
      const collected = await cli(['collect', id, '--json'], { env: { GHOSTDROP_STATE: state } });
      assert.equal(JSON.parse(collected.stdout || 'null')?.[0]?.id, id, collected.stderr);
      const typo = await cli(['status', '--jsno']);
      assert.equal(typo.code, 1);
      assert.match(typo.stderr, /unknown option --jsno/);
    });

    test('--notify posts the link and never the password', async () => {
      const bodies = [];
      const hook = createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          bodies.push(body);
          res.end('ok');
        });
      });
      await new Promise((resolve) => hook.listen(0, '127.0.0.1', resolve));
      try {
        const sent = await cli(['send', '--notify', '--json'], {
          input: 'geheim',
          env: { GHOSTDROP_WEBHOOK: `http://127.0.0.1:${hook.address().port}/hook` },
        });
        assert.equal(sent.code, 0, sent.stderr);
        const { link, password } = JSON.parse(sent.stdout);
        assert.equal(bodies.length, 1);
        assert.ok(JSON.parse(bodies[0]).text.includes(link));
        assert.ok(!bodies[0].includes(password));
        assert.ok(!bodies[0].includes('geheim'));
      } finally {
        hook.close();
      }
    });

    test('refuses an empty secret and plain http', async () => {
      const empty = await cli(['send'], { input: '' });
      assert.match(empty.stderr, /secret is empty/);
      const http = await cli(['send', '--server', 'http://example.org'], { input: 'x' });
      assert.match(http.stderr, /must use https/);
    });
  });
}
