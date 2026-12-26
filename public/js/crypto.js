// ghostdrop crypto. Everything here runs in the browser; the server only ever
// sees the opaque blobs produced by sealSecret() and sealAnswer().
//
// Send mode (one-time link)
//   linkKey  = 32 random bytes, placed in the URL fragment, never sent
//   aesKey   = HKDF-SHA-256(ikm = linkKey, salt = pwKey or 32 zero bytes)
//   pwKey    = PBKDF2-HMAC-SHA-256(password, salt, 600,000 iterations)
//   blob     = version | flags | [salt] | iv | AES-256-GCM(padded text)
//
// Request mode (recipient asks, sender answers)
//   key pair = X-Wing (ML-KEM-768 + X25519), secret key stays in the
//              recipient's browser
//   link     = request id + fingerprint of the public key (no secret)
//   aesKey   = HKDF-SHA-256(ikm = KEM shared secret, salt = SHA-256(pk))
//   blob     = version | flags | KEM ciphertext | iv | AES-256-GCM(padded text)
//
// Chat (two people online at the same time)
//   A        = X-Wing key pair, commit = SHA-256(nonceA); pk and commit go to
//              the server, the link holds the fingerprint of pk
//   B        = encapsulates to pk and sends ciphertext + nonceB
//   A        = reveals nonceA only after B's values are on the server, so
//              neither side can steer the check code
//   ikm      = KEM shared secret
//   salt     = SHA-256("ghostdrop/1/chat" | pk | ciphertext | nonceA | nonceB)
//   keys     = HKDF-SHA-256(ikm, salt) -> 32 bytes A->B, 32 bytes B->A
//   code     = 6 digits from SHA-256("ghostdrop/1/chat-code" | salt)
//   message  = version | seq (4 bytes) | iv | AES-256-GCM(padded type + text),
//              additional data = header + direction; seq counts up by one

import { kem, sha256 } from './vendor/noble.js';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

export const VERSION = 1;
// Largest secret in bytes (UTF-8). The page and the CLI take the server's
// value from the info call (max_text_bytes) via setMaxTextBytes.
export const DEFAULT_MAX_TEXT_BYTES = 65536;
export let MAX_TEXT_BYTES = DEFAULT_MAX_TEXT_BYTES;
export const PBKDF2_ITERATIONS = 600000;

const FLAG_PASSWORD = 1;
const PAD_BLOCK = 256;
const SALT_LEN = 16;
const IV_LEN = 12;
const KEY_LEN = 32;
const FP_LEN = 16;
const INFO_SECRET = enc.encode('ghostdrop/1/secret');
const INFO_ANSWER = enc.encode('ghostdrop/1/answer');
const INFO_CHAT = enc.encode('ghostdrop/1/chat');
const INFO_CHAT_CODE = enc.encode('ghostdrop/1/chat-code');
const NONCE_LEN = 32;
// Largest chat message in bytes (UTF-8).
export const MAX_CHAT_BYTES = 4096;
export const CHAT_TEXT = 1;
export const CHAT_CONFIRM = 2;

export const KEM_NAME = 'X-Wing (ML-KEM-768 + X25519)';
export const KEM_PUBLIC_KEY_LEN = kem.lengths.publicKey;
export const KEM_CIPHERTEXT_LEN = kem.lengths.cipherText;

export class CryptoError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// ---------------------------------------------------------------- helpers

