import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../public/js/crypto.js';
import * as pow from '../public/js/pow.js';

const rejectsWith = (promise, code) =>
  assert.rejects(promise, (e) => e instanceof c.CryptoError && e.code === code);

test('base64url round trip', () => {
  for (const n of [0, 1, 2, 3, 31, 32, 1216, 70000]) {
    const bytes = c.randomBytes(Math.min(n, 65536));
    assert.deepEqual(c.fromB64u(c.toB64u(bytes)), bytes);
  }
  assert.throws(() => c.fromB64u('a+b/'));
});

test('send mode: round trip without password', async () => {
  const text = 'PSK für Tunnel Hamburg–Kiel: Zx9!ä€😀';
  const { blob, key } = await c.sealSecret(text);
  assert.equal(c.secretNeedsPassword(blob), false);
  assert.equal(await c.openSecret(blob, key), text);
});

test('send mode: round trip with password', async () => {
  const { blob, key } = await c.sealSecret('geheim', 'korrekt pferd');
  assert.equal(c.secretNeedsPassword(blob), true);
  assert.equal(await c.openSecret(blob, key, 'korrekt pferd'), 'geheim');
  await rejectsWith(c.openSecret(blob, key, 'falsch'), 'password');
  await rejectsWith(c.openSecret(blob, key), 'password');
});

test('send mode: wrong key and tampering fail', async () => {
  const { blob, key } = await c.sealSecret('geheim');
  const other = c.toB64u(c.randomBytes(32));
  await rejectsWith(c.openSecret(blob, other), 'key');
  await rejectsWith(c.openSecret(blob, 'abc'), 'key');
  const bytes = c.fromB64u(blob);
  bytes[bytes.length - 1] ^= 1;
  await rejectsWith(c.openSecret(c.toB64u(bytes), key), 'key');
  // Flipping the password flag must not turn the blob into something readable.
  const flagged = c.fromB64u(blob);
  flagged[1] ^= 1;
  await assert.rejects(c.openSecret(c.toB64u(flagged), key, 'x'));
  const versioned = c.fromB64u(blob);
  versioned[0] = 2;
  await rejectsWith(c.openSecret(c.toB64u(versioned), key), 'version');
});

test('padding hides the length and limits apply', async () => {
  const a = await c.sealSecret('a');
  const b = await c.sealSecret('b'.repeat(200));
  const longer = await c.sealSecret('c'.repeat(300));
  assert.equal(a.blob.length, b.blob.length);
  assert.ok(longer.blob.length > b.blob.length);
  const max = await c.sealSecret('x'.repeat(c.MAX_TEXT_BYTES), 'password');
  assert.ok(max.blob.length <= c.blobLimits(c.MAX_TEXT_BYTES).secret, `blob ${max.blob.length}`);
  assert.equal(await c.openSecret(max.blob, max.key, 'password'), 'x'.repeat(c.MAX_TEXT_BYTES));
  await rejectsWith(c.sealSecret('x'.repeat(c.MAX_TEXT_BYTES + 1)), 'too-long');
  await rejectsWith(c.sealSecret(''), 'empty');
});

test('each encryption uses fresh randomness', async () => {
  const one = await c.sealSecret('same');
  const two = await c.sealSecret('same');
  assert.notEqual(one.blob, two.blob);
  assert.notEqual(one.key, two.key);
});

test('request mode: round trip', async () => {
  const req = c.newRequest();
  assert.equal(c.fromB64u(req.publicKey).length, c.KEM_PUBLIC_KEY_LEN);
  assert.equal(req.fingerprint.length, 22);
  const text = 'vpn-psk: 8f3k…';
  const blob = await c.sealAnswer(text, req.publicKey, req.fingerprint);
  assert.equal(await c.openAnswer(blob, req.secretKey), text);
  const max = await c.sealAnswer('y'.repeat(c.MAX_TEXT_BYTES), req.publicKey, req.fingerprint);
  assert.ok(max.length <= c.blobLimits(c.MAX_TEXT_BYTES).answer, `blob ${max.length}`);
});

test('request mode: swapped public key is refused', async () => {
  const mine = c.newRequest();
  const attacker = c.newRequest();
  await rejectsWith(c.sealAnswer('x', attacker.publicKey, mine.fingerprint), 'fingerprint');
  await rejectsWith(c.sealAnswer('x', 'AAAA', mine.fingerprint), 'corrupt');
});

test('request mode: only the matching secret key opens the answer', async () => {
  const mine = c.newRequest();
  const other = c.newRequest();
  const blob = await c.sealAnswer('x', mine.publicKey, mine.fingerprint);
  await rejectsWith(c.openAnswer(blob, other.secretKey), 'key');
  const bytes = c.fromB64u(blob);
  bytes[10] ^= 1; // inside the KEM ciphertext
  await rejectsWith(c.openAnswer(c.toB64u(bytes), mine.secretKey), 'key');
});

test('generated passwords', async () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const password = c.generatePassword();
    assert.match(password, /^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){3}$/);
    seen.add(password);
  }
  assert.equal(seen.size, 200);
  const password = c.generatePassword();
  const { blob, key } = await c.sealSecret('geheim', password);
  assert.equal(await c.openSecret(blob, key, password), 'geheim');
});

