// ghostdrop API on Cloudflare Workers with a D1 database.
//
// Speaks the same API as the PHP backend in api/ (see docs/API.md), so the
// page in public/ works with either. The Worker stores opaque blobs with an
// expiry time and hands each one out exactly once. It never sees keys or
// plain text and writes no logs.
//
// Settings come from variables in the Wrangler configuration:
//   TTL_OPTIONS      lifetimes in seconds, comma separated   (3600,86400,604800)
//   MAX_TEXT_BYTES   largest secret in bytes                 (65536)
//   MAX_SECRET_BLOB  base64url characters, only to override  (from MAX_TEXT_BYTES)
//   MAX_ANSWER_BLOB  base64url characters, only to override  (from MAX_TEXT_BYTES)
//   POW_BITS         proof of work, 0 turns it off           (16)
//   RATE_WRITE       write requests per client and hour      (30)
//   RATE_READ        read requests per client and hour       (300)
//   RECEIPT_DAYS     days a read receipt outlives its secret (7)
//   ALLOWED_ORIGINS  origins for CORS, comma separated       (none)

const ID_RE = /^[A-Za-z0-9_-]{22}$/;
const B64U_RE = /^[A-Za-z0-9_-]+$/;
const PUBLIC_KEY_BYTES = 1216; // X-Wing public key
const SECRET_BLOB_MIN = 380; // base64url characters
const ANSWER_BLOB_MIN = 1870;
const POW_MAX_AGE = 300; // seconds a challenge stays valid
const BODY_EXTRA = 4096; // room for the other JSON fields next to a blob
// Same formula as blobLimits() in public/js/crypto.js: padding to 256 bytes,
// header with salt or X-Wing ciphertext (1120 bytes), IV, GCM tag, base64url.
function blobLimits(maxText) {
  const padded = Math.ceil((4 + maxText) / 256) * 256;
  const chars = (bytes) => Math.ceil((bytes * 4) / 3);
  return { secret: chars(2 + 16 + 12 + padded + 16), answer: chars(2 + 1120 + 12 + padded + 16) };
}

const ROUTES = {
  info: 'GET',
  challenge: 'GET',
  'secret.create': 'POST',
  'secret.status': 'GET',
  'secret.take': 'POST',
  'secret.receipt': 'POST',
  'secret.revoke': 'POST',
  'request.create': 'POST',
  'request.get': 'GET',
  'request.answer': 'POST',
  'request.collect': 'POST',
  'request.cancel': 'POST',
};
const WRITES = ['secret.create', 'request.create', 'request.answer'];

const encoder = new TextEncoder();

class Fail extends Error {
  constructor(status, code, headers = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

// ------------------------------------------------------------------ helpers

function settings(env) {
  const number = (value, fallback) => (value === undefined || value === '' ? fallback : Number(value));
  const list = (value) => String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
  const ttl = list(env.TTL_OPTIONS).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const maxText = number(env.MAX_TEXT_BYTES, 65536);
  const limits = blobLimits(maxText);
  return {
    ttlOptions: ttl.length > 0 ? ttl : [3600, 86400, 604800],
    maxText,
    maxSecretBlob: number(env.MAX_SECRET_BLOB, limits.secret),
    maxAnswerBlob: number(env.MAX_ANSWER_BLOB, limits.answer),
    powBits: number(env.POW_BITS, 16),
    rateLimits: { write: number(env.RATE_WRITE, 30), read: number(env.RATE_READ, 300) },
    receiptDays: number(env.RECEIPT_DAYS, 7),
    allowedOrigins: list(env.ALLOWED_ORIGINS),
  };
}

const now = () => Math.floor(Date.now() / 1000);

function toB64u(bytes) {
  let text = '';
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64u(text) {
  if (typeof text !== 'string' || !B64U_RE.test(text)) return null;
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

const decodedLength = (text) => (fromB64u(text) || []).length;

async function sha256(data) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? encoder.encode(data) : data));
}

async function hmac(key, text) {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(text)));
}

function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function leadingZeroBits(hash) {
  let bits = 0;
  for (const byte of hash) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    return bits + Math.clz32(byte) - 24;
  }
  return bits;
}

const newId = () => toB64u(crypto.getRandomValues(new Uint8Array(16)));

// --------------------------------------------------------------- validation

function string(data, key) {
  const value = data[key];
  if (typeof value !== 'string' || value === '') throw new Fail(400, `bad-${key}`);
  return value;
}

function id(data) {
  const value = string(data, 'id');
  if (!ID_RE.test(value)) throw new Fail(400, 'bad-id');
  return value;
}

