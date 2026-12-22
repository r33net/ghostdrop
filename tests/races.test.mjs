// Requests that hit the same id at the same moment (GD-04, GD-05, GD-07).
// Runs against every backend with proof of work and rate limits off, so the
// calls really overlap.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../public/js/crypto.js';
import { backends } from './backends.mjs';

for (const backend of backends) {
  describe(`races on ${backend.name}`, { skip: !backend.available }, () => {
    const post = async (a, body) => {
      const res = await fetch(`${backend.base}?a=${a}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      return { status: res.status, body: await res.json() };
    };
    const get = async (a, params) => (await fetch(`${backend.base}?${new URLSearchParams({ a, ...params })}`)).json();
    const newRequest = async () => {
      const req = c.newRequest();
      const { body } = await post('request.create', { public_key: req.publicKey, token_hash: req.tokenHash, ttl: 3600 });
      return { ...req, id: body.id };
    };
    const answerBlob = (req) => c.sealAnswer('antwort', req.publicKey, req.fingerprint);

    before(() => backend.start({ powBits: 0, rateWrite: 0 }));
    after(() => backend.stop());

    test('GD-04: records written while the cleanup runs stay readable', async () => {
      let sweeping = true;
      const sweeps = (async () => {
        while (sweeping) {
          await backend.cleanup();
          // Let the writes run between two sweeps (the PHP cleanup is synchronous).
          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      })();
      const sealed = await c.sealSecret('bleibt');
      const ids = [];
      for (let round = 0; round < 15; round++) {
        const batch = await Promise.all(Array.from({ length: 10 }, () =>
          post('secret.create', { blob: sealed.blob, ttl: 3600 })));
        for (const { status, body } of batch) {
          assert.equal(status, 201);
          ids.push(body.id);
        }
      }
      sweeping = false;
      await sweeps;
      const missing = [];
      for (const id of ids) if (!(await get('secret.status', { id })).exists) missing.push(id);
      assert.deepEqual(missing, [], `${missing.length} of ${ids.length} secrets lost`);
    });

    test('GD-05: an answer racing a cancel never survives it', async () => {
      for (let round = 0; round < 20; round++) {
        const req = await newRequest();
        const blob = await answerBlob(req);
        const [answer, cancel] = await Promise.all([
          post('request.answer', { id: req.id, blob }),
          post('request.cancel', { id: req.id, token: req.token }),
        ]);
        assert.equal(cancel.status, 200);
        assert.ok([201, 404].includes(answer.status), `answer: ${answer.status}`);
        assert.equal(await backend.stored('answers', req.id), null, 'answer left behind after cancel');
        assert.equal(await backend.stored('requests', req.id), null);
      }
    });

    test('GD-05: a second answer during collect is refused', async () => {
      for (let round = 0; round < 20; round++) {
        const req = await newRequest();
        assert.equal((await post('request.answer', { id: req.id, blob: await answerBlob(req) })).status, 201);
        const second = await answerBlob(req);
        const [collected, again] = await Promise.all([
          post('request.collect', { id: req.id, token: req.token }),
          post('request.answer', { id: req.id, blob: second }),
        ]);
        assert.equal(collected.body.status, 'answered');
        assert.equal(await c.openAnswer(collected.body.blob, req.secretKey), 'antwort');
        assert.ok([404, 409].includes(again.status), `second answer: ${again.status}`);
        assert.equal(await backend.stored('answers', req.id), null, 'second answer stored for a collected request');
      }
    });

    test('GD-07: fetch, receipt and revoke at once stay consistent', async () => {
      const sealed = await c.sealSecret('quittung');
      for (let round = 0; round < 20; round++) {
        const receipt = c.newReceipt();
        const { body } = await post('secret.create', { blob: sealed.blob, ttl: 3600, receipt_hash: receipt.tokenHash });
        const id = body.id;
        const [take, revoke, status] = await Promise.all([
          post('secret.take', { id }),
          post('secret.revoke', { id, token: receipt.token }),
          post('secret.receipt', { id, token: receipt.token }),
        ]);
        // Exactly one of fetch and revoke wins, and the receipt says which.
        const final = (await post('secret.receipt', { id, token: receipt.token })).body.status;
        if (take.status === 200) {
          assert.equal(revoke.body.status, 'read');
          assert.equal(final, 'read');
        } else {
          assert.equal(take.status, 404);
          assert.equal(revoke.body.status, 'revoked');
          assert.equal(final, 'revoked');
        }
        // A status read in the middle never reports the secret as expired.
        assert.ok(['waiting', 'read', 'revoked'].includes(status.body.status), `receipt in between: ${status.body.status}`);
      }
    });

    // The tests below stop one request at a fixed point on the server and run
    // another one in the gap. Only the PHP backend has these pause points; on
    // D1 the same steps run in one transaction (db.batch) and cannot interleave.
    const paused = { skip: !backend.pause && 'needs pause points (PHP backend)' };
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    test('GD-04: the cleanup does not remove a record that is being written', paused, async () => {
      const sealed = await c.sealSecret('halb geschrieben');
      backend.pause('put.written', 800);
      const creating = post('secret.create', { blob: sealed.blob, ttl: 3600 });
      await sleep(300);
      await backend.cleanup();
      const { status, body } = await creating;
      assert.equal(status, 201);
      assert.equal((await get('secret.status', { id: body.id })).exists, true);
      assert.equal((await post('secret.take', { id: body.id })).status, 200);
    });

    test('GD-05: a cancel between the check and the store wins', paused, async () => {
      const req = await newRequest();
      const blob = await answerBlob(req);
      backend.pause('answer.checked', 600);
      const answering = post('request.answer', { id: req.id, blob });
      await sleep(200);
      assert.equal((await post('request.cancel', { id: req.id, token: req.token })).status, 200);
      const answer = await answering;
      assert.equal(answer.status, 404);
      assert.equal(await backend.stored('answers', req.id), null);
    });

    test('GD-05: an answer arriving during collect is refused', paused, async () => {
      const req = await newRequest();
      assert.equal((await post('request.answer', { id: req.id, blob: await answerBlob(req) })).status, 201);
      backend.pause('collect.read', 600);
      const collecting = post('request.collect', { id: req.id, token: req.token });
      await sleep(200);
      const again = await post('request.answer', { id: req.id, blob: await answerBlob(req) });
      const collected = await collecting;
      assert.equal(collected.body.status, 'answered');
      assert.equal(again.status, 404);
      assert.equal(await backend.stored('answers', req.id), null);
    });

    test('GD-07: a receipt read during a fetch never says expired', paused, async () => {
      const sealed = await c.sealSecret('quittung');
      const receipt = c.newReceipt();
      const { body } = await post('secret.create', { blob: sealed.blob, ttl: 3600, receipt_hash: receipt.tokenHash });
      backend.pause('take.marked', 600);
      const taking = post('secret.take', { id: body.id });
      await sleep(200);
      const [status, revoke] = await Promise.all([
        post('secret.receipt', { id: body.id, token: receipt.token }),
        post('secret.revoke', { id: body.id, token: receipt.token }),
      ]);
      assert.equal((await taking).status, 200);
      assert.equal(status.body.status, 'read');
      assert.equal(revoke.body.status, 'read');
    });
  });
}

