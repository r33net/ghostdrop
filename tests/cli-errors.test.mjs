// The command-line tool against a scripted server: temporary errors, broken
// answers and refused requests must never cost an open request, an answer
// that was already handed over, or a one-time link (GD-01, GD-02, GD-06, GD-09).
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as gd from '../public/js/crypto.js';

let server;
let base;
let script = {};   // action -> list of [status, body]; the last one repeats
let calls = [];

function reply(res, [status, body]) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

before(async () => {
  server = createServer((req, res) => {
    const action = new URL(req.url, 'http://x').searchParams.get('a');
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      calls.push({ action, body: raw ? JSON.parse(raw) : null });
      const list = script[action];
      if (!list) return reply(res, [404, { error: 'gone' }]);
      reply(res, list.length > 1 ? list.shift() : list[0]);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/`;
});
after(() => server.close());

let dir;
let statePath;
beforeEach(() => {
  script = {};
  calls = [];
  dir = mkdtempSync(join(tmpdir(), 'ghostdrop-err-'));
  statePath = join(dir, 'state.json');
});

function run(args, { input = '', env = {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['cli/ghostdrop.mjs', ...args], {
      env: { PATH: process.env.PATH, GHOSTDROP_SERVER: base, GHOSTDROP_STATE: statePath, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => (stdout += c));
    child.stderr.on('data', (c) => (stderr += c));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

const ids = ['AAAAAAAAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBBBBBBBB'];
function stateWith(count) {
  const made = ids.slice(0, count).map((id) => {
    const r = gd.newRequest();
    return { id, server: base, secretKey: r.secretKey, token: r.token, fingerprint: r.fingerprint, note: '', expires: 4102444800, publicKey: r.publicKey };
  });
  writeFileSync(statePath, JSON.stringify({ requests: made.map(({ publicKey, ...rest }) => rest), sent: [] }), { mode: 0o600 });
  return made;
}
const stored = () => JSON.parse(readFileSync(statePath, 'utf8'));

describe('collect (GD-01, GD-02)', () => {
  test('429, 503 and an unreadable reply keep the request; a later collect still gets the answer', async () => {
    const [req] = stateWith(1);
    const blob = await gd.sealAnswer('der PSK', req.publicKey, req.fingerprint);
    script['request.collect'] = [[429, { error: 'rate-limit' }], [503, '<html>Service Unavailable</html>'], [200, 'not json'], [200, { status: 'answered', blob }]];
    for (let i = 0; i < 3; i++) {
      const out = await run(['collect', '--json']);
      assert.notEqual(out.code, 0, `run ${i} must fail`);
      const [item] = JSON.parse(out.stdout);
      assert.equal(item.status, 'error', `run ${i}`);
      assert.equal(stored().requests.length, 1, `run ${i} keeps the key`);
    }
    const ok = await run(['collect', '--json']);
    assert.equal(ok.code, 0, ok.stderr);
    assert.equal(JSON.parse(ok.stdout)[0].secret, 'der PSK');
    assert.equal(stored().requests.length, 0);
  });

  test('only a confirmed 404 gone drops the request', async () => {
    stateWith(1);
    script['request.collect'] = [[404, { error: 'gone' }]];
    const out = await run(['collect', '--json']);
    assert.equal(out.code, 0);
    assert.equal(JSON.parse(out.stdout)[0].status, 'gone');
    assert.equal(stored().requests.length, 0);
  });

  test('a broken second answer does not swallow the first one', async () => {
    const [a] = stateWith(2);
    const blob = await gd.sealAnswer('erste Antwort', a.publicKey, a.fingerprint);
    script['request.collect'] = [[200, { status: 'answered', blob }], [200, { status: 'answered', blob: 'AAAA' }]];
    const out = await run(['collect', '--json']);
    assert.equal(out.code, 1);
    const results = JSON.parse(out.stdout);
    assert.equal(results[0].secret, 'erste Antwort');
    assert.equal(results[1].status, 'error');
    assert.doesNotMatch(out.stderr, /erste Antwort/, 'no plain text in diagnostics');
    assert.deepEqual(stored().requests.map((r) => r.id), [ids[1]]);
  });

  test('a locked state file does not swallow a fetched answer', async () => {
    const [a] = stateWith(1);
    const blob = await gd.sealAnswer('trotzdem da', a.publicKey, a.fingerprint);
    script['request.collect'] = [[200, { status: 'answered', blob }]];
    writeFileSync(statePath + '.lock', JSON.stringify({ pid: process.pid, at: Date.now() }));
    const out = await run(['collect'], { env: { GHOSTDROP_LOCK_WAIT_MS: '300' } });
    assert.equal(out.code, 1);
    assert.match(out.stdout, /trotzdem da/);
    assert.match(out.stderr, /state/);
  });
});

describe('open (GD-06)', () => {
  test('a malformed link fetches nothing', async () => {
    for (const link of [`${base}#s/${ids[0]}/kurz`, `${base}#s/zu-kurz/${'A'.repeat(43)}`]) {
      const out = await run(['open', link]);
      assert.equal(out.code, 1, link);
    }
    assert.deepEqual(calls, []);
  });

  test('a password link opened without a terminal and without a password is not lost', async () => {
    const sealed = await gd.sealSecret('mit Passwort', 'pw-123');
    script['secret.take'] = [[200, { blob: sealed.blob }], [404, { error: 'gone' }]];
    const link = `${base}#s/${ids[0]}/${sealed.key}`;
    const first = await run(['open', link]);
    assert.equal(first.code, 1);
    assert.match(first.stderr, /GHOSTDROP_PASSWORD/);
    const second = await run(['open', link], { env: { GHOSTDROP_PASSWORD: 'pw-123' } });
    assert.equal(second.code, 0, second.stderr);
    assert.equal(second.stdout, 'mit Passwort');
    assert.equal(calls.filter((c) => c.action === 'secret.take').length, 1, 'fetched once');
    const third = await run(['open', link], { env: { GHOSTDROP_PASSWORD: 'pw-123' } });
    assert.equal(third.code, 1, 'the saved copy is used once');
  });

  test('a wrong password without a terminal keeps the copy for another try', async () => {
    const sealed = await gd.sealSecret('zweiter Versuch', 'richtig');
    script['secret.take'] = [[200, { blob: sealed.blob }]];
    const link = `${base}#s/${ids[0]}/${sealed.key}`;
    assert.equal((await run(['open', link], { env: { GHOSTDROP_PASSWORD: 'falsch' } })).code, 1);
    const ok = await run(['open', link], { env: { GHOSTDROP_PASSWORD: 'richtig' } });
    assert.equal(ok.stdout, 'zweiter Versuch');
    assert.equal(calls.length, 1);
  });
});