function blob(data, min, max) {
  const value = string(data, 'blob');
  if (value.length < min || value.length > max || !B64U_RE.test(value)) throw new Fail(400, 'bad-blob');
  return value;
}

function ttl(data, config) {
  if (!Number.isInteger(data.ttl) || !config.ttlOptions.includes(data.ttl)) throw new Fail(400, 'bad-ttl');
  return data.ttl;
}

async function body(request, config) {
  const text = await request.text();
  let data = null;
  if (text.length <= Math.max(config.maxSecretBlob, config.maxAnswerBlob) + BODY_EXTRA) {
    try {
      data = JSON.parse(text);
    } catch { /* handled below */ }
  }
  if (data === null || typeof data !== 'object') throw new Fail(400, 'bad-json');
  return data;
}

// -------------------------------------------------------- abuse protection

let cachedKey = null;

/** Random server key, created on first use and kept in the database. */
async function serverKey(db) {
  if (cachedKey) return cachedKey;
  await db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('server_key', ?1)")
    .bind(toB64u(crypto.getRandomValues(new Uint8Array(32)))).run();
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'server_key'").first();
  cachedKey = fromB64u(row.value);
  return cachedKey;
}

/**
 * Counts requests per client and hour. The address is only kept as a keyed
 * hash that changes every hour, so the counters cannot be traced back.
 */
async function rateLimit(db, request, limit, name) {
  if (limit <= 0) return;
  const hour = Math.floor(now() / 3600);
  const address = request.headers.get('CF-Connecting-IP') || '';
  const bucket = toB64u(await hmac(await serverKey(db), `${name}|${hour}|${address}`));
  const row = await db.prepare(
    'INSERT INTO rate (bucket, count, exp) VALUES (?1, 1, ?2) ON CONFLICT (bucket) DO UPDATE SET count = count + 1 RETURNING count',
  ).bind(bucket, (hour + 2) * 3600).first();
  if (row.count > limit) {
    throw new Fail(429, 'rate-limit', { 'Retry-After': String(3600 - (now() % 3600)) });
  }
}

async function powChallenge(db, config) {
  const payload = `${now()}.${toB64u(crypto.getRandomValues(new Uint8Array(12)))}.${config.powBits}`;
  const mac = toB64u(await hmac(await serverKey(db), payload));
  return { challenge: `${payload}.${mac}`, bits: config.powBits };
}

/** Checks the proof of work of a write request. Each challenge works once. */
async function powVerify(db, config, data) {
  if (config.powBits <= 0) return;
  const pow = data.pow;
  const challenge = pow && typeof pow === 'object' ? pow.challenge : null;
  const nonce = pow && typeof pow === 'object' ? pow.nonce : null;
  if (typeof challenge !== 'string' || typeof nonce !== 'string' || challenge.length > 200 || !/^\d{1,20}$/.test(nonce)) {
    throw new Fail(400, 'bad-pow');
  }
  const parts = challenge.split('.');
  if (parts.length !== 4) throw new Fail(400, 'bad-pow');
  const [time, random, bits, mac] = parts;
  const expected = toB64u(await hmac(await serverKey(db), `${time}.${random}.${bits}`));
  if (!equal(expected, mac) || !/^\d+$/.test(time) || !/^\d+$/.test(bits)) throw new Fail(400, 'bad-pow');
  if (Number(time) < now() - POW_MAX_AGE || Number(time) > now() + 5) throw new Fail(400, 'pow-expired');
  if (leadingZeroBits(await sha256(`${challenge}:${nonce}`)) < Number(bits)) throw new Fail(400, 'bad-pow');
  const used = await db.prepare('INSERT OR IGNORE INTO pow_used (hash, exp) VALUES (?1, ?2)')
    .bind(toB64u(await sha256(challenge)), now() + POW_MAX_AGE + 60).run();
  if (used.meta.changes === 0) throw new Fail(400, 'pow-used');
}

async function tokenMatches(token, hash) {
  const bytes = fromB64u(token);
  return bytes !== null && equal(toB64u(await sha256(bytes)), hash);
}

/** Removes expired rows. Runs from the cron trigger. */
async function sweep(db) {
  const time = now();
  const results = await db.batch(
    ['secrets', 'receipts', 'requests', 'answers', 'pow_used', 'rate']
      .map((table) => db.prepare(`DELETE FROM ${table} WHERE exp < ?1`).bind(time)),
  );
  return results.reduce((sum, result) => sum + result.meta.changes, 0);
}

// ------------------------------------------------------------------ actions