test('receipt token', () => {
  const receipt = c.newReceipt();
  assert.equal(c.fromB64u(receipt.token).length, 32);
  assert.equal(c.fromB64u(receipt.tokenHash).length, 32);
  assert.notEqual(receipt.token, c.newReceipt().token);
});

test('fingerprint formatting', () => {
  assert.equal(c.formatFingerprint('abcdefghij'), 'abcd efgh ij');
});

test('proof of work', async () => {
  const nonce = await pow.solve('1.abc.12.mac', 12);
  assert.ok(pow.verify('1.abc.12.mac', nonce, 12));
  assert.equal(pow.verify('1.abc.12.mac', nonce, 40), false);
  assert.equal(await pow.solve('x', 0), '0');
});

test('size limit: blobLimits fits the largest text exactly and setMaxTextBytes changes it', async () => {
  for (const size of [10000, 65536, 262144]) {
    c.setMaxTextBytes(size);
    const limits = c.blobLimits(size);
    const secret = await c.sealSecret('z'.repeat(size), 'pw');
    assert.equal(secret.blob.length, limits.secret, `secret ${size}`);
    const req = c.newRequest();
    const answer = await c.sealAnswer('z'.repeat(size), req.publicKey, req.fingerprint);
    assert.equal(answer.length, limits.answer, `answer ${size}`);
    await rejectsWith(c.sealSecret('z'.repeat(size + 1)), 'too-long');
  }
  c.setMaxTextBytes(c.DEFAULT_MAX_TEXT_BYTES);
  assert.equal(c.MAX_TEXT_BYTES, 65536);
});

describe('chat', () => {
  async function pair() {
    const a = c.newChat();
    const b = c.joinChat(a.publicKey, a.commit, a.fingerprint);
    c.acceptChat(a, b.cipherText, b.nonce);
    c.revealChat(b, a.nonce);
    return [await c.chatSession(a), await c.chatSession(b)];
  }

  test('both sides get the same check code and keys', async () => {
    const [a, b] = await pair();
    assert.match(a.code, /^\d{3} \d{3}$/);
    assert.equal(a.code, b.code);
    const m = await c.sealChat(a, c.CHAT_TEXT, 'Grüße 👋');
    assert.deepEqual(await c.openChat(b, m.blob), { seq: 1, type: c.CHAT_TEXT, text: 'Grüße 👋' });
    const r = await c.sealChat(b, c.CHAT_CONFIRM);
    assert.equal((await c.openChat(a, r.blob)).type, c.CHAT_CONFIRM);
  });

  test('refuses repeats, gaps and reflected messages', async () => {
    const [a, b] = await pair();
    const first = await c.sealChat(a, c.CHAT_TEXT, 'eins');
    const second = await c.sealChat(a, c.CHAT_TEXT, 'zwei');
    await assert.rejects(c.openChat(b, second.blob), { code: 'order' });
    await c.openChat(b, first.blob);
    await assert.rejects(c.openChat(b, first.blob), { code: 'order' });
    // b's own first message has the number b expects next from a, so only
    // the direction in the additional data stops it.
    const [p, q] = await pair();
    const own = await c.sealChat(q, c.CHAT_TEXT, 'x');
    await assert.rejects(c.openChat(q, own.blob), { code: 'key' });
    void p;
    await assert.rejects(c.sealChat(a, c.CHAT_TEXT, 'x'.repeat(c.MAX_CHAT_BYTES + 1)), { code: 'too-long' });
  });

  test('side A takes the values of B only once', () => {
    const a = c.newChat();
    const b = c.joinChat(a.publicKey, a.commit, a.fingerprint);
    c.acceptChat(a, b.cipherText, b.nonce);
    const secret = Buffer.from(a.sharedSecret).toString('hex');
    // The answer to chat.reveal got lost: the same values again change nothing.
    c.acceptChat(a, b.cipherText, b.nonce);
    assert.equal(Buffer.from(a.sharedSecret).toString('hex'), secret);
    // The server knows A's nonce now and could search for a matching code.
    const other = c.joinChat(a.publicKey, a.commit, a.fingerprint);
    assert.throws(() => c.acceptChat(a, other.cipherText, other.nonce), { code: 'commit' });
    assert.throws(() => c.acceptChat(a, b.cipherText, other.nonce), { code: 'commit' });
    assert.equal(Buffer.from(a.sharedSecret).toString('hex'), secret);
  });

  test('a swapped key or a broken commitment is refused', () => {
    const a = c.newChat();
    assert.throws(() => c.joinChat(c.newChat().publicKey, a.commit, a.fingerprint), { code: 'fingerprint' });
    const b = c.joinChat(a.publicKey, a.commit, a.fingerprint);
    assert.throws(() => c.revealChat(b, c.newChat().nonce), { code: 'commit' });
  });

  test('someone in between gets different check codes', async () => {
    const a = c.newChat();
    const x = c.newChat();
    const xa = c.joinChat(a.publicKey, a.commit, a.fingerprint);
    c.acceptChat(a, xa.cipherText, xa.nonce);
    const b = c.joinChat(x.publicKey, x.commit, x.fingerprint);
    c.acceptChat(x, b.cipherText, b.nonce);
    c.revealChat(b, x.nonce);
    assert.notEqual((await c.chatSession(a)).code, (await c.chatSession(b)).code);
  });
});