describe('forget (GD-09)', () => {
  for (const [status, body, kept] of [[200, { ok: true }, false], [404, { error: 'gone' }, false], [503, 'down', true]]) {
    test(`withdrawal answered with ${status}`, async () => {
      stateWith(1);
      script['request.cancel'] = [[status, body]];
      const out = await run(['forget', ids[0]]);
      assert.equal(out.code, kept ? 1 : 0, out.stderr);
      assert.equal(stored().requests.length, kept ? 1 : 0);
      if (kept) assert.match(out.stderr, /--local/);
    });
  }

  test('--local forgets without asking the server', async () => {
    stateWith(1);
    const out = await run(['forget', ids[0], '--local']);
    assert.equal(out.code, 0, out.stderr);
    assert.equal(stored().requests.length, 0);
    assert.deepEqual(calls, []);
    assert.match(out.stdout, /still works|weiter/i);
  });
});

describe('state file and foreign text', () => {
  const link = (id, key) => `${base}#s/${id}/${key}`;

  test('the same id on two servers: --server decides, without it nothing happens', async () => {
    const [req] = stateWith(1);
    const state = stored();
    state.requests.push({ ...state.requests[0], server: 'https://other.example/' });
    writeFileSync(statePath, JSON.stringify(state));
    const unclear = await run(['forget', req.id, '--local']);
    assert.notEqual(unclear.code, 0);
    assert.match(unclear.stderr, /several servers/);
    assert.equal(stored().requests.length, 2);
    assert.equal((await run(['forget', req.id, '--local', '--server', base])).code, 0);
    assert.deepEqual(stored().requests.map((entry) => entry.server), ['https://other.example/']);
  });

  test('a kept copy older than a week is not used any more', async () => {
    const sealed = await gd.sealSecret('alt', 'pw');
    const day = 86400;
    const pending = (age) => writeFileSync(statePath, JSON.stringify({
      requests: [], sent: [], pending: [{ id: ids[0], server: base, blob: sealed.blob, kept: Math.floor(Date.now() / 1000) - age }],
    }));
    pending(6 * day);
    const fresh = await run(['open', link(ids[0], sealed.key)], { env: { GHOSTDROP_PASSWORD: 'pw' } });
    assert.equal(fresh.stdout.trim(), 'alt', fresh.stderr);
    pending(8 * day);
    const old = await run(['open', link(ids[0], sealed.key)], { env: { GHOSTDROP_PASSWORD: 'pw' } });
    assert.notEqual(old.code, 0);
    assert.equal(calls.filter((call) => call.action === 'secret.take').length, 1);
  });

  test('a damaged state file is reported and stays as it is', async () => {
    writeFileSync(statePath, '{"requests": [');
    const out = await run(['forget', ids[0], '--local']);
    assert.notEqual(out.code, 0);
    assert.match(out.stderr, /cannot be read/);
    assert.doesNotMatch(out.stderr, /\n\s+at /);
    assert.equal(readFileSync(statePath, 'utf8'), '{"requests": [');
  });

  test('a wrong key gives a sentence, not an error code', async () => {
    const sealed = await gd.sealSecret('x');
    const other = await gd.sealSecret('y');
    script['secret.take'] = [[200, { blob: sealed.blob }]];
    const out = await run(['open', link(ids[0], other.key)]);
    assert.notEqual(out.code, 0);
    assert.match(out.stderr, /the key does not fit/);
  });

  test('one line loses its line break, a key file with several lines keeps it', async () => {
    script.challenge = [[200, { challenge: 'x', bits: 0 }]];
    script['secret.create'] = [[201, { id: ids[0], expires: 4102444800 }]];
    const sent = async (text) => {
      const file = join(dir, 'secret.txt');
      writeFileSync(file, text);
      const out = await run(['send', '--file', file, '--no-password', '--json']);
      assert.equal(out.code, 0, out.stderr);
      const key = JSON.parse(out.stdout).link.split('/').at(-1);
      return gd.openSecret(calls.at(-1).body.blob, key);
    };
    assert.equal(await sent('hunter2\r\n'), 'hunter2');
    assert.equal(await sent('-----BEGIN-----\nabc\n-----END-----\n'), '-----BEGIN-----\nabc\n-----END-----\n');
  });

  test('an unknown command with a name every object has', async () => {
    const out = await run(['constructor']);
    assert.notEqual(out.code, 0);
    assert.doesNotMatch(out.stderr, /TypeError|\n\s+at /);
  });

  test('control characters: shown on a terminal, unchanged in a pipe', async (t) => {
    const text = 'a\u001b[2Jb\u001b]0;t\u0007c';
    const sealed = await gd.sealSecret(text);
    script['secret.take'] = [[200, { blob: sealed.blob }]];
    const piped = await run(['open', link(ids[0], sealed.key)]);
    assert.ok(piped.stdout.includes(text));
    if (process.platform !== 'linux' || spawnSync('script', ['--version']).status !== 0) return t.skip('needs script(1)');
    const seen = await new Promise((resolve) => {
      const child = spawn('script', ['-qec', `${process.execPath} cli/ghostdrop.mjs open '${link(ids[0], sealed.key)}'`, '/dev/null'], {
        env: { PATH: process.env.PATH, GHOSTDROP_STATE: statePath, TERM: 'xterm' },
      });
      let out = '';
      child.stdout.on('data', (chunk) => (out += chunk));
      child.on('close', () => resolve(out));
    });
    assert.ok(seen.includes('a\\x1b[2Jb\\x1b]0;t\\x07c'), JSON.stringify(seen));
  });

  test('a full disk leaves the old state and no half file', async (t) => {
    const full = join(dir, 'full');
    mkdirSync(full);
    if (process.platform !== 'linux' || spawnSync('mount', ['-t', 'tmpfs', '-o', 'size=32k', 'tmpfs', full]).status !== 0) {
      return t.skip('cannot mount a small tmpfs here (needs root on Linux)');
    }
    try {
      statePath = join(full, 'state.json');
      stateWith(2);
      const old = readFileSync(statePath, 'utf8');
      spawnSync('dd', ['if=/dev/zero', `of=${join(full, 'filler')}`, 'bs=1k', 'count=100'], { stdio: 'ignore' });
      const out = await run(['forget', ids[0], '--local']);
      assert.notEqual(out.code, 0);
      assert.equal(readFileSync(statePath, 'utf8'), old);
      assert.deepEqual(readdirSync(full).sort(), ['filler', 'state.json']);
    } finally {
      spawnSync('umount', [full]);
    }
  });
});

test('no files are left behind', () => {
  assert.equal(existsSync(join(dir, 'state.json.lock')), false);
  rmSync(dir, { recursive: true, force: true });
});
