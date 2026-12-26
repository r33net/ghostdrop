// Exercises the HTTP API. The same tests run against every backend: the PHP
// backend (needs the php binary) and the Cloudflare Worker (needs the
// miniflare package from the dev dependencies). A missing one is skipped.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../public/js/crypto.js';
import * as pow from '../public/js/pow.js';
import { backends, ORIGIN } from './backends.mjs';

for (const backend of backends) {
  describe(`API on ${backend.name}`, { skip: !backend.available }, () => {
    const get = (a, params = {}, headers = {}) =>
      fetch(`${backend.base}?${new URLSearchParams({ a, ...params })}`, { headers });
    const post = (a, body, headers = {}) =>
      fetch(`${backend.base}?a=${a}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
    async function proof() {
      const { challenge, bits } = await (await get('challenge')).json();
      return { challenge, nonce: await pow.solve(challenge, bits) };
    }
    async function createSecret(text = 'geheim', ttl = 3600) {
      const sealed = await c.sealSecret(text);
      const res = await post('secret.create', { blob: sealed.blob, ttl, pow: await proof() });
      return { res, sealed, json: await res.json() };
    }

    before(() => backend.start());
    after(() => backend.stop());

    test('info and security headers', async () => {
      const res = await get('info');
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('x-frame-options'), 'DENY');
      const info = await res.json();
      assert.deepEqual(info.ttl_options, [3600, 86400, 604800]);
      // Both backends derive the blob limits from max_text_bytes the same way as the page.
      assert.equal(info.max_text_bytes, c.DEFAULT_MAX_TEXT_BYTES);
      const limits = c.blobLimits(info.max_text_bytes);
      assert.equal(info.max_secret_blob, limits.secret);
      assert.equal(info.max_answer_blob, limits.answer);
      assert.equal((await get('nope')).status, 404);
      assert.equal((await get('secret.take')).status, 405);
    });

    test('CORS only for configured origins', async () => {
      const ok = await get('info', {}, { Origin: ORIGIN });
      assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
      assert.equal(ok.headers.get('access-control-expose-headers'), 'Retry-After');
      const other = await get('info', {}, { Origin: 'https://evil.example' });
      assert.equal(other.headers.get('access-control-allow-origin'), null);
      const preflight = await fetch(`${backend.base}?a=secret.create`, { method: 'OPTIONS', headers: { Origin: ORIGIN } });
      assert.equal(preflight.status, 204);
    });

    test('a secret can be taken exactly once', async () => {
      const { res, sealed, json } = await createSecret('PSK 123');
      assert.equal(res.status, 201);
      assert.match(json.id, /^[A-Za-z0-9_-]{22}$/);
      assert.equal((await (await get('secret.status', { id: json.id })).json()).exists, true);
      const first = await post('secret.take', { id: json.id });
      assert.equal(first.status, 200);
      assert.equal(await c.openSecret((await first.json()).blob, sealed.key), 'PSK 123');
      assert.equal((await post('secret.take', { id: json.id })).status, 404);
      assert.equal((await (await get('secret.status', { id: json.id })).json()).exists, false);
    });

    test('ten parallel takes: one winner', async () => {
      const { json } = await createSecret();
      const results = await Promise.all(Array.from({ length: 10 }, () => post('secret.take', { id: json.id })));
      assert.equal(results.filter((r) => r.status === 200).length, 1);
      assert.equal(results.filter((r) => r.status === 404).length, 9);
    });

    test('the server stores no plaintext and no key', async () => {
      const marker = 'KLARTEXT-MARKER-4711';
      const { sealed, json } = await createSecret(marker);
      const record = await backend.stored('secrets', json.id);
      const raw = JSON.stringify(record);
      assert.equal(raw.includes(marker), false);
      assert.equal(raw.includes(sealed.key), false);
      assert.deepEqual(Object.keys(record).sort(), ['blob', 'exp']);
    });

    test('input validation', async () => {
      const sealed = await c.sealSecret('x');
      const bad = async (body, error) => {
        const res = await post('secret.create', body);
        assert.equal(res.status, 400);
        assert.equal((await res.json()).error, error);
      };
      await bad('not json', 'bad-json');
      await bad({ ttl: 3600, pow: await proof() }, 'bad-blob');
      await bad({ blob: 'short', ttl: 3600, pow: await proof() }, 'bad-blob');
      const limit = c.blobLimits(c.DEFAULT_MAX_TEXT_BYTES).secret;
      await bad({ blob: 'a'.repeat(limit + 1), ttl: 3600, pow: await proof() }, 'bad-blob');
      await bad({ blob: 'a'.repeat(limit + 8192), ttl: 3600, pow: await proof() }, 'bad-json');
      await bad({ blob: `${sealed.blob}+`, ttl: 3600, pow: await proof() }, 'bad-blob');
      await bad({ blob: sealed.blob, ttl: 12345, pow: await proof() }, 'bad-ttl');
      await bad({ blob: sealed.blob, ttl: '3600', pow: await proof() }, 'bad-ttl');
      assert.equal((await post('secret.take', { id: '../../etc/passwd' })).status, 400);
      assert.equal((await get('secret.status', { id: 'x' })).status, 400);
    });

    test('proof of work is required and works once', async () => {
      const sealed = await c.sealSecret('x');
      const body = { blob: sealed.blob, ttl: 3600 };
      assert.equal((await post('secret.create', body)).status, 400);
      const { challenge } = await (await get('challenge')).json();
      let wrong = 0;
      while (pow.verify(challenge, wrong, 8)) wrong++;
      assert.equal((await post('secret.create', { ...body, pow: { challenge, nonce: String(wrong) } })).status, 400);
      const forged = challenge.replace(/\.8\./, '.0.');
      assert.equal((await post('secret.create', { ...body, pow: { challenge: forged, nonce: '0' } })).status, 400);
      const good = await proof();
      assert.equal((await post('secret.create', { ...body, pow: good })).status, 201);
      const replay = await post('secret.create', { ...body, pow: good });
      assert.equal(replay.status, 400);
      assert.equal((await replay.json()).error, 'pow-used');
    });

    test('request mode end to end', async () => {
      const req = c.newRequest();
      const created = await post('request.create', {
        public_key: req.publicKey, token_hash: req.tokenHash, ttl: 86400, pow: await proof(),
      });
      assert.equal(created.status, 201);
      const { id } = await created.json();

      const pending = await post('request.collect', { id, token: req.token });
      assert.equal((await pending.json()).status, 'pending');

      // Sender side: fetch the key, check it against the fingerprint from the link.
      const info = await (await get('request.get', { id })).json();
      assert.equal(info.answered, false);
      const blob = await c.sealAnswer('die Antwort', info.public_key, req.fingerprint);
      assert.equal((await post('request.answer', { id, blob, pow: await proof() })).status, 201);
      assert.equal((await post('request.answer', { id, blob, pow: await proof() })).status, 409);
      assert.equal((await (await get('request.get', { id })).json()).answered, true);

      // Without the token nobody can collect or cancel.
      const stranger = c.toB64u(c.randomBytes(32));
      assert.equal((await post('request.collect', { id, token: stranger })).status, 403);
      assert.equal((await post('request.cancel', { id, token: stranger })).status, 403);

      const collected = await (await post('request.collect', { id, token: req.token })).json();
      assert.equal(collected.status, 'answered');
      assert.equal(await c.openAnswer(collected.blob, req.secretKey), 'die Antwort');
      assert.equal((await post('request.collect', { id, token: req.token })).status, 404);
      assert.equal((await (await get('request.get', { id })).json()).exists, false);
      for (const kind of ['requests', 'answers']) {
        assert.equal(await backend.stored(kind, id), null);
      }
    });

    test('a request can be cancelled', async () => {
      const req = c.newRequest();
      const { id } = await (await post('request.create', {
        public_key: req.publicKey, token_hash: req.tokenHash, ttl: 3600, pow: await proof(),
      })).json();
      assert.equal((await post('request.cancel', { id, token: req.token })).status, 200);
      assert.equal((await (await get('request.get', { id })).json()).exists, false);
      const short = await post('request.create', {
        public_key: 'AAAA', token_hash: req.tokenHash, ttl: 3600, pow: await proof(),
      });
      assert.equal(short.status, 400);
    });

    test('the sender can revoke an unread secret', async () => {
      const sealed = await c.sealSecret('doch nicht');
      const receipt = c.newReceipt();
      const make = async (r = receipt) => (await post('secret.create', {
        blob: sealed.blob, ttl: 3600, receipt_hash: r.tokenHash, pow: await proof(),
      })).json();
      const { id } = await make();
      const revoke = async (target = id, token = receipt.token) => post('secret.revoke', { id: target, token });

      // Only the receipt token revokes.
      assert.equal((await revoke(id, c.toB64u(c.randomBytes(32)))).status, 403);
      assert.equal((await (await get('secret.status', { id })).json()).exists, true);

      const before = Math.floor(Date.now() / 1000);
      const done = await revoke();
      assert.equal(done.status, 200);
      const body = await done.json();
      assert.equal(body.status, 'revoked');
      assert.ok(body.revoked_at >= before && body.revoked_at <= before + 5);
      // The secret is gone from the server; the recipient sees the same as for an opened link.
      assert.equal(await backend.stored('secrets', id), null);
      assert.equal((await (await get('secret.status', { id })).json()).exists, false);
      const take = await post('secret.take', { id });
      assert.equal(take.status, 404);
      assert.equal((await take.json()).error, 'gone');
      // The receipt reports it, and revoking twice changes nothing.
      assert.deepEqual(await (await post('secret.receipt', { id, token: receipt.token })).json(), body);
      assert.deepEqual(await (await revoke()).json(), body);

      // Too late: a fetched secret stays fetched, an expired one expired.
      const second = await make();
      await post('secret.take', { id: second.id });
      assert.equal((await (await revoke(second.id)).json()).status, 'read');
      const third = await make();
      await backend.expireSecret(third.id);
      assert.equal((await (await revoke(third.id)).json()).status, 'expired');
      // Without a receipt there is nothing to prove ownership with.
      const plain = await createSecret();
      const none = await revoke(plain.json.id);
      assert.equal(none.status, 404);
      assert.equal((await (await get('secret.status', { id: plain.json.id })).json()).exists, true);
    });

    test('read receipt', async () => {
      const sealed = await c.sealSecret('mit Quittung');
      const receipt = c.newReceipt();
      const created = await post('secret.create', {
        blob: sealed.blob, ttl: 3600, receipt_hash: receipt.tokenHash, pow: await proof(),
      });
      assert.equal(created.status, 201);
      const { id, expires } = await created.json();
      const ask = async (token = receipt.token) => post('secret.receipt', { id, token });

      const waiting = await (await ask()).json();
      assert.deepEqual(waiting, { status: 'waiting', expires });
      // Looking at the page (status check) does not count as reading.
      await get('secret.status', { id });
      assert.equal((await (await ask()).json()).status, 'waiting');
      assert.equal((await ask(c.toB64u(c.randomBytes(32)))).status, 403);

      const before = Math.floor(Date.now() / 1000);
      assert.equal((await post('secret.take', { id })).status, 200);
      const read = await (await ask()).json();
      assert.equal(read.status, 'read');
      assert.ok(read.read_at >= before && read.read_at <= before + 5);
      // The receipt keeps the time and nothing about who fetched it.
      const stored = await backend.stored('receipts', id);
      assert.deepEqual(Object.keys(stored).sort(), backend.receiptFields);

      // A secret that expires unread reports that, and a secret without a receipt has none.
      const second = c.newReceipt();
      const other = await (await post('secret.create', {
        blob: sealed.blob, ttl: 3600, receipt_hash: second.tokenHash, pow: await proof(),
      })).json();
      await backend.expireSecret(other.id);
      assert.equal((await (await post('secret.receipt', { id: other.id, token: second.token })).json()).status, 'expired');
      const plain = await createSecret();
      assert.equal((await (await post('secret.receipt', { id: plain.json.id, token: second.token })).json()).status, 'gone');
      const bad = await post('secret.create', { blob: sealed.blob, ttl: 3600, receipt_hash: 'abc', pow: await proof() });
      assert.equal((await bad.json()).error, 'bad-receipt_hash');
    });

    test('expired secrets are gone and cleanup removes them', async () => {
      const { json } = await createSecret();
      await backend.expireSecret(json.id);
      assert.equal((await (await get('secret.status', { id: json.id })).json()).exists, false);
      await backend.cleanup();
      assert.equal(await backend.stored('secrets', json.id), null);
      assert.equal((await post('secret.take', { id: json.id })).status, 404);
    });

    test('chat: handshake, check code, messages, end', async () => {
      const a = c.newChat();
      const opened = await post('chat.open', { public_key: a.publicKey, commit: a.commit, token_hash: a.tokenHash, pow: await proof() });
      assert.equal(opened.status, 201);
      const { id } = await opened.json();
      assert.equal((await (await post('chat.poll', { id, token: a.token })).json()).status, 'waiting');

      const info = await (await get('chat.get', { id })).json();
      assert.deepEqual(info, { exists: true, joined: false, public_key: a.publicKey, commit: a.commit });
      const b = c.joinChat(info.public_key, info.commit, a.fingerprint);
      assert.equal((await post('chat.join', { id, ciphertext: b.cipherText, nonce: b.nonce, token_hash: b.tokenHash, pow: await proof() })).status, 201);
      // The link works once: a second person cannot join.
      const late = c.joinChat(info.public_key, info.commit, a.fingerprint);
      const second = await post('chat.join', { id, ciphertext: late.cipherText, nonce: late.nonce, token_hash: late.tokenHash, pow: await proof() });
      assert.equal(second.status, 409);
      assert.equal((await (await get('chat.get', { id })).json()).joined, true);

      // Messages wait until A has revealed the nonce behind the commitment.
      assert.equal((await post('chat.send', { id, token: b.token, seq: 1, blob: 'A'.repeat(400) })).status, 409);
      const pollA = await (await post('chat.poll', { id, token: a.token })).json();
      assert.equal(pollA.status, 'joined');
      c.acceptChat(a, pollA.ciphertext, pollA.nonce);
      assert.equal((await post('chat.reveal', { id, token: b.token, nonce: a.nonce })).status, 409);
      assert.equal((await post('chat.reveal', { id, token: a.token, nonce: b.nonce })).status, 400);
      assert.equal((await post('chat.reveal', { id, token: a.token, nonce: a.nonce })).status, 200);
      const pollB = await (await post('chat.poll', { id, token: b.token })).json();
      c.revealChat(b, pollB.nonce);
      const sa = await c.chatSession(a);
      const sb = await c.chatSession(b);
      assert.equal(sa.code, sb.code);

      const hello = await c.sealChat(sa, c.CHAT_TEXT, 'Hallo Kollege');
      assert.equal((await post('chat.send', { id, token: a.token, ...hello })).status, 201);
      // A repeat after a lost reply is fine, a gap is not.
      assert.equal((await post('chat.send', { id, token: a.token, ...hello })).status, 200);
      assert.equal((await post('chat.send', { id, token: a.token, seq: 5, blob: hello.blob })).status, 409);
      const got = await (await post('chat.poll', { id, token: b.token })).json();
      assert.equal(got.messages.length, 1);
      assert.equal((await c.openChat(sb, got.messages[0].blob)).text, 'Hallo Kollege');
      // ack removes delivered messages from the server.
      assert.equal((await (await post('chat.poll', { id, token: b.token, ack: 1 })).json()).messages.length, 0);
      assert.equal((await (await post('chat.poll', { id, token: a.token })).json()).messages.length, 0);

      assert.equal((await post('chat.poll', { id, token: c.newChat().token })).status, 403);
      assert.equal((await post('chat.end', { id, token: b.token })).status, 200);
      assert.equal((await post('chat.poll', { id, token: a.token })).status, 404);
      assert.equal((await (await get('chat.get', { id })).json()).exists, false);
      assert.equal((await post('chat.open', { public_key: 'abc', commit: a.commit, token_hash: a.tokenHash })).status, 400);
    });

    async function openChat() {
      const a = c.newChat();
      const opened = await post('chat.open', { public_key: a.publicKey, commit: a.commit, token_hash: a.tokenHash, pow: await proof() });
      return { a, opened, id: opened.status === 201 ? (await opened.json()).id : null };
    }

    test('chat: quiet time, message rate, chats per client', async () => {
      const { a, id } = await openChat();
      const info = await (await get('chat.get', { id })).json();
      const b = c.joinChat(info.public_key, info.commit, a.fingerprint);
      await post('chat.join', { id, ciphertext: b.cipherText, nonce: b.nonce, token_hash: b.tokenHash, pow: await proof() });
      const pollA = await (await post('chat.poll', { id, token: a.token })).json();
      assert.ok(pollA.quiet_left > 590 && pollA.quiet_left <= 600, `quiet_left ${pollA.quiet_left}`);
      c.acceptChat(a, pollA.ciphertext, pollA.nonce);
      await post('chat.reveal', { id, token: a.token, nonce: a.nonce });

      // 30 messages a minute per side; a minute boundary may reset the count once.
      let slowed = null;
      for (let seq = 1; seq <= 62 && !slowed; seq++) {
        const res = await post('chat.send', { id, token: a.token, seq, blob: 'A'.repeat(400) });
        if (res.status === 429) slowed = res;
        else assert.equal(res.status, 201);
      }
      assert.ok(slowed, 'expected a 429');
      assert.equal((await slowed.json()).error, 'slow-down');
      assert.ok(Number(slowed.headers.get('retry-after')) > 0);
      // The other side may still write.
      assert.equal((await post('chat.send', { id, token: b.token, seq: 1, blob: 'B'.repeat(400) })).status, 201);

      // Ten minutes without a message end the chat.
      await backend.quietChat(id);
      assert.equal((await post('chat.poll', { id, token: a.token })).status, 404);
      assert.equal((await (await get('chat.get', { id })).json()).exists, false);

      // Ten new chats per client and hour.
      let limited = null;
      for (let i = 0; i < 12 && !limited; i++) {
        const { opened } = await openChat();
        if (opened.status === 429) limited = opened;
        else assert.equal(opened.status, 201);
      }
      assert.ok(limited, 'expected a 429');
      assert.equal((await limited.json()).error, 'rate-limit');
    });

    test('rate limit for writes', async () => {
      const sealed = await c.sealSecret('x');
      let limited = null;
      for (let i = 0; i < 45 && !limited; i++) {
        const res = await post('secret.create', { blob: sealed.blob, ttl: 3600, pow: await proof() });
        if (res.status === 429) limited = res;
      }
      assert.ok(limited, 'expected a 429');
      assert.ok(Number(limited.headers.get('retry-after')) > 0);
      assert.equal((await get('info')).status, 200);
    });
  });
}