export function randomBytes(n) {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export function toB64u(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(str) {
  // A string whose length is 1 (mod 4) is not valid base64: atob throws a
  // DOMException. Treat every malformed input as the expected CryptoError.
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]*$/.test(str) || str.length % 4 === 1) {
    throw new CryptoError('corrupt');
  }
  let bin;
  try {
    bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    throw new CryptoError('corrupt');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function equal(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// The server reports this, so it is not trusted: cap it so a hostile value
// cannot make the page try to read an enormous file into memory.
export const MAX_TEXT_LIMIT = 2_900_000;

export function setMaxTextBytes(bytes) {
  if (Number.isInteger(bytes) && bytes > 0) MAX_TEXT_BYTES = Math.min(bytes, MAX_TEXT_LIMIT);
}

// Blob sizes in base64url characters for texts up to maxText bytes: secret
// with password (largest header) and answer (with KEM ciphertext). The
// servers use the same formula for their limits.
export function blobLimits(maxText) {
  const padded = Math.ceil((4 + maxText) / PAD_BLOCK) * PAD_BLOCK;
  const chars = (bytes) => Math.ceil((bytes * 4) / 3);
  return {
    secret: chars(2 + SALT_LEN + IV_LEN + padded + 16),
    answer: chars(2 + KEM_CIPHERTEXT_LEN + IV_LEN + padded + 16),
  };
}

// Pads the text to a multiple of 256 bytes so the server cannot tell a
// 12-character password from a 40-character key by the blob size.
function pad(text, max = MAX_TEXT_BYTES) {
  const bytes = enc.encode(text);
  if (bytes.length === 0) throw new CryptoError('empty');
  if (bytes.length > max) throw new CryptoError('too-long');
  const total = Math.ceil((4 + bytes.length) / PAD_BLOCK) * PAD_BLOCK;
  const out = new Uint8Array(total);
  new DataView(out.buffer).setUint32(0, bytes.length);
  out.set(bytes, 4);
  return out;
}

function unpad(padded) {
  if (padded.length < 4) throw new CryptoError('corrupt');
  const len = new DataView(padded.buffer, padded.byteOffset).getUint32(0);
  if (len > padded.length - 4) throw new CryptoError('corrupt');
  try {
    return dec.decode(padded.subarray(4, 4 + len));
  } catch {
    throw new CryptoError('corrupt');
  }
}

export function textByteLength(text) {
  return enc.encode(text).length;
}

async function hkdfKey(ikm, salt, info) {
  const base = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function passwordKey(password, salt) {
  const base = await subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    base,
    256,
  );
  return new Uint8Array(bits);
}

async function aesEncrypt(key, header, text, max = MAX_TEXT_BYTES) {
  const iv = randomBytes(IV_LEN);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header }, key, pad(text, max));
  return concat(iv, new Uint8Array(ct));
}

async function aesDecrypt(key, header, ivAndCt) {
  if (ivAndCt.length < IV_LEN + 16) throw new CryptoError('corrupt');
  const iv = ivAndCt.subarray(0, IV_LEN);
  const ct = ivAndCt.subarray(IV_LEN);
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header }, key, ct);
  return unpad(new Uint8Array(plain));
}

// Letters and digits that are hard to mix up when read aloud or typed:
// no i, l, o, 0, 1.
const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Random password in four groups of four, about 79 bits. Meant to be passed
 * on separately from the link, for example on the phone.
 */
export function generatePassword() {
  const chars = [];
  const limit = 256 - (256 % PASSWORD_ALPHABET.length);
  while (chars.length < 16) {
    for (const byte of randomBytes(32)) {
      if (byte < limit && chars.length < 16) chars.push(PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length]);
    }
  }
  return chars.join('').replace(/(.{4})(?=.)/g, '$1-');
}

/** Token for the read receipt. Only its hash goes to the server. */
export function newReceipt() {
  const token = randomBytes(KEY_LEN);
  return { token: toB64u(token), tokenHash: toB64u(sha256(token)) };
}

// -------------------------------------------------------------- send mode

/**
 * Encrypts a text for a one-time link.
 * @returns {{blob: string, key: string}} blob goes to the server, key into the URL fragment
 */
export async function sealSecret(text, password = '') {
  const linkKey = randomBytes(KEY_LEN);
  const usePassword = password.length > 0;
  const salt = usePassword ? randomBytes(SALT_LEN) : new Uint8Array(0);
  const header = concat(Uint8Array.of(VERSION, usePassword ? FLAG_PASSWORD : 0), salt);
  const hkdfSalt = usePassword ? await passwordKey(password, salt) : new Uint8Array(KEY_LEN);
  const key = await hkdfKey(linkKey, hkdfSalt, INFO_SECRET);
  const body = await aesEncrypt(key, header, text);
  return { blob: toB64u(concat(header, body)), key: toB64u(linkKey) };
}

function parseHeader(bytes) {
  if (bytes.length < 2 || bytes[0] !== VERSION) throw new CryptoError('version');
  return { flags: bytes[1] };
}

export function secretNeedsPassword(blob) {
  return (parseHeader(fromB64u(blob)).flags & FLAG_PASSWORD) !== 0;
}

/** Decrypts a blob from a one-time link. Throws CryptoError('password') on a wrong password. */
export async function openSecret(blob, linkKeyB64, password = '') {
  const bytes = fromB64u(blob);
  const { flags } = parseHeader(bytes);
  const usePassword = (flags & FLAG_PASSWORD) !== 0;
  const headerLen = 2 + (usePassword ? SALT_LEN : 0);
  if (bytes.length < headerLen) throw new CryptoError('corrupt');
  const linkKey = fromB64u(linkKeyB64);
  if (linkKey.length !== KEY_LEN) throw new CryptoError('key');
  const header = bytes.subarray(0, headerLen);
  const hkdfSalt = usePassword ? await passwordKey(password, header.subarray(2)) : new Uint8Array(KEY_LEN);
  const key = await hkdfKey(linkKey, hkdfSalt, INFO_SECRET);
  try {
    return await aesDecrypt(key, header, bytes.subarray(headerLen));
  } catch (e) {
    if (e instanceof CryptoError) throw e;
    throw new CryptoError(usePassword ? 'password' : 'key');
  }
}