async function handle(action, data, db, config) {
  const time = now();

  switch (action) {
    case 'info':
      return [200, {
        version: 1,
        ttl_options: config.ttlOptions,
        max_text_bytes: config.maxText,
        max_secret_blob: config.maxSecretBlob,
        max_answer_blob: config.maxAnswerBlob,
      }];

    case 'challenge':
      return [200, await powChallenge(db, config)];

    case 'secret.create': {
      const value = blob(data, SECRET_BLOB_MIN, config.maxSecretBlob);
      const lifetime = ttl(data, config);
      const receiptHash = data.receipt_hash ?? null;
      if (receiptHash !== null && (typeof receiptHash !== 'string' || decodedLength(receiptHash) !== 32)) {
        throw new Fail(400, 'bad-receipt_hash');
      }
      await powVerify(db, config, data);
      const newSecret = newId();
      const expires = time + lifetime;
      const statements = [
        db.prepare('INSERT INTO secrets (id, exp, blob) VALUES (?1, ?2, ?3)').bind(newSecret, expires, value),
      ];
      if (receiptHash !== null) {
        // The receipt outlives the secret so the sender can still look it up.
        statements.push(
          db.prepare('INSERT INTO receipts (id, exp, th, secret_exp) VALUES (?1, ?2, ?3, ?4)')
            .bind(newSecret, expires + 86400 * config.receiptDays, receiptHash, expires),
        );
      }
      await db.batch(statements);
      return [201, { id: newSecret, expires }];
    }

    case 'secret.status': {
      const row = await db.prepare('SELECT 1 AS found FROM secrets WHERE id = ?1 AND exp >= ?2').bind(id(data), time).first();
      return [200, { exists: row !== null }];
    }

    case 'secret.take': {
      const secret = id(data);
      // One statement reads and deletes, so of several simultaneous requests
      // exactly one gets the secret.
      const row = await db.prepare('DELETE FROM secrets WHERE id = ?1 AND exp >= ?2 RETURNING blob').bind(secret, time).first();
      if (row === null) throw new Fail(404, 'gone');
      await db.prepare('UPDATE receipts SET read_at = ?2 WHERE id = ?1 AND read_at IS NULL').bind(secret, time).run();
      return [200, { blob: row.blob }];
    }

    case 'secret.receipt': {
      const secret = id(data);
      const token = string(data, 'token');
      const receipt = await db.prepare('SELECT th, secret_exp, read_at, revoked_at FROM receipts WHERE id = ?1 AND exp >= ?2').bind(secret, time).first();
      if (receipt === null) return [200, { status: 'gone' }];
      if (!(await tokenMatches(token, receipt.th))) throw new Fail(403, 'token');
      if (receipt.revoked_at !== null) return [200, { status: 'revoked', revoked_at: receipt.revoked_at }];
      if (receipt.read_at !== null) return [200, { status: 'read', read_at: receipt.read_at }];
      const waiting = await db.prepare('SELECT 1 AS found FROM secrets WHERE id = ?1 AND exp >= ?2').bind(secret, time).first();
      if (waiting !== null) return [200, { status: 'waiting', expires: receipt.secret_exp }];
      return [200, { status: 'expired', expired_at: receipt.secret_exp }];
    }

    case 'secret.revoke': {
      // The sender deletes an unread secret. The receipt token is the proof.
      const secret = id(data);
      const token = string(data, 'token');
      const select = 'SELECT th, secret_exp, read_at, revoked_at FROM receipts WHERE id = ?1 AND exp >= ?2';
      let receipt = await db.prepare(select).bind(secret, time).first();
      if (receipt === null) throw new Fail(404, 'gone');
      if (!(await tokenMatches(token, receipt.th))) throw new Fail(403, 'token');
      if (receipt.revoked_at !== null) return [200, { status: 'revoked', revoked_at: receipt.revoked_at }];
      // One statement deletes: of a fetch and a revoke at the same moment one wins.
      const row = await db.prepare('DELETE FROM secrets WHERE id = ?1 AND exp >= ?2 RETURNING id').bind(secret, time).first();
      if (row === null) {
        receipt = (await db.prepare(select).bind(secret, time).first()) ?? receipt;
        if (receipt.read_at !== null) return [200, { status: 'read', read_at: receipt.read_at }];
        return [200, { status: 'expired', expired_at: receipt.secret_exp }];
      }
      await db.prepare('UPDATE receipts SET revoked_at = ?2 WHERE id = ?1').bind(secret, time).run();
      return [200, { status: 'revoked', revoked_at: time }];
    }

    case 'request.create': {
      const publicKey = string(data, 'public_key');
      const tokenHash = string(data, 'token_hash');
      if (decodedLength(publicKey) !== PUBLIC_KEY_BYTES) throw new Fail(400, 'bad-public_key');
      if (decodedLength(tokenHash) !== 32) throw new Fail(400, 'bad-token_hash');
      const lifetime = ttl(data, config);
      await powVerify(db, config, data);
      const newRequest = newId();
      const expires = time + lifetime;
      await db.prepare('INSERT INTO requests (id, exp, pk, th) VALUES (?1, ?2, ?3, ?4)').bind(newRequest, expires, publicKey, tokenHash).run();
      return [201, { id: newRequest, expires }];
    }

    case 'request.get': {
      const request = id(data);
      const row = await db.prepare(
        'SELECT r.pk, r.exp, a.id AS answer FROM requests r LEFT JOIN answers a ON a.id = r.id AND a.exp >= ?2 WHERE r.id = ?1 AND r.exp >= ?2',
      ).bind(request, time).first();
      if (row === null) return [200, { exists: false }];
      return [200, { exists: true, public_key: row.pk, answered: row.answer !== null, expires: row.exp }];
    }

    case 'request.answer': {
      const request = id(data);
      const value = blob(data, ANSWER_BLOB_MIN, config.maxAnswerBlob);
      const row = await db.prepare('SELECT exp FROM requests WHERE id = ?1 AND exp >= ?2').bind(request, time).first();
      if (row === null) throw new Fail(404, 'gone');
      await powVerify(db, config, data);
      const stored = await db.prepare('INSERT OR IGNORE INTO answers (id, exp, blob) VALUES (?1, ?2, ?3)').bind(request, row.exp, value).run();
      if (stored.meta.changes === 0) throw new Fail(409, 'answered');
      return [201, { ok: true }];
    }

    case 'request.collect':
    case 'request.cancel': {
      const request = id(data);
      const token = string(data, 'token');
      const row = await db.prepare('SELECT th, exp FROM requests WHERE id = ?1 AND exp >= ?2').bind(request, time).first();
      if (row === null) throw new Fail(404, 'gone');
      if (!(await tokenMatches(token, row.th))) throw new Fail(403, 'token');
      if (action === 'request.cancel') {
        await db.batch([
          db.prepare('DELETE FROM answers WHERE id = ?1').bind(request),
          db.prepare('DELETE FROM requests WHERE id = ?1').bind(request),
        ]);
        return [200, { ok: true }];
      }
      const answer = await db.prepare('DELETE FROM answers WHERE id = ?1 AND exp >= ?2 RETURNING blob').bind(request, time).first();
      if (answer === null) return [200, { status: 'pending', expires: row.exp }];
      await db.prepare('DELETE FROM requests WHERE id = ?1').bind(request).run();
      return [200, { status: 'answered', blob: answer.blob }];
    }

    default:
      throw new Fail(404, 'unknown-action');
  }
}

