#!/usr/bin/env node
// ghostdrop on the command line. Uses the same crypto module as the web page,
// so a link made here opens in the browser and the other way round.
//
// Secrets never come in as arguments (they would end up in the shell history
// and the process list): they are read from stdin, a file or a hidden prompt.

import { readFileSync, mkdirSync, existsSync, chmodSync, openSync, writeSync, fsyncSync, closeSync, renameSync, unlinkSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as gd from '../public/js/crypto.js';
import { solve } from '../public/js/pow.js';

const DEFAULT_SERVER = 'https://ghostdrop.de/';
const VERSION = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'),
).version;

const HELP = `ghostdrop ${VERSION}: hand over secrets once

Usage
  ghostdrop send     [options]          encrypt a secret, print a one-time link
  ghostdrop open     <link> [options]   fetch and decrypt a one-time link
  ghostdrop request  [options]          ask someone for a secret (post-quantum)
  ghostdrop answer   <link> [options]   answer a request link
  ghostdrop collect  [id]               fetch the answers to your requests
  ghostdrop status                      read receipts of the secrets you sent
  ghostdrop revoke   <id>               delete a secret you sent before it is opened
  ghostdrop forget   <id> [--local]     withdraw a request and drop it (--local: drop it here only)

The secret comes from stdin, from --file or from a hidden prompt:
  echo -n "hunter2" | ghostdrop send
  ghostdrop send --file psk.txt --ttl 1h

Options
  --server <url>     instance to use (default: $GHOSTDROP_SERVER or ${DEFAULT_SERVER})
  --ttl <time>       validity: 1h, 1d, 7d or seconds (default: 1d)
  --file <path>      read the secret from a file
  --no-password      send: do not protect the link with a password
  --ask-password     send: type your own password instead of a generated one
  --note <text>      request: a note for yourself, stays on this machine
  --notify           send/request: post the link to the webhook in
                     $GHOSTDROP_WEBHOOK (Slack, Mattermost). The
                     password is never posted.
  --local            forget: drop the entry here without asking the server
  --json             machine-readable output
  -h, --help         this text
  --version          version number

Environment
  GHOSTDROP_SERVER    default instance
  GHOSTDROP_PASSWORD  password for send (own password) and open. Without a
                      terminal, open keeps a password-protected secret
                      encrypted until it runs again with the password.
  GHOSTDROP_WEBHOOK   webhook address for --notify
  GHOSTDROP_STATE     state file (default: ~/.config/ghostdrop/state.json)
`;

class Fail extends Error {
  /** status: HTTP status (0 = no connection), code: the server's error code, if any. */
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Only a 404 with the error "gone" says for certain that the server holds nothing any more. */
const isGone = (error) => error instanceof Fail && error.status === 404 && error.code === 'gone';

// ------------------------------------------------------------- arguments

const FLAGS = new Set(['no-password', 'ask-password', 'notify', 'json', 'help', 'version', 'local']);
const VALUES = new Set(['server', 'ttl', 'file', 'note']);

function parseArgs(argv) {
  const options = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h') options.help = true;
    else if (arg.startsWith('--')) {
      const [name, inline] = arg.slice(2).split(/=(.*)/s);
      if (FLAGS.has(name)) options[name] = true;
      else if (VALUES.has(name)) {
        const value = inline !== undefined ? inline : argv[++i];
        if (value === undefined) throw new Fail(`--${name} needs a value`);
        options[name] = value;
      } else throw new Fail(`unknown option --${name}`);
    } else rest.push(arg);
  }
  return { options, rest };
}

function parseTtl(text = '1d') {
  const match = /^(\d+)([hd]?)$/.exec(text);
  if (!match) throw new Fail(`cannot read --ttl ${text}, use 1h, 1d, 7d or seconds`);
  return Number(match[1]) * { h: 3600, d: 86400, '': 1 }[match[2]];
}