// ----------------------------------------------------------- request mode

export function fingerprint(publicKeyBytes) {
  return toB64u(sha256(publicKeyBytes).subarray(0, FP_LEN));
}

/** Fingerprint in groups of four characters, easier to compare by eye or on the phone. */
export function formatFingerprint(fp) {
  return fp.replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Creates a key pair for a request. Only publicKey and tokenHash go to the
 * server; secretKey and token stay in the recipient's browser.
 */
export function newRequest() {
  const { publicKey, secretKey } = kem.keygen();
  const token = randomBytes(KEY_LEN);
  return {
    publicKey: toB64u(publicKey),
    secretKey: toB64u(secretKey),
    token: toB64u(token),
    tokenHash: toB64u(sha256(token)),
    fingerprint: fingerprint(publicKey),
  };
}

/**
 * Encrypts an answer to a request. The fingerprint comes from the link, the
 * public key from the server: if they do not match, the server (or someone
 * in between) swapped the key and we refuse to encrypt.
 */
export async function sealAnswer(text, publicKeyB64, expectedFingerprint) {
  const publicKey = fromB64u(publicKeyB64);
  if (publicKey.length !== KEM_PUBLIC_KEY_LEN) throw new CryptoError('corrupt');
  if (!equal(enc.encode(fingerprint(publicKey)), enc.encode(expectedFingerprint))) {
    throw new CryptoError('fingerprint');
  }
  const { cipherText, sharedSecret } = kem.encapsulate(publicKey);
  const header = Uint8Array.of(VERSION, 0);
  const key = await hkdfKey(sharedSecret, sha256(publicKey), INFO_ANSWER);
  sharedSecret.fill(0);
  const body = await aesEncrypt(key, header, text);
  return toB64u(concat(header, cipherText, body));
}

/** Decrypts an answer with the secret key that stayed in the recipient's browser. */
export async function openAnswer(blob, secretKeyB64) {
  const bytes = fromB64u(blob);
  parseHeader(bytes);
  if (bytes.length < 2 + KEM_CIPHERTEXT_LEN) throw new CryptoError('corrupt');
  const secretKey = fromB64u(secretKeyB64);
  const header = bytes.subarray(0, 2);
  const kemCt = bytes.subarray(2, 2 + KEM_CIPHERTEXT_LEN);
  try {
    const publicKey = kem.getPublicKey(secretKey);
    const sharedSecret = kem.decapsulate(kemCt, secretKey);
    const key = await hkdfKey(sharedSecret, sha256(publicKey), INFO_ANSWER);
    sharedSecret.fill(0);
    return await aesDecrypt(key, header, bytes.subarray(2 + KEM_CIPHERTEXT_LEN));
  } catch (e) {
    if (e instanceof CryptoError) throw e;
    throw new CryptoError('key');
  }
}

// ------------------------------------------------------------------- chat

/**
 * Starts a chat. publicKey, commit and tokenHash go to the server; the link
 * carries the fingerprint. Keep the rest in memory only.
 */
export function newChat() {
  const { publicKey, secretKey } = kem.keygen();
  const nonce = randomBytes(NONCE_LEN);
  const token = randomBytes(KEY_LEN);
  return {
    role: 'a',
    publicKey: toB64u(publicKey),
    secretKey: toB64u(secretKey),
    nonce: toB64u(nonce),
    commit: toB64u(sha256(nonce)),
    token: toB64u(token),
    tokenHash: toB64u(sha256(token)),
    fingerprint: fingerprint(publicKey),
  };
}

/**
 * Joins a chat. Checks the public key from the server against the
 * fingerprint from the link, like sealAnswer().
 */
export function joinChat(publicKeyB64, commitB64, expectedFingerprint) {
  const publicKey = fromB64u(publicKeyB64);
  if (publicKey.length !== KEM_PUBLIC_KEY_LEN) throw new CryptoError('corrupt');
  if (fromB64u(commitB64).length !== KEY_LEN) throw new CryptoError('corrupt');
  if (!equal(enc.encode(fingerprint(publicKey)), enc.encode(expectedFingerprint))) {
    throw new CryptoError('fingerprint');
  }
  const { cipherText, sharedSecret } = kem.encapsulate(publicKey);
  const nonce = randomBytes(NONCE_LEN);
  const token = randomBytes(KEY_LEN);
  return {
    role: 'b',
    publicKey: publicKeyB64,
    commit: commitB64,
    cipherText: toB64u(cipherText),
    sharedSecret,
    nonce: toB64u(nonce),
    token: toB64u(token),
    tokenHash: toB64u(sha256(token)),
  };
}

/**
 * Side A: the shared secret from B's ciphertext. The first values are final:
 * A reveals its nonce right after, and a server that could hand in other
 * values then would search until the check code matches. The same values
 * again are fine (the answer to chat.reveal got lost).
 */
export function acceptChat(chat, cipherTextB64, peerNonceB64) {
  if (chat.cipherText !== undefined) {
    if (chat.cipherText !== cipherTextB64 || chat.peerNonce !== peerNonceB64) throw new CryptoError('commit');
    return chat;
  }
  const cipherText = fromB64u(cipherTextB64);
  if (cipherText.length !== KEM_CIPHERTEXT_LEN || fromB64u(peerNonceB64).length !== NONCE_LEN) {
    throw new CryptoError('corrupt');
  }
  try {
    chat.sharedSecret = kem.decapsulate(cipherText, fromB64u(chat.secretKey));
  } catch {
    throw new CryptoError('key');
  }
  chat.cipherText = cipherTextB64;
  chat.peerNonce = peerNonceB64;
  return chat;
}

/** Side B: A's nonce must match the commitment A made before B joined. */
export function revealChat(chat, peerNonceB64) {
  const nonce = fromB64u(peerNonceB64);
  if (nonce.length !== NONCE_LEN || !equal(toB64u(sha256(nonce)), chat.commit)) {
    throw new CryptoError('commit');
  }
  chat.peerNonce = peerNonceB64;
  return chat;
}

/**
 * Session keys and check code. Both sides get the same code only if nobody
 * sat in between; compare it on the phone or in person.
 */
export async function chatSession(chat) {
  const nonceA = chat.role === 'a' ? chat.nonce : chat.peerNonce;
  const nonceB = chat.role === 'a' ? chat.peerNonce : chat.nonce;
  const salt = sha256(concat(
    INFO_CHAT, fromB64u(chat.publicKey), fromB64u(chat.cipherText), fromB64u(nonceA), fromB64u(nonceB),
  ));
  const base = await subtle.importKey('raw', chat.sharedSecret, 'HKDF', false, ['deriveBits']);
  const bits = new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: INFO_CHAT }, base, 512));
  chat.sharedSecret.fill(0);
  delete chat.sharedSecret;
  delete chat.secretKey;
  const aesKey = (raw) => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const ab = await aesKey(bits.subarray(0, 32));
  const ba = await aesKey(bits.subarray(32, 64));
  bits.fill(0);
  const digest = sha256(concat(INFO_CHAT_CODE, salt));
  const number = new DataView(digest.buffer, digest.byteOffset).getUint32(0) % 1000000;
  return {
    role: chat.role,
    sendKey: chat.role === 'a' ? ab : ba,
    receiveKey: chat.role === 'a' ? ba : ab,
    code: String(number).padStart(6, '0').replace(/^(\d{3})/, '$1 '),
    sent: 0,
    received: 0,
  };
}