// ---------------------------------------------------------------- transport

function headers(request, config) {
  const result = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Robots-Tag': 'noindex',
    'X-Frame-Options': 'DENY',
    'Strict-Transport-Security': 'max-age=15552000',
  };
  const origin = request.headers.get('Origin') || '';
  if (origin !== '' && config.allowedOrigins.includes(origin)) {
    Object.assign(result, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    });
  }
  return result;
}

async function api(request, env) {
  const config = settings(env);
  const base = headers(request, config);
  const reply = (status, data, extra = {}) =>
    new Response(JSON.stringify(data), { status, headers: { ...base, ...extra } });

  try {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: base });

    const url = new URL(request.url);
    const action = url.searchParams.get('a') || '';
    if (!(action in ROUTES)) throw new Fail(404, 'unknown-action');
    if (ROUTES[action] !== request.method) throw new Fail(405, 'method', { Allow: `${ROUTES[action]}, OPTIONS` });

    // 'info' is static and as cheap as a file, and health checks poll it.
    if (action !== 'info') {
      const name = WRITES.includes(action) ? 'write' : 'read';
      await rateLimit(env.DB, request, config.rateLimits[name], name);
    }

    const data = request.method === 'POST' ? await body(request, config) : Object.fromEntries(url.searchParams);
    const [status, result] = await handle(action, data, env.DB, config);
    return reply(status, result);
  } catch (error) {
    if (error instanceof Fail) return reply(error.status, { error: error.code }, error.headers);
    return reply(500, { error: 'storage' });
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/' || pathname === '/api' || pathname === '/api/index.php') return api(request, env);
    if (pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    // Everything else is the static page in public/.
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
  },

  async scheduled(controller, env) {
    await sweep(env.DB);
  },
};