// ---------------------------------------------------------- input, state

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/** Asks on the terminal without echoing what is typed. */
function promptHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stderr } = process;
    stderr.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const done = (fn, arg) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
      stderr.write('\n');
      fn(arg);
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n' || char === '\u0004') return done(resolve, value);
        if (char === '\u0003') return done(reject, new Fail('cancelled'));
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function readSecret(options, question) {
  let text;
  if (options.file) text = readFileSync(options.file, 'utf8');
  else if (!process.stdin.isTTY) text = await readStdin();
  else text = await promptHidden(question);
  // A trailing line break from echo or an editor is not part of the secret.
  text = text.replace(/\r?\n$/, '');
  if (text === '') throw new Fail('the secret is empty');
  if (gd.textByteLength(text) > gd.MAX_TEXT_BYTES) {
    throw new Fail(`the secret is longer than ${gd.MAX_TEXT_BYTES} bytes`);
  }
  return text;
}

function statePath() {
  if (process.env.GHOSTDROP_STATE) return process.env.GHOSTDROP_STATE;
  const base = process.env.XDG_CONFIG_HOME || process.env.APPDATA || join(homedir(), '.config');
  return join(base, 'ghostdrop', 'state.json');
}

function loadState() {
  const path = statePath();
  if (!existsSync(path)) return { requests: [], sent: [], pending: [] };
  const state = JSON.parse(readFileSync(path, 'utf8'));
  return { requests: state.requests || [], sent: state.sent || [], pending: state.pending || [] };
}

/** The state holds private keys of open requests: readable by the owner only. */
function writeAtomic(path, text) {
  // Write a new file next to the old one and swap it in: a reader never sees half a file,
  // and a crash leaves the old state intact.
  const temp = `${path}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  const fd = openSync(temp, 'wx', 0o600);
  try {
    writeSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try {
    chmodSync(temp, 0o600);
  } catch { /* not supported on this file system */ }
  // Windows refuses to replace a file that another process is reading right
  // now (EPERM, EACCES, EBUSY). That clears within milliseconds: try again.
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(temp, path);
      return;
    } catch (error) {
      if (['EPERM', 'EACCES', 'EBUSY'].includes(error.code) && attempt < 40) {
        sleep(Math.min(100, 5 * (attempt + 1)));
        continue;
      }
      try { unlinkSync(temp); } catch { /* already gone */ }
      throw error;
    }
  }
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
const STALE_MS = 30_000;

/** A lock file next to the state, so two ghostdrop runs cannot overwrite each other. */
function lock(path) {
  const file = `${path}.lock`;
  const wait = Number(process.env.GHOSTDROP_LOCK_WAIT_MS) || 10_000;
  const until = Date.now() + wait;
  for (;;) {
    try {
      const fd = openSync(file, 'wx', 0o600);
      writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
      closeSync(fd);
      return () => { try { unlinkSync(file); } catch { /* already gone */ } };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    // A lock whose owner is gone, or that is older than any real update, is left over from a crash.
    let stale = false;
    try {
      const age = Date.now() - statSync(file).mtimeMs;
      let pid = 0;
      try { pid = JSON.parse(readFileSync(file, 'utf8')).pid; } catch { /* being written */ }
      let alive = true;
      if (pid) { try { process.kill(pid, 0); } catch (error) { alive = error.code === 'EPERM'; } }
      stale = age > STALE_MS || (pid && !alive && age > 1000);
    } catch { continue; /* removed meanwhile, try again */ }
    if (stale) {
      try { unlinkSync(file); } catch { /* someone else took it over */ }
      continue;
    }
    if (Date.now() > until) throw new Fail(`the state file is in use by another ghostdrop run (${file}). Try again, or delete the lock file if no ghostdrop is running.`);
    sleep(25 + Math.floor(Math.random() * 25));
  }
}

/**
 * Change the state under the lock: read the current file, apply only this run's change, write it back.
 * Network calls stay outside, so the lock is held for milliseconds.
 */
function updateState(change) {
  const path = statePath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const unlock = lock(path);
  try {
    const state = loadState();
    const result = change(state);
    writeAtomic(path, JSON.stringify(state, null, 2) + '\n');
    return result;
  } finally {
    unlock();
  }
}

// -------------------------------------------------------------------- API

/** https everywhere; plain http only for a server on this machine. */
function isSafeAddress(url) {
  return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
}

function serverUrl(options) {
  let text = options.server || process.env.GHOSTDROP_SERVER || DEFAULT_SERVER;
  if (!/^https?:\/\//.test(text)) text = `https://${text}`;
  const url = new URL(text);
  if (!isSafeAddress(url)) throw new Fail('the server address must use https');
  url.hash = '';
  url.search = '';
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

const MESSAGES = {
  network: 'the server cannot be reached',
  gone: 'not found: already fetched, expired or withdrawn',
  'bad-response': 'the server sent an answer that cannot be read',
  'rate-limit': 'too many requests from this address, try again later',
  'bad-blob': 'too large for this server',
  'bad-ttl': 'this server does not offer that validity, see --ttl',
  answered: 'this request already has an answer',
  token: 'the server refused the token',
};

async function call(server, action, { method = 'GET', params = {}, body } = {}) {
  const url = new URL('api/', server);
  url.searchParams.set('a', action);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Fail(MESSAGES.network, { status: 0, code: 'network' });
  }
  let data = null;
  try {
    data = await response.json();
  } catch { /* handled below */ }
  if (!response.ok || data === null || typeof data !== 'object') {
    const code = (data && data.error) || (response.ok ? 'bad-response' : `http-${response.status}`);
    throw new Fail(MESSAGES[code] || `the server answered with "${code}"`, { status: response.status, code });
  }
  return data;
}