const chatHeader = (seq) => {
  const header = new Uint8Array(5);
  header[0] = VERSION;
  new DataView(header.buffer).setUint32(1, seq);
  return header;
};
// The direction goes into the additional data, so a message cannot be
// reflected back to its sender.
const chatAd = (header, from) => concat(header, enc.encode(from));

/** Encrypts the next message. type is CHAT_TEXT or CHAT_CONFIRM. */
export async function sealChat(session, type, text = '') {
  const seq = session.sent + 1;
  const header = chatHeader(seq);
  const body = await aesEncrypt(session.sendKey, chatAd(header, session.role), String.fromCharCode(type) + text, MAX_CHAT_BYTES + 1);
  session.sent = seq;
  return { seq, blob: toB64u(concat(header, body)) };
}

/** Decrypts the next message. Refuses gaps, repeats and reordering. */
export async function openChat(session, blob) {
  const bytes = fromB64u(blob);
  if (bytes.length < 5 + IV_LEN + 16 || bytes[0] !== VERSION) throw new CryptoError('corrupt');
  const header = bytes.subarray(0, 5);
  const seq = new DataView(header.buffer, header.byteOffset).getUint32(1);
  if (seq !== session.received + 1) throw new CryptoError('order');
  let plain;
  try {
    plain = await aesDecrypt(session.receiveKey, chatAd(header, session.role === 'a' ? 'b' : 'a'), bytes.subarray(5));
  } catch (e) {
    throw e instanceof CryptoError ? e : new CryptoError('key');
  }
  session.received = seq;
  return { seq, type: plain.charCodeAt(0), text: plain.slice(1) };
}
