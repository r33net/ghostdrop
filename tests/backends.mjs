// Starts each backend for the API tests and gives the tests a few hooks into
// its storage: what is stored for an id, make a secret expire or a chat go
// quiet, run cleanup.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const ORIGIN = 'https://frontend.example';
const SETTINGS = { powBits: 8, rateWrite: 40 };

async function waitFor(url) {
  for (let i = 0; i < 300; i++) {
    try {
      await fetch(`${url}?a=info`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`backend at ${url} did not start`);
}

/** PHP backend: files in a temporary data folder, served by php -S. */
function php() {
  let server;
  let dir;
  const file = (kind, id) => join(dir, 'data', kind, `${id}.json`);
  const read = (kind, id) => (existsSync(file(kind, id)) ? JSON.parse(readFileSync(file(kind, id), 'utf8')) : null);
  return {
    name: 'php',
    available: spawnSync('php', ['-v']).status === 0,
    receiptFields: ['exp', 'read', 'revoked', 'secret_exp', 'th'],
    async start(options = {}) {
      const settings = { ...SETTINGS, ...options };
      dir = mkdtempSync(join(tmpdir(), 'ghostdrop-'));
      const config = join(dir, 'config.php');
      writeFileSync(config, `<?php return [
        'data_dir' => '${dir}/data',
        'allowed_origins' => ['${ORIGIN}'],
        'pow_bits' => ${settings.powBits},
        'rate_limits' => ['write' => ${settings.rateWrite}, 'read' => 0],
        'test_hooks' => true,
      ];`);
      const port = 18000 + Math.floor(Math.random() * 2000);
      server = spawn('php', ['-S', `127.0.0.1:${port}`, 'scripts/dev-router.php'], {
        env: { ...process.env, GHOSTDROP_CONFIG: config, PHP_CLI_SERVER_WORKERS: '4' },
        stdio: 'ignore',
      });
      this.config = config;
      this.base = `http://127.0.0.1:${port}/api/`;
      await waitFor(this.base);
    },
    async stop() {
      server?.kill();
      if (dir) rmSync(dir, { recursive: true, force: true });
    },
    async stored(kind, id) {
      return read(kind, id);
    },
    async expireSecret(id) {
      writeFileSync(file('secrets', id), JSON.stringify({ ...read('secrets', id), exp: 1 }));
    },
    async quietChat(id) {
      writeFileSync(file('chats', id), JSON.stringify({ ...read('chats', id), last: 1 }));
    },
    /** Hours (Unix time / 3600) that have a key for the request counters. */
    async rateKeys() {
      return readdirSync(join(dir, 'data')).map((name) => /^rate-(\d+)\.key$/.exec(name)?.[1]).filter(Boolean).map(Number);
    },
    async addRateKey(hour) {
      writeFileSync(join(dir, 'data', `rate-${hour}.key`), Buffer.alloc(32, 7));
    },
    /** A revoke that stopped after marking the receipt: the secret is still there. */
    async halfRevoke(id) {
      writeFileSync(file('receipts', id), JSON.stringify({ ...read('receipts', id), revoked: 1797370000 }));
    },
    /** The next request that reaches the named point in api/ waits there for ms. */
    pause(point, ms) {
      writeFileSync(join(dir, 'data', 'test-pause'), `${point} ${ms}`);
    },
    async cleanup() {
      const run = spawnSync('php', ['api/cleanup.php'], {
        env: { ...process.env, GHOSTDROP_CONFIG: this.config }, encoding: 'utf8',
      });
      if (!/files removed/.test(run.stdout)) throw new Error(`cleanup.php: ${run.stdout}${run.stderr}`);
    },
  };
}

/** Cloudflare backend: the Worker in wrangler dev with a local D1 database. */
function worker() {
  let server;
  let dir;
  const config = 'worker/wrangler.test.jsonc';
  const env = { ...process.env, CI: 'true', WRANGLER_SEND_METRICS: 'false' };
  const wrangler = (args) =>
    spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args, '-c', config], { env, encoding: 'utf8' });
  const sql = (command) => {
    const run = wrangler(['d1', 'execute', 'ghostdrop', '--local', '--persist-to', dir, '--json', '--command', command]);
    const start = run.stdout.indexOf('[\n');
    if (run.status !== 0 || start < 0) throw new Error(`wrangler d1 execute: ${run.stdout}${run.stderr}`);
    return JSON.parse(run.stdout.slice(start))[0].results;
  };
  return {
    name: 'worker',
    available: existsSync('node_modules/wrangler/bin/wrangler.js'),
    receiptFields: ['exp', 'read_at', 'revoked_at', 'secret_exp', 'th'],
    async start(options = {}) {
      const settings = { ...SETTINGS, ...options };
      dir = mkdtempSync(join(tmpdir(), 'ghostdrop-worker-'));
      const migrate = wrangler(['d1', 'migrations', 'apply', 'ghostdrop', '--local', '--persist-to', dir]);
      if (migrate.status !== 0) throw new Error(`wrangler d1 migrations apply: ${migrate.stdout}${migrate.stderr}`);
      const port = 20000 + Math.floor(Math.random() * 2000);
      server = spawn(process.execPath, [
        'node_modules/wrangler/bin/wrangler.js', 'dev', '-c', config,
        '--port', String(port), '--persist-to', dir, '--test-scheduled',
        '--var', `POW_BITS:${settings.powBits}`, '--var', `RATE_WRITE:${settings.rateWrite}`,
      ], { env, stdio: 'ignore' });
      this.port = port;
      this.base = `http://127.0.0.1:${port}/api/`;
      await waitFor(this.base);
    },
    async stop() {
      server?.kill('SIGTERM');
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (dir) rmSync(dir, { recursive: true, force: true });
    },
    async stored(kind, id) {
      const [row] = sql(`SELECT * FROM ${kind} WHERE id = '${id}'`);
      if (!row) return null;
      const { id: _, ...fields } = row;
      return fields;
    },
    async expireSecret(id) {
      sql(`UPDATE secrets SET exp = 1 WHERE id = '${id}'`);
    },
    async quietChat(id) {
      sql(`UPDATE chats SET last = 1 WHERE id = '${id}'`);
    },
    async rateKeys() {
      return sql("SELECT key FROM meta WHERE key LIKE 'rate_key:%'").map((row) => Number(row.key.slice(9)));
    },
    async addRateKey(hour) {
      sql(`INSERT INTO meta (key, value) VALUES ('rate_key:${hour}', 'x')`);
    },
    async cleanup() {
      const response = await fetch(`http://127.0.0.1:${this.port}/__scheduled?cron=*/15+*+*+*+*`);
      if (!response.ok) throw new Error(`scheduled handler: ${response.status}`);
    },
  };
}

export const backends = [php(), worker()];
