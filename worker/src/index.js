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
//   RATE_CHAT        new chats per client and hour           (10)
//   RECEIPT_DAYS     days a read receipt outlives its secret (7)
//   ALLOWED_ORIGINS  origins for CORS, comma separated       (none)

const ID_RE = /^[A-Za-z0-9_-]{22}$/;
const B64U_RE = /^[A-Za-z0-9_-]+$/;
const PUBLIC_KEY_BYTES = 1216; // X-Wing public key
const SECRET_BLOB_MIN = 380; // base64url characters
const ANSWER_BLOB_MIN = 1870;
const POW_MAX_AGE = 300; // seconds a challenge stays valid
const BODY_EXTRA = 4096; // room for the other JSON fields next to a blob
const KEM_CIPHERTEXT_BYTES = 1120; // X-Wing ciphertext
const CHAT_BLOB_MIN = 386; // base64url characters
const CHAT_BLOB_MAX = 5900; // message of 4096 bytes plus overhead
const CHAT_JOIN = 900; // seconds the second person has to join
const CHAT_IDLE = 120; // a side that does not poll for this long ends the chat
const CHAT_LIFE = 14400; // a chat ends after four hours at the latest
const CHAT_QUEUE = 100; // undelivered messages per side
const CHAT_QUIET = 600; // ten minutes without a message end the chat
const CHAT_RATE = 30; // messages per side and minute
const CHAT_BYTES = 2000000; // base64url characters per chat, both sides together
const CHAT_OUT = 6000000; // characters handed out per side, repeats included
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
  'chat.open': 'POST',
  'chat.get': 'GET',
  'chat.join': 'POST',
  'chat.poll': 'POST',
  'chat.reveal': 'POST',
  'chat.send': 'POST',
  'chat.end': 'POST',
};
const WRITES = ['secret.create', 'request.create', 'request.answer', 'chat.open', 'chat.join'];
// A chat polls every second; those calls need the chat token instead of
// counting against the rate limit.
const UNLIMITED = ['info', 'chat.poll', 'chat.reveal', 'chat.send', 'chat.end'];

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
  // A bad value (a typo like "64KB" or "16bit") must not silently turn a limit
  // off or on: fall back to the default instead of NaN.
  const number = (value, fallback) => {
    if (value === undefined || value === '') return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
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
    rateLimits: { write: number(env.RATE_WRITE, 30), read: number(env.RATE_READ, 300), chat: number(env.RATE_CHAT, 10) },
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

/**
 * Reads the JSON body with a limit in bytes, like the PHP backend: a larger
 * body is refused while streaming, before it is held in memory, with or
 * without a Content-Length. Decoding comes after the size check.
 */
async function body(request, config) {
  const limit = Math.max(config.maxSecretBlob, config.maxAnswerBlob, CHAT_BLOB_MAX) + BODY_EXTRA;
  const declared = Number(request.headers.get('Content-Length'));
  if (declared > limit) throw new Fail(400, 'bad-json');
  const chunks = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new Fail(400, 'bad-json');
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let data = null;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch { /* handled below */ }
  if (data === null || typeof data !== 'object') throw new Fail(400, 'bad-json');
  return data;
}

/**
 * Status of a receipt row joined with its secret (column secret: the secret's
 * exp, or null if there is no row). A secret that is missing before its time
 * without a recorded fetch or revoke is "unknown": not a final answer.
 */
function receiptStatus(row, time) {
  if (row.revoked_at !== null) return { status: 'revoked', revoked_at: row.revoked_at };
  if (row.read_at !== null) return { status: 'read', read_at: row.read_at };
  if (row.secret !== null && row.secret >= time) return { status: 'waiting', expires: row.secret_exp };
  if (row.secret === null && row.secret_exp >= time) return { status: 'unknown' };
  return { status: 'expired', expired_at: row.secret_exp };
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
 * The address a client is counted under: an IPv6 address is cut to its /64,
 * so a single connection cannot get a fresh counter from each address of its
 * prefix. IPv4-mapped addresses count as IPv4.
 */
function clientNet(ip) {
  if (!ip.includes(':')) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  const [head, tail] = ip.split('::').map((part) => (part ? part.split(':') : []));
  const groups = tail
    ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail]
    : head;
  return `${groups.slice(0, 4).map((group) => (parseInt(group, 16) || 0).toString(16)).join(':')}::/64`;
}

let cachedRateKey = null;

/**
 * Key for the request counters of one hour. It is deleted when the hour is
 * over: from then on nobody can work out addresses from old counters.
 */
async function rateKey(db, hour) {
  if (cachedRateKey?.hour === hour) return cachedRateKey.key;
  const name = `rate_key:${hour}`;
  const [, , { results: [row] }] = await db.batch([
    db.prepare("DELETE FROM meta WHERE key LIKE 'rate_key:%' AND CAST(substr(key, 10) AS INTEGER) < ?1").bind(hour),
    db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?1, ?2)').bind(name, toB64u(crypto.getRandomValues(new Uint8Array(32)))),
    db.prepare('SELECT value FROM meta WHERE key = ?1').bind(name),
  ]);
  cachedRateKey = { hour, key: fromB64u(row.value) };
  return cachedRateKey.key;
}