async function write(server, action, body) {
  const { challenge, bits } = await call(server, 'challenge');
  const nonce = await solve(challenge, bits);
  return call(server, action, { method: 'POST', body: { ...body, pow: { challenge, nonce } } });
}

/** Posts a link to a chat webhook. Never called with a password or a secret. */
async function notify(text) {
  const address = process.env.GHOSTDROP_WEBHOOK;
  if (!address) throw new Fail('--notify needs the webhook address in GHOSTDROP_WEBHOOK');
  if (!URL.canParse(address) || !isSafeAddress(new URL(address))) throw new Fail('GHOSTDROP_WEBHOOK must use https');
  let response;
  try {
    response = await fetch(address, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch {
    throw new Fail('the webhook cannot be reached (the link above is still valid)');
  }
  if (!response.ok) throw new Fail(`the webhook answered with HTTP ${response.status} (the link above is still valid)`);
}

// --------------------------------------------------------------- commands

const date = (seconds) => new Date(seconds * 1000).toISOString().replace('.000Z', 'Z');

function print(options, data, lines) {
  process.stdout.write(options.json ? JSON.stringify(data) + '\n' : lines.join('\n') + '\n');
}

// The server says how long a secret may be (max_text_bytes). Servers before
// 0.4 do not say it and accept 10,000 bytes. Unreachable: keep the default,
// the request that follows reports the error.
async function useServerLimit(server) {
  try {
    const info = await call(server, 'info');
    gd.setMaxTextBytes(Number.isInteger(info.max_text_bytes) ? info.max_text_bytes : 10000);
  } catch { /* see above */ }
}

async function send(options) {
  const server = serverUrl(options);
  const ttl = parseTtl(options.ttl);
  let password = '';
  let generated = false;
  if (options['ask-password']) {
    if (!process.stdin.isTTY) throw new Fail('--ask-password needs a terminal; use GHOSTDROP_PASSWORD instead');
    password = await promptHidden('Password: ');
    if (password === '') throw new Fail('the password is empty');
  } else if (!options['no-password']) {
    if (process.env.GHOSTDROP_PASSWORD) password = process.env.GHOSTDROP_PASSWORD;
    else {
      password = gd.generatePassword();
      generated = true;
    }
  }
  await useServerLimit(server);
  const text = await readSecret(options, 'Secret: ');
  const sealed = await gd.sealSecret(text, password);
  const receipt = gd.newReceipt();
  const { id, expires } = await write(server, 'secret.create', {
    blob: sealed.blob,
    ttl,
    receipt_hash: receipt.tokenHash,
  });
  const link = `${server}#s/${id}/${sealed.key}`;

  updateState((state) => {
    state.sent.push({ id, server, token: receipt.token, expires, created: Math.floor(Date.now() / 1000) });
  });

  const lines = [`Link:     ${link}`];
  if (generated) lines.push(`Password: ${password}`, '', 'Pass link and password on by two different routes.');
  else if (password) lines.push('', 'The link needs the password you chose.');
  lines.push(`Valid until ${date(expires)}, opens once.`);
  print(options, { link, password: generated ? password : null, id, expires }, lines);
  if (options.notify) await notify(`A secret is waiting for you (opens once, valid until ${date(expires)}): ${link}`);
}

function parseLink(link, kind) {
  let url;
  try {
    url = new URL(link);
  } catch {
    throw new Fail('this is not a ghostdrop link');
  }
  const [found, id, second] = url.hash.slice(1).split('/');
  if (found !== kind || !id || !second) {
    throw new Fail(kind === 's' ? 'this is not a one-time link (…#s/…)' : 'this is not a request link (…#r/…)');
  }
  url.hash = '';
  return { server: serverUrl({ server: url.href }), id, second };
}

/** As typed first; pasted passwords often carry a stray space, so also try it trimmed. */
async function openWithPassword(blob, key, password) {
  try {
    return await gd.openSecret(blob, key, password);
  } catch (error) {
    if (!(error instanceof gd.CryptoError) || error.code !== 'password' || password.trim() === password) throw error;
    return gd.openSecret(blob, key, password.trim());
  }
}

const ID_RE = /^[A-Za-z0-9_-]{22}$/;

function validKey(key) {
  try {
    return gd.fromB64u(key).length === 32;
  } catch {
    return false;
  }
}

/**
 * A password-protected secret that cannot be opened in this run (no terminal, no or a wrong
 * GHOSTDROP_PASSWORD) stays encrypted in the state file, under its id. Useless without the key
 * from the link and the password; the next "ghostdrop open <link>" uses it instead of the server.
 */
function keepForLater(id, server, blob) {
  updateState((state) => {
    const week = Math.floor(Date.now() / 1000) - 7 * 86400;
    state.pending = (state.pending || []).filter((entry) => entry.id !== id && entry.kept > week);
    state.pending.push({ id, server, blob, kept: Math.floor(Date.now() / 1000) });
  });
}

async function open(options, [link]) {
  if (!link) throw new Fail('usage: ghostdrop open <link>');
  const { server, id, second: key } = parseLink(link, 's');
  // Check the link before the server hands anything over: a broken link must not use it up.
  if (!ID_RE.test(id) || !validKey(key)) throw new Fail('this link is incomplete or damaged. Nothing was fetched.');
  const saved = (loadState().pending || []).find((entry) => entry.id === id && entry.server === server);
  const blob = saved ? saved.blob : (await call(server, 'secret.take', { method: 'POST', body: { id } })).blob;
  let text;
  if (!gd.secretNeedsPassword(blob)) text = await gd.openSecret(blob, key);
  else {
    // The server has deleted the secret by now: ask again instead of giving up.
    let password = process.env.GHOSTDROP_PASSWORD;
    for (let attempt = 0; text === undefined; attempt++) {
      if (password === undefined) {
        if (!process.stdin.isTTY) {
          if (!saved) keepForLater(id, server, blob);
          throw new Fail('this link needs a password. The encrypted secret is kept on this machine: run the same command again with GHOSTDROP_PASSWORD set.');
        }
        password = await promptHidden('Password: ');
      }
      try {
        text = await openWithPassword(blob, key, password);
      } catch (error) {
        if (!(error instanceof gd.CryptoError) || error.code !== 'password') throw error;
        if (!process.stdin.isTTY || attempt >= 4) {
          if (!saved) keepForLater(id, server, blob);
          throw new Fail('wrong password. The encrypted secret is kept on this machine: run the same command again with the right GHOSTDROP_PASSWORD.');
        }
        process.stderr.write('Wrong password, try again.\n');
        password = undefined;
      }
    }
  }
  if (saved) updateState((state) => { state.pending = (state.pending || []).filter((entry) => entry.id !== id); });
  if (options.json) process.stdout.write(JSON.stringify({ secret: text }) + '\n');
  else process.stdout.write(text + (process.stdout.isTTY ? '\n' : ''));
}

async function request(options) {
  const server = serverUrl(options);
  const ttl = parseTtl(options.ttl);
  const created = gd.newRequest();
  const { id, expires } = await write(server, 'request.create', {
    public_key: created.publicKey,
    token_hash: created.tokenHash,
    ttl,
  });
  const link = `${server}#r/${id}/${created.fingerprint}`;
  updateState((state) => {
    state.requests.push({
      id, server, secretKey: created.secretKey, token: created.token,
      fingerprint: created.fingerprint, note: options.note || '', expires,
    });
  });
  print(options, { link, id, fingerprint: created.fingerprint, expires }, [
    `Request link: ${link}`,
    `Check code:   ${gd.formatFingerprint(created.fingerprint)}`,
    `Valid until ${date(expires)}. Fetch the answer with: ghostdrop collect ${id}`,
  ]);
  if (options.notify) await notify(`Please send me the secret through this link (valid until ${date(expires)}): ${link}`);
}

async function answer(options, [link]) {
  if (!link) throw new Fail('usage: ghostdrop answer <link>');
  const { server, id, second: fp } = parseLink(link, 'r');
  const info = await call(server, 'request.get', { params: { id } });
  if (!info.exists) throw new Fail(MESSAGES.gone);
  if (info.answered) throw new Fail(MESSAGES.answered);
  if (gd.fingerprint(gd.fromB64u(info.public_key)) !== fp) {
    throw new Fail('the key from the server does not match the link. Nothing was sent. Ask for a new link.');
  }
  if (!options.json) process.stderr.write(`Check code: ${gd.formatFingerprint(fp)}\n`);
  await useServerLimit(server);
  const text = await readSecret(options, 'Secret: ');
  const blob = await gd.sealAnswer(text, info.public_key, fp);
  await write(server, 'request.answer', { id, blob });
  print(options, { ok: true, id }, ['Sent. Only the person who made the request can read it.']);
}

async function collect(options, [wanted]) {
  const state = loadState();
  const open = state.requests.filter((entry) => !wanted || entry.id === wanted);
  if (wanted && open.length === 0) throw new Fail(`no stored request with the id ${wanted}`);
  const results = [];
  const done = new Set();
  let failed = false;
  for (const entry of open) {
    let result;
    try {
      result = await call(entry.server, 'request.collect', { method: 'POST', body: { id: entry.id, token: entry.token } });
    } catch (error) {
      if (isGone(error)) {
        results.push({ id: entry.id, note: entry.note, status: 'gone', message: error.message });
        done.add(entry.id);
      } else {
        // Network, rate limit, 5xx or an unreadable reply: the answer may still be there. Keep the key.
        results.push({ id: entry.id, note: entry.note, status: 'error', message: `${error.message}; kept, try again later` });
        failed = true;
      }
      continue;
    }
    if (result.status !== 'answered') {
      results.push({ id: entry.id, note: entry.note, status: 'pending', expires: result.expires });
      continue;
    }
    // The server deleted the answer when it handed it over. Every answer that opens is printed,
    // whatever happens to the next one; one that does not open keeps its entry.
    try {
      const secret = await gd.openAnswer(result.blob, entry.secretKey);
      results.push({ id: entry.id, note: entry.note, status: 'answered', secret });
      done.add(entry.id);
    } catch {
      results.push({ id: entry.id, note: entry.note, status: 'error', message: 'the answer could not be decrypted; the server has deleted it' });
      failed = true;
    }
  }
  // Remove only what this run settled; requests added meanwhile by another run stay.
  // A failing state update must not hide answers that are already fetched: print first.
  let stateError = null;
  if (done.size) {
    try {
      updateState((current) => { current.requests = current.requests.filter((other) => !done.has(other.id)); });
    } catch (error) {
      stateError = error;
    }
  }
  if (options.json) process.stdout.write(JSON.stringify(results) + '\n');
  else if (results.length === 0) process.stdout.write('No open requests.\n');
  else {
    for (const item of results) {
      const label = item.note ? `${item.id} (${item.note})` : item.id;
      if (item.status === 'answered') process.stdout.write(`${label}: answered\n${item.secret}\n`);
      else if (item.status === 'pending') process.stdout.write(`${label}: no answer yet, valid until ${date(item.expires)}\n`);
      else process.stdout.write(`${label}: ${item.message}\n`);
    }
  }
  if (stateError) {
    process.stderr.write(`ghostdrop: the state file could not be updated (${stateError.message}). The answers above are gone from the server; the next collect reports them as not found.\n`);
    failed = true;
  }
  if (failed) process.exitCode = 1;
}

async function status(options) {
  const state = loadState();
  const results = [];
  const gone = new Set();
  for (const entry of state.sent) {
    let receipt;
    try {
      receipt = await call(entry.server, 'secret.receipt', { method: 'POST', body: { id: entry.id, token: entry.token } });
    } catch (error) {
      receipt = { status: 'unknown', message: error.message };
    }
    results.push({ id: entry.id, server: entry.server, sent: entry.created, ...receipt });
    if (receipt.status === 'gone') gone.add(entry.id);
  }
  if (gone.size) updateState((current) => { current.sent = current.sent.filter((other) => !gone.has(other.id)); });
  if (options.json) return void process.stdout.write(JSON.stringify(results) + '\n');
  if (results.length === 0) return void process.stdout.write('Nothing sent from this machine.\n');
  for (const item of results) {
    const text = {
      waiting: () => `not opened yet, valid until ${date(item.expires)}`,
      read: () => `opened at ${date(item.read_at)}`,
      revoked: () => `revoked at ${date(item.revoked_at)}`,
      expired: () => `expired unopened at ${date(item.expired_at)}`,
      gone: () => 'no receipt on the server any more',
      // From the server: the secret is missing before its time without a
      // recorded fetch. Not final; ask again later.
      unknown: () => item.message || 'status unknown right now, try again later',
    }[item.status]?.() ?? `status ${item.status}`;
    process.stdout.write(`${item.id}  sent ${date(item.sent)}  ${text}\n`);
  }
}

async function revoke(options, [id]) {
  if (!id) throw new Fail('usage: ghostdrop revoke <id>');
  const entry = loadState().sent.find((item) => item.id === id);
  if (!entry) throw new Fail(`nothing sent from this machine with the id ${id}`);
  const result = await call(entry.server, 'secret.revoke', { method: 'POST', body: { id, token: entry.token } });
  const text = {
    revoked: () => 'Revoked. The server deleted the secret, the link is worthless.',
    read: () => `Too late: the link was opened at ${date(result.read_at)}.`,
    expired: () => `Nothing to revoke: the secret expired unopened at ${date(result.expired_at)}.`,
    unknown: () => 'The server cannot say right now whether the secret is still there. Try again later.',
  }[result.status]?.() ?? `The server answered with the status "${result.status}".`;
  print(options, { id, ...result }, [text]);
  if (result.status !== 'revoked' && result.status !== 'expired') process.exitCode = 1;
}

async function forget(options, [id]) {
  if (!id) throw new Fail('usage: ghostdrop forget <id>');
  const state = loadState();
  const request = state.requests.find((entry) => entry.id === id);
  if (request && !options.local) {
    // Withdraw it on the server first. Only a confirmed withdrawal (or a confirmed "gone")
    // removes the entry: otherwise the link may still work and the key is needed to retry.
    try {
      await call(request.server, 'request.cancel', { method: 'POST', body: { id, token: request.token } });
    } catch (error) {
      if (!isGone(error)) {
        throw new Fail(`the server did not confirm the withdrawal (${error.message}). The request is kept: try again, or use --local to forget it here only while the link may still work.`);
      }
    }
  }
  const removed = updateState((current) => {
    const before = current.requests.length + current.sent.length;
    current.requests = current.requests.filter((entry) => entry.id !== id);
    current.sent = current.sent.filter((entry) => entry.id !== id);
    return before - current.requests.length - current.sent.length;
  });
  if (!removed && !request) throw new Fail(`nothing stored with the id ${id}`);
  const text = !request ? 'Entry removed.' : options.local
    ? 'Removed here only. The request link still works on the server until it expires.'
    : 'Request withdrawn and removed.';
  print(options, { ok: true, id, withdrawn: Boolean(request && !options.local) }, [text]);
}

const COMMANDS = { send, open, request, answer, collect, status, revoke, forget };

async function main() {
  const { options, rest } = parseArgs(process.argv.slice(2));
  if (options.version) return void process.stdout.write(VERSION + '\n');
  const [name, ...args] = rest;
  if (options.help || !name) return void process.stdout.write(HELP);
  const command = COMMANDS[name];
  if (!command) throw new Fail(`unknown command "${name}", see ghostdrop --help`);
  await command(options, args);
}

main().catch((error) => {
  const known = error instanceof Fail || error instanceof gd.CryptoError;
  process.stderr.write(`ghostdrop: ${known ? error.message : error.stack}\n`);
  process.exitCode = 1;
});
