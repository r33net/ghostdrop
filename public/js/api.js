// Thin client for the PHP API. Write requests carry a proof of work.

import { solve } from './pow.js';

export class ApiError extends Error {
  constructor(status, code, retryAfter = 0) {
    super(code);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function base() {
  const configured = (globalThis.GHOSTDROP && globalThis.GHOSTDROP.api) || 'api/';
  return new URL(configured, document.baseURI);
}

async function call(action, { method = 'GET', params = {}, body } = {}) {
  const url = base();
  url.searchParams.set('a', action);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      // A call that never answers (a network change during a chat poll) must
      // not hang forever and stop every later poll.
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  let data = null;
  try {
    data = await response.json();
  } catch { /* handled below */ }
  if (!response.ok || data === null) {
    const code = (data && data.error) || `http-${response.status}`;
    throw new ApiError(response.status, code, Number(response.headers.get('Retry-After')) || 0);
  }
  return data;
}

async function write(action, body) {
  const { challenge, bits } = await call('challenge');
  const nonce = await solve(challenge, bits);
  return call(action, { method: 'POST', body: { ...body, pow: { challenge, nonce } } });
}

export const api = {
  info: () => call('info'),
  createSecret: (blob, ttl, receiptHash) =>
    write('secret.create', receiptHash ? { blob, ttl, receipt_hash: receiptHash } : { blob, ttl }),
  secretReceipt: (id, token) => call('secret.receipt', { method: 'POST', body: { id, token } }),
  revokeSecret: (id, token) => call('secret.revoke', { method: 'POST', body: { id, token } }),
  secretStatus: (id) => call('secret.status', { params: { id } }),
  takeSecret: (id) => call('secret.take', { method: 'POST', body: { id } }),
  createRequest: (publicKey, tokenHash, ttl) =>
    write('request.create', { public_key: publicKey, token_hash: tokenHash, ttl }),
  getRequest: (id) => call('request.get', { params: { id } }),
  answerRequest: (id, blob) => write('request.answer', { id, blob }),
  collectAnswer: (id, token) => call('request.collect', { method: 'POST', body: { id, token } }),
  cancelRequest: (id, token) => call('request.cancel', { method: 'POST', body: { id, token } }),
  openChat: (publicKey, commit, tokenHash) =>
    write('chat.open', { public_key: publicKey, commit, token_hash: tokenHash }),
  getChat: (id) => call('chat.get', { params: { id } }),
  joinChat: (id, cipherText, nonce, tokenHash) =>
    write('chat.join', { id, ciphertext: cipherText, nonce, token_hash: tokenHash }),
  pollChat: (id, token, ack) => call('chat.poll', { method: 'POST', body: { id, token, ack } }),
  revealChat: (id, token, nonce) => call('chat.reveal', { method: 'POST', body: { id, token, nonce } }),
  sendChat: (id, token, seq, blob) => call('chat.send', { method: 'POST', body: { id, token, seq, blob } }),
  endChat: (id, token) => call('chat.end', { method: 'POST', body: { id, token } }),
  /** For closing the page: the browser still sends this after the page is gone. */
  endChatBeacon(id, token) {
    const url = base();
    url.searchParams.set('a', 'chat.end');
    // text/plain avoids a CORS preflight the browser would drop on page unload
    // when the API is on another host; the server does not check the type.
    return navigator.sendBeacon(url, new Blob([JSON.stringify({ id, token })], { type: 'text/plain' }));
  },
};