/**
 * Counts requests per client and hour. The address is only kept as a keyed
 * hash; the key is deleted after the hour, see rateKey().
 */
async function rateLimit(db, request, limit, name) {
  if (limit <= 0) return;
  const hour = Math.floor(now() / 3600);
  const address = clientNet(request.headers.get('CF-Connecting-IP') || '');
  const bucket = toB64u(await hmac(await rateKey(db, hour), `${name}|${hour}|${address}`));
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

function field(data, key, bytes) {
  const value = string(data, key);
  if (decodedLength(value) !== bytes) throw new Fail(400, `bad-${key}`);
  return value;
}

// SQL condition for a chat that still runs, with ?2 = now.
const CHAT_ALIVE = `exp >= ?2 AND seen_a >= ?2 - ${CHAT_IDLE}
  AND ((thb IS NULL AND join_exp >= ?2)
    OR (thb IS NOT NULL AND seen_b >= ?2 - ${CHAT_IDLE} AND last >= ?2 - ${CHAT_QUIET}))`;

/** Loads a running chat and the side the token belongs to. */
async function chatSide(db, data, time) {
  const chat = id(data);
  const row = await db.prepare(`SELECT * FROM chats WHERE id = ?1 AND ${CHAT_ALIVE}`).bind(chat, time).first();
  if (!row) {
    await deleteChat(db, chat);
    throw new Fail(404, 'gone');
  }
  // A missing or mistyped token is a bad request, like the PHP backend, not a
  // wrong token.
  if (typeof data.token !== 'string' || data.token === '') throw new Fail(400, 'bad-token');
  const token = fromB64u(data.token);
  const hash = token === null ? '' : toB64u(await sha256(token));
  if (equal(hash, row.tha)) return { row, side: 'a' };
  if (row.thb !== null && equal(hash, row.thb)) return { row, side: 'b' };
  throw new Fail(403, 'token');
}

async function deleteChat(db, chat) {
  await db.batch([
    db.prepare('DELETE FROM chat_messages WHERE chat = ?1').bind(chat),
    db.prepare('DELETE FROM chats WHERE id = ?1').bind(chat),
    db.prepare('DELETE FROM rate WHERE bucket IN (?1, ?2)').bind(`out|${chat}|a`, `out|${chat}|b`),
  ]);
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
      .map((table) => db.prepare(`DELETE FROM ${table} WHERE exp < ?1`).bind(time))
      .concat(db.prepare("DELETE FROM meta WHERE key LIKE 'rate_key:%' AND CAST(substr(key, 10) AS INTEGER) < ?1").bind(Math.floor(time / 3600))),
  );
  // Chats in their own batch: if the chat migrations have not run yet (an old
  // database), their failure must not stop the rest of the cleanup.
  let chatRemoved = 0;
  try {
    const chats = await db.batch([
      db.prepare(`DELETE FROM chats WHERE NOT (${CHAT_ALIVE.replaceAll('?2', '?1')})`).bind(time),
      db.prepare('DELETE FROM chat_messages WHERE chat NOT IN (SELECT id FROM chats)'),
    ]);
    chatRemoved = chats.reduce((sum, result) => sum + result.meta.changes, 0);
  } catch { /* chats table not present yet */ }
  return results.reduce((sum, result) => sum + result.meta.changes, chatRemoved);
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
        chat: true,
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
      // The receipt is marked in the same transaction (db.batch), so it says
      // "read" exactly when the secret has left the database.
      const [, taken] = await db.batch([
        db.prepare(`UPDATE receipts SET read_at = ?2 WHERE id = ?1 AND read_at IS NULL
          AND EXISTS (SELECT 1 FROM secrets WHERE id = ?1 AND exp >= ?2)`).bind(secret, time),
        db.prepare('DELETE FROM secrets WHERE id = ?1 AND exp >= ?2 RETURNING blob').bind(secret, time),
      ]);
      const row = taken.results[0];
      if (!row) throw new Fail(404, 'gone');
      return [200, { blob: row.blob }];
    }

    case 'secret.receipt': {
      const secret = id(data);
      const token = string(data, 'token');
      // One query, so the receipt and the secret are read in the same state.
      const receipt = await db.prepare(`SELECT r.th, r.secret_exp, r.read_at, r.revoked_at, s.exp AS secret
        FROM receipts r LEFT JOIN secrets s ON s.id = r.id WHERE r.id = ?1 AND r.exp >= ?2`).bind(secret, time).first();
      if (receipt === null) return [200, { status: 'gone' }];
      if (!(await tokenMatches(token, receipt.th))) throw new Fail(403, 'token');
      return [200, receiptStatus(receipt, time)];
    }

    case 'secret.revoke': {
      // The sender deletes an unread secret. The receipt token is the proof.
      const secret = id(data);
      const token = string(data, 'token');
      const select = `SELECT r.th, r.secret_exp, r.read_at, r.revoked_at, s.exp AS secret
        FROM receipts r LEFT JOIN secrets s ON s.id = r.id WHERE r.id = ?1 AND r.exp >= ?2`;
      const receipt = await db.prepare(select).bind(secret, time).first();
      if (receipt === null) throw new Fail(404, 'gone');
      if (!(await tokenMatches(token, receipt.th))) throw new Fail(403, 'token');
      if (receipt.revoked_at !== null || receipt.read_at !== null) return [200, receiptStatus(receipt, time)];
      // One transaction: the receipt is marked only while the secret is
      // there and unread, and the secret goes only if this call marked it.
      // Of a fetch and a revoke at the same moment exactly one wins.
      await db.batch([
        db.prepare(`UPDATE receipts SET revoked_at = ?2 WHERE id = ?1 AND revoked_at IS NULL AND read_at IS NULL
          AND EXISTS (SELECT 1 FROM secrets WHERE id = ?1 AND exp >= ?2)`).bind(secret, time),
        db.prepare(`DELETE FROM secrets WHERE id = ?1
          AND (SELECT revoked_at FROM receipts WHERE id = ?1) IS NOT NULL`).bind(secret),
      ]);
      const after = await db.prepare(select).bind(secret, time).first();
      return [200, receiptStatus(after ?? receipt, time)];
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
      // Insert only from a request that is still there: a cancel or collect
      // since the check above leaves nothing to answer.
      const stored = await db.prepare(`INSERT INTO answers (id, exp, blob)
        SELECT id, exp, ?3 FROM requests WHERE id = ?1 AND exp >= ?2 ON CONFLICT DO NOTHING`).bind(request, time, value).run();
      if (stored.meta.changes === 0) {
        const still = await db.prepare('SELECT 1 AS found FROM requests WHERE id = ?1 AND exp >= ?2').bind(request, time).first();
        throw still ? new Fail(409, 'answered') : new Fail(404, 'gone');
      }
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
          db.prepare('DELETE FROM requests WHERE id = ?1').bind(request),
          db.prepare('DELETE FROM answers WHERE id = ?1').bind(request),
        ]);
        return [200, { ok: true }];
      }
      // One transaction: the request goes only together with its answer, and
      // without the request no second answer can be inserted.
      const [, taken] = await db.batch([
        db.prepare(`DELETE FROM requests WHERE id = ?1
          AND EXISTS (SELECT 1 FROM answers WHERE id = ?1 AND exp >= ?2)`).bind(request, time),
        db.prepare('DELETE FROM answers WHERE id = ?1 AND exp >= ?2 RETURNING blob').bind(request, time),
      ]);
      const answer = taken.results[0];
      if (!answer) {
        // No answer handed out. Say pending only if the request is still there;
        // a parallel collect or cancel that removed it means gone.
        const still = await db.prepare('SELECT 1 AS found FROM requests WHERE id = ?1 AND exp >= ?2').bind(request, time).first();
        if (!still) throw new Fail(404, 'gone');
        return [200, { status: 'pending', expires: row.exp }];
      }
      return [200, { status: 'answered', blob: answer.blob }];
    }

    case 'chat.open': {
      const publicKey = field(data, 'public_key', PUBLIC_KEY_BYTES);
      const commit = field(data, 'commit', 32);
      const tokenHash = field(data, 'token_hash', 32);
      await powVerify(db, config, data);
      const chat = newId();
      await db.prepare('INSERT INTO chats (id, exp, join_exp, pk, commit_a, tha, seen_a, last) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)')
        .bind(chat, time + CHAT_LIFE, time + CHAT_JOIN, publicKey, commit, tokenHash, time).run();
      return [201, { id: chat, join_until: time + CHAT_JOIN }];
    }

    case 'chat.get': {
      const row = await db.prepare(`SELECT pk, commit_a, thb FROM chats WHERE id = ?1 AND ${CHAT_ALIVE}`).bind(id(data), time).first();
      if (!row) return [200, { exists: false }];
      return [200, { exists: true, joined: row.thb !== null, public_key: row.pk, commit: row.commit_a }];
    }

    case 'chat.join': {
      const chat = id(data);
      const cipherText = field(data, 'ciphertext', KEM_CIPHERTEXT_BYTES);
      const nonce = field(data, 'nonce', 32);
      const tokenHash = field(data, 'token_hash', 32);
      await powVerify(db, config, data);
      const row = await db.prepare(`UPDATE chats SET thb = ?3, ct = ?4, nb = ?5, seen_b = ?2, last = ?2
        WHERE id = ?1 AND thb IS NULL AND ${CHAT_ALIVE} RETURNING id`).bind(chat, time, tokenHash, cipherText, nonce).first();
      if (!row) {
        const exists = await db.prepare(`SELECT 1 AS found FROM chats WHERE id = ?1 AND ${CHAT_ALIVE}`).bind(chat, time).first();
        throw exists ? new Fail(409, 'joined') : new Fail(404, 'gone');
      }
      return [201, { ok: true }];
    }

    case 'chat.poll': {
      const ack = data.ack ?? 0;
      if (!Number.isInteger(ack) || ack < 0) throw new Fail(400, 'bad-ack');
      const { row, side } = await chatSide(db, data, time);
      const peer = side === 'a' ? 'b' : 'a';
      const { results } = await db.prepare('SELECT seq, blob FROM chat_messages WHERE chat = ?1 AND sender = ?2 ORDER BY seq')
        .bind(row.id, peer).all();
      const messages = results.filter((message) => message.seq > ack);
      // A quiet poll writes nothing: every second and side would add up. The
      // idle check gets a new time every 5 seconds.
      const statements = [];
      if (row[`seen_${side}`] <= time - 5) {
        statements.push(db.prepare(`UPDATE chats SET seen_${side} = ?2 WHERE id = ?1`).bind(row.id, time));
      }
      if (messages.length < results.length) {
        statements.push(db.prepare('DELETE FROM chat_messages WHERE chat = ?1 AND sender = ?2 AND seq <= ?3').bind(row.id, peer, ack));
      }
      // Polls do not count against the rate limit, and messages that are not
      // acknowledged go out again with every poll. The cap keeps a chat from
      // serving as a relay.
      const out = messages.reduce((sum, message) => sum + message.blob.length, 0);
      if (out > 0) {
        statements.push(db.prepare(`INSERT INTO rate (bucket, count, exp) VALUES (?1, ?2, ?3)
          ON CONFLICT (bucket) DO UPDATE SET count = count + ?2 RETURNING count`).bind(`out|${row.id}|${side}`, out, row.exp));
      }
      const written = statements.length > 0 ? await db.batch(statements) : [];
      if (out > 0 && written.at(-1).results[0].count > CHAT_OUT) throw new Fail(409, 'chat-full');
      const reply = { status: row.thb === null ? 'waiting' : 'joined', messages };
      if (side === 'a' && row.thb !== null) Object.assign(reply, { ciphertext: row.ct, nonce: row.nb });
      if (side === 'b' && row.na !== null) reply.nonce = row.na;
      if (row.thb !== null) reply.quiet_left = row.last + CHAT_QUIET - time;
      return [200, reply];
    }

    case 'chat.reveal': {
      const nonce = field(data, 'nonce', 32);
      const { row, side } = await chatSide(db, data, time);
      if (side !== 'a' || row.thb === null) throw new Fail(409, 'state');
      if (row.na !== null) return [200, { ok: true }];
      if (!equal(toB64u(await sha256(fromB64u(nonce))), row.commit_a)) throw new Fail(400, 'bad-nonce');
      await db.prepare('UPDATE chats SET na = ?2, last = ?3 WHERE id = ?1 AND na IS NULL').bind(row.id, nonce, time).run();
      return [200, { ok: true }];
    }

    case 'chat.send': {
      const seq = data.seq;
      if (!Number.isInteger(seq) || seq < 1) throw new Fail(400, 'bad-seq');
      const value = blob(data, CHAT_BLOB_MIN, CHAT_BLOB_MAX);
      const { row, side } = await chatSide(db, data, time);
      if (row.na === null) throw new Fail(409, 'state');
      // The same message again, after a lost reply: it is stored already.
      if (row[`sent_${side}`] === seq) return [200, { ok: true }];
      if (row[`sent_${side}`] !== seq - 1) throw new Fail(409, 'seq');
      const queued = await db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE chat = ?1 AND sender = ?2').bind(row.id, side).first();
      if (queued.n >= CHAT_QUEUE) throw new Fail(429, 'queue-full');
      const minute = Math.floor(time / 60);
      const count = row[`win_${side}`] === minute ? row[`cnt_${side}`] + 1 : 1;
      if (count > CHAT_RATE) throw new Fail(429, 'slow-down', { 'Retry-After': String(60 - (time % 60)) });
      if (row.bytes + value.length > CHAT_BYTES) throw new Fail(409, 'chat-full');
      // Both statements test the same state in one transaction: the message
      // is stored exactly when the counter moves from seq - 1 to seq. A
      // parallel repeat finds the counter at seq and stores nothing, even if
      // the other side has acknowledged and deleted the message meanwhile.
      const [stored] = await db.batch([
        db.prepare(`INSERT INTO chat_messages (chat, sender, seq, blob)
          SELECT ?1, ?2, ?3, ?4 WHERE (SELECT sent_${side} FROM chats WHERE id = ?1) = ?3 - 1
          ON CONFLICT DO NOTHING`).bind(row.id, side, seq, value),
        db.prepare(`UPDATE chats SET sent_${side} = ?2, seen_${side} = ?3, last = ?3, bytes = bytes + ?4,
          win_${side} = ?5, cnt_${side} = ?6 WHERE id = ?1 AND sent_${side} = ?2 - 1`)
          .bind(row.id, seq, time, value.length, minute, count),
      ]);
      if (stored.meta.changes === 0) {
        // Read the counter as it is now, not as it was before the batch.
        const current = await db.prepare(`SELECT sent_${side} AS sent FROM chats WHERE id = ?1`).bind(row.id).first();
        // The chat ended between the load and the write: that is gone, not a
        // numbering break (which the page would show as a tampering warning).
        if (!current) throw new Fail(404, 'gone');
        // The same message again, after a lost reply or in parallel: it is stored already.
        if (current.sent === seq) return [200, { ok: true }];
        throw new Fail(409, 'seq');
      }
      return [201, { ok: true }];
    }

    case 'chat.end': {
      const { row } = await chatSide(db, data, time);
      await deleteChat(db, row.id);
      return [200, { ok: true }];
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
      'Access-Control-Expose-Headers': 'Retry-After',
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
    // hasOwn, so an inherited name like "constructor" is not a route.
    if (!Object.hasOwn(ROUTES, action)) throw new Fail(404, 'unknown-action');
    if (ROUTES[action] !== request.method) throw new Fail(405, 'method', { Allow: `${ROUTES[action]}, OPTIONS` });

    // 'info' is static and as cheap as a file, and health checks poll it.
    if (!UNLIMITED.includes(action)) {
      const name = WRITES.includes(action) ? 'write' : 'read';
      await rateLimit(env.DB, request, config.rateLimits[name], name);
    }
    // Few chats per client keep the server from turning into a relay.
    if (action === 'chat.open') await rateLimit(env.DB, request, config.rateLimits.chat, 'chat');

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
