<?php
// ghostdrop API. One entry point, the action is chosen with ?a=...
//
//   GET  info              limits and expiry options
//   GET  challenge         proof-of-work challenge for the next write
//   POST secret.create     store an encrypted secret            (send mode)
//   GET  secret.status     does the secret still exist? does not consume it
//   POST secret.take       return the secret and delete it
//   POST secret.receipt    has the secret been fetched? for the sender
//   POST secret.revoke     delete an unread secret early        (for the sender)
//   POST request.create    store a public key                   (request mode)
//   GET  request.get       does the request exist, its public key, was it answered
//   POST request.answer    store the encrypted answer, works once
//   POST request.collect   return the answer and delete request and answer
//   POST request.cancel    withdraw a request
//   POST chat.open         start a chat: public key, commitment  (chat)
//   GET  chat.get          public key and commitment for the second person
//   POST chat.join         second person: KEM ciphertext and nonce, works once
//   POST chat.poll         state, peer values and waiting messages
//   POST chat.reveal       first person: the nonce behind the commitment
//   POST chat.send         one encrypted message
//   POST chat.end          end the chat and delete everything

declare(strict_types=1);

require __DIR__ . '/lib.php';

gd_headers();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$action = is_string($_GET['a'] ?? null) ? $_GET['a'] : '';
$routes = [
    'info' => 'GET',
    'challenge' => 'GET',
    'secret.create' => 'POST',
    'secret.status' => 'GET',
    'secret.take' => 'POST',
    'secret.receipt' => 'POST',
    'secret.revoke' => 'POST',
    'request.create' => 'POST',
    'request.get' => 'GET',
    'request.answer' => 'POST',
    'request.collect' => 'POST',
    'request.cancel' => 'POST',
    'chat.open' => 'POST',
    'chat.get' => 'GET',
    'chat.join' => 'POST',
    'chat.poll' => 'POST',
    'chat.reveal' => 'POST',
    'chat.send' => 'POST',
    'chat.end' => 'POST',
];
if (!isset($routes[$action])) {
    gd_fail(404, 'unknown-action');
}
if ($routes[$action] !== $method) {
    header('Allow: ' . $routes[$action] . ', OPTIONS');
    gd_fail(405, 'method');
}

if (random_int(1, 100) === 1) {
    gd_sweep();
}

$config = gd_config();
$writes = ['secret.create', 'request.create', 'request.answer', 'chat.open', 'chat.join'];
// 'info' is static and as cheap as a file, and health checks poll it. A chat
// polls every second; those calls need the chat token instead.
$unlimited = ['info', 'chat.poll', 'chat.reveal', 'chat.send', 'chat.end'];
if (!in_array($action, $unlimited, true)) {
    gd_rate_limit(in_array($action, $writes, true) ? 'write' : 'read');
}
if ($action === 'chat.open') {
    // Few chats per client keep the server from turning into a relay.
    gd_rate_limit('chat');
}

$data = $method === 'POST' ? gd_body() : $_GET;

switch ($action) {
    case 'info':
        gd_send(200, [
            'version' => 1,
            'ttl_options' => $config['ttl_options'],
            'max_text_bytes' => $config['max_text_bytes'],
            'max_secret_blob' => $config['max_secret_blob'],
            'max_answer_blob' => $config['max_answer_blob'],
            'chat' => true,
        ]);

    case 'challenge':
        gd_send(200, gd_pow_challenge());

    case 'secret.create':
        $blob = gd_blob($data, GD_SECRET_BLOB_MIN, $config['max_secret_blob']);
        $ttl = gd_ttl($data);
        $receiptHash = $data['receipt_hash'] ?? null;
        if ($receiptHash !== null && (!is_string($receiptHash) || strlen((string) gd_b64u_decode($receiptHash)) !== 32)) {
            gd_fail(400, 'bad-receipt_hash');
        }
        gd_pow_verify($data);
        $id = gd_new_id();
        $expires = time() + $ttl;
        gd_locked($id, function () use ($id, $expires, $blob, $receiptHash, $config) {
            // With a receipt both records appear, or neither: the receipt first,
            // so the secret is never readable without it.
            if ($receiptHash !== null && gd_put('receipts', $id, [
                // The receipt outlives the secret so the sender can still look it up.
                'exp' => $expires + 86400 * (int) $config['receipt_days'],
                'th' => $receiptHash,
                'secret_exp' => $expires,
                'read' => null,
                'revoked' => null,
            ]) !== 'ok') {
                gd_fail(500, 'storage');
            }
            if (gd_put('secrets', $id, ['exp' => $expires, 'blob' => $blob]) !== 'ok') {
                if ($receiptHash !== null) {
                    gd_delete('receipts', $id);
                }
                gd_fail(500, 'storage');
            }
        });
        gd_send(201, ['id' => $id, 'expires' => $expires]);

    case 'secret.status':
        gd_send(200, ['exists' => gd_peek('secrets', gd_id($data)) !== null]);

    case 'secret.take':
        $id = gd_id($data);
        // Under the lock the receipt and the secret change together: the
        // receipt says "read" exactly when the secret has left the server.
        $blob = gd_locked($id, function () use ($id) {
            $record = gd_peek('secrets', $id);
            if ($record === null) {
                gd_fail(404, 'gone');
            }
            $receipt = gd_peek('receipts', $id);
            // A revoke that was interrupted after marking the receipt but
            // before deleting the secret leaves the secret readable: finish the
            // deletion here instead of handing it out.
            if ($receipt !== null && ($receipt['revoked'] ?? null) !== null) {
                gd_delete('secrets', $id);
                gd_fail(404, 'gone');
            }
            $marked = false;
            if ($receipt !== null && $receipt['read'] === null) {
                if (!gd_replace('receipts', $id, ['read' => time()] + $receipt)) {
                    gd_fail(500, 'storage');
                }
                $marked = true;
            }
            gd_test_point('take.marked');
            if (!gd_delete('secrets', $id)) {
                // The secret stays readable, so the receipt must not say "read".
                if ($marked) {
                    gd_replace('receipts', $id, $receipt);
                }
                gd_fail(500, 'storage');
            }
            return $record['blob'];
        });
        gd_send(200, ['blob' => $blob]);

    case 'secret.receipt':
        $id = gd_id($data);
        $token = gd_b64u_decode(gd_string($data, 'token'));
        [$receipt, $waiting, $present] = gd_locked($id, fn () => [
            gd_peek('receipts', $id), gd_peek('secrets', $id) !== null, file_exists(gd_path('secrets', $id)),
        ]);
        if ($receipt === null) {
            gd_send(200, ['status' => 'gone']);
        }
        if ($token === null || !hash_equals($receipt['th'], gd_b64u(hash('sha256', $token, true)))) {
            gd_fail(403, 'token');
        }
        if (($receipt['revoked'] ?? null) !== null) {
            gd_send(200, ['status' => 'revoked', 'revoked_at' => $receipt['revoked']]);
        }
        if ($receipt['read'] !== null) {
            gd_send(200, ['status' => 'read', 'read_at' => $receipt['read']]);
        }
        if ($waiting) {
            gd_send(200, ['status' => 'waiting', 'expires' => $receipt['secret_exp']]);
        }
        if (!$present && $receipt['secret_exp'] >= time()) {
            // Gone before its time without a recorded fetch or revoke: lost on
            // the server. Not a final answer; the sender should ask again.
            gd_send(200, ['status' => 'unknown']);
        }
        gd_send(200, ['status' => 'expired', 'expired_at' => $receipt['secret_exp']]);

    case 'secret.revoke':
        // The sender deletes an unread secret. The receipt token is the proof.
        $id = gd_id($data);
        $token = gd_b64u_decode(gd_string($data, 'token'));
        $reply = gd_locked($id, function () use ($id, $token) {
            $receipt = gd_peek('receipts', $id);
            if ($receipt === null) {
                gd_fail(404, 'gone');
            }
            if ($token === null || !hash_equals($receipt['th'], gd_b64u(hash('sha256', $token, true)))) {
                gd_fail(403, 'token');
            }
            if (($receipt['revoked'] ?? null) !== null) {
                // Make sure a secret left behind by an interrupted revoke is gone.
                gd_delete('secrets', $id);
                return ['status' => 'revoked', 'revoked_at' => $receipt['revoked']];
            }
            if ($receipt['read'] !== null) {
                return ['status' => 'read', 'read_at' => $receipt['read']];
            }
            if (gd_peek('secrets', $id) === null) {
                return !file_exists(gd_path('secrets', $id)) && $receipt['secret_exp'] >= time()
                    ? ['status' => 'unknown']
                    : ['status' => 'expired', 'expired_at' => $receipt['secret_exp']];
            }
            $now = time();
            if (!gd_replace('receipts', $id, ['revoked' => $now] + $receipt)) {
                gd_fail(500, 'storage');
            }
            if (!gd_delete('secrets', $id)) {
                gd_replace('receipts', $id, $receipt);
                gd_fail(500, 'storage');
            }
            return ['status' => 'revoked', 'revoked_at' => $now];
        });
        gd_send(200, $reply);

    case 'request.create':
        $publicKey = gd_string($data, 'public_key');
        $tokenHash = gd_string($data, 'token_hash');
        if (strlen((string) gd_b64u_decode($publicKey)) !== GD_PUBLIC_KEY_BYTES) {
            gd_fail(400, 'bad-public_key');
        }
        if (strlen((string) gd_b64u_decode($tokenHash)) !== 32) {
            gd_fail(400, 'bad-token_hash');
        }
        $ttl = gd_ttl($data);
        gd_pow_verify($data);
        $id = gd_new_id();
        $expires = time() + $ttl;
        if (gd_locked($id, fn () => gd_put('requests', $id, ['exp' => $expires, 'pk' => $publicKey, 'th' => $tokenHash])) !== 'ok') {
            gd_fail(500, 'storage');
        }
        gd_send(201, ['id' => $id, 'expires' => $expires]);

    case 'request.get':
        $id = gd_id($data);
        $request = gd_peek('requests', $id);
        if ($request === null) {
            gd_send(200, ['exists' => false]);
        }
        gd_send(200, [
            'exists' => true,
            'public_key' => $request['pk'],
            'answered' => gd_peek('answers', $id) !== null,
            'expires' => $request['exp'],
        ]);

    case 'request.answer':
        $id = gd_id($data);
        $blob = gd_blob($data, GD_ANSWER_BLOB_MIN, $config['max_answer_blob']);
        if (gd_peek('requests', $id) === null) {
            gd_fail(404, 'gone');
        }
        gd_pow_verify($data);
        gd_test_point('answer.checked');
        // Check again under the lock: a cancel or collect in between wins.
        $result = gd_locked($id, function () use ($id, $blob) {
            $request = gd_peek('requests', $id);
            if ($request === null) {
                return 'gone';
            }
            return gd_put('answers', $id, ['exp' => $request['exp'], 'blob' => $blob]);
        });
        match ($result) {
            'ok' => gd_send(201, ['ok' => true]),
            'gone' => gd_fail(404, 'gone'),
            'exists' => gd_fail(409, 'answered'),
            default => gd_fail(500, 'storage'),
        };

    case 'request.collect':
    case 'request.cancel':
        $id = gd_id($data);
        $token = gd_b64u_decode(gd_string($data, 'token'));
        $reply = gd_locked($id, function () use ($id, $token, $action) {
            $request = gd_peek('requests', $id);
            if ($request === null) {
                gd_fail(404, 'gone');
            }
            if ($token === null || !hash_equals($request['th'], gd_b64u(hash('sha256', $token, true)))) {
                gd_fail(403, 'token');
            }
            if ($action === 'request.cancel') {
                // The request first: once it is gone no answer can arrive. A
                // leftover answer can no longer be collected; cleanup removes it.
                if (!gd_delete('requests', $id)) {
                    gd_fail(500, 'storage');
                }
                gd_delete('answers', $id);
                return ['ok' => true];
            }
            $answer = gd_peek('answers', $id);
            if ($answer === null) {
                return ['status' => 'pending', 'expires' => $request['exp']];
            }
            gd_test_point('collect.read');
            if (!gd_delete('requests', $id)) {
                gd_fail(500, 'storage');
            }
            gd_delete('answers', $id);
            return ['status' => 'answered', 'blob' => $answer['blob']];
        });
        gd_send(200, $reply);

    case 'chat.open':
        $publicKey = gd_b64u_field($data, 'public_key', GD_PUBLIC_KEY_BYTES);
        $commit = gd_b64u_field($data, 'commit', 32);
        $tokenHash = gd_b64u_field($data, 'token_hash', 32);
        gd_pow_verify($data);
        $id = gd_new_id();
        $now = time();
        $chat = [
            'exp' => $now + GD_CHAT_LIFE,
            'join_exp' => $now + GD_CHAT_JOIN,
            'pk' => $publicKey,
            'commit' => $commit,
            'tha' => $tokenHash,
            'thb' => null,
            'ct' => null,
            'nb' => null,
            'na' => null,
            'seen' => ['a' => $now, 'b' => 0],
            'sent' => ['a' => 0, 'b' => 0],
            'queue' => ['a' => [], 'b' => []],
            'last' => $now,
            'bytes' => 0,
            'rate' => ['a' => [0, 0], 'b' => [0, 0]],
        ];
        if (gd_locked($id, fn () => gd_put('chats', $id, $chat)) !== 'ok') {
            gd_fail(500, 'storage');
        }
        gd_send(201, ['id' => $id, 'join_until' => $now + GD_CHAT_JOIN]);

    case 'chat.get':
        $chat = gd_peek('chats', gd_id($data));
        if ($chat === null || !gd_chat_alive($chat, time())) {
            gd_send(200, ['exists' => false]);
        }
        gd_send(200, [
            'exists' => true,
            'joined' => $chat['thb'] !== null,
            'public_key' => $chat['pk'],
            'commit' => $chat['commit'],
        ]);

    case 'chat.join':
        $id = gd_id($data);
        $cipherText = gd_b64u_field($data, 'ciphertext', GD_KEM_CIPHERTEXT_BYTES);
        $nonce = gd_b64u_field($data, 'nonce', 32);
        $tokenHash = gd_b64u_field($data, 'token_hash', 32);
        gd_pow_verify($data);
        gd_chat_update($id, function (array $chat, int $now) use ($cipherText, $nonce, $tokenHash) {
            if ($chat['thb'] !== null) {
                gd_fail(409, 'joined');
            }
            $chat['thb'] = $tokenHash;
            $chat['ct'] = $cipherText;
            $chat['nb'] = $nonce;
            $chat['seen']['b'] = $now;
            $chat['last'] = $now;
            return [null, $chat];
        });
        gd_send(201, ['ok' => true]);

    case 'chat.poll':
        $id = gd_id($data);
        $ack = $data['ack'] ?? 0;
        // Accept 1.0 like the Worker (Number.isInteger), not only 1.
        if (is_float($ack) && $ack === floor($ack) && abs($ack) < 2 ** 53) {
            $ack = (int) $ack;
        }
        if (!is_int($ack) || $ack < 0) {
            gd_fail(400, 'bad-ack');
        }
        $reply = gd_chat_update($id, function (array $chat, int $now) use ($data, $ack) {
            $side = gd_chat_side($chat, $data);
            $peer = $side === 'a' ? 'b' : 'a';
            $changed = $now - $chat['seen'][$side] >= 5;
            $chat['seen'][$side] = $now;
            // Messages up to $ack have arrived; drop them.
            $before = count($chat['queue'][$peer]);
            $chat['queue'][$peer] = array_values(array_filter($chat['queue'][$peer], fn ($m) => $m['seq'] > $ack));
            $changed = $changed || count($chat['queue'][$peer]) !== $before;
            // Polls are free of the per-client limit, so cap them per side and
            // minute: unacknowledged messages must not be re-served without end,
            // which would turn the chat into a relay for outgoing traffic.
            $minute = intdiv($now, 60);
            [$window, $count] = $chat['poll'][$side] ?? [0, 0];
            $count = $window === $minute ? $count + 1 : 1;
            $chat['poll'][$side] = [$minute, $count];
            if ($count > GD_CHAT_POLL_RATE) {
                header('Retry-After: ' . (60 - $now % 60));
                return [['_slow' => true], $chat];
            }
            $reply = ['status' => $chat['thb'] === null ? 'waiting' : 'joined', 'messages' => $chat['queue'][$peer]];
            if ($side === 'a' && $chat['thb'] !== null) {
                $reply['ciphertext'] = $chat['ct'];
                $reply['nonce'] = $chat['nb'];
            }
            if ($side === 'b' && $chat['na'] !== null) {
                $reply['nonce'] = $chat['na'];
            }
            if ($chat['thb'] !== null) {
                $reply['quiet_left'] = $chat['last'] + GD_CHAT_QUIET - $now;
            }
            return [$reply, $chat];
        });
        if (isset($reply['_slow'])) {
            gd_fail(429, 'slow-down');
        }
        gd_send(200, $reply);

    case 'chat.reveal':
        $id = gd_id($data);
        $nonce = gd_b64u_field($data, 'nonce', 32);
        gd_chat_update($id, function (array $chat, int $now) use ($data, $nonce) {
            if (gd_chat_side($chat, $data) !== 'a' || $chat['thb'] === null) {
                gd_fail(409, 'state');
            }
            if ($chat['na'] !== null) {
                return [null, false];
            }
            if (!hash_equals($chat['commit'], gd_b64u(hash('sha256', (string) gd_b64u_decode($nonce), true)))) {
                gd_fail(400, 'bad-nonce');
            }
            $chat['na'] = $nonce;
            $chat['last'] = $now;
            return [null, $chat];
        });
        gd_send(200, ['ok' => true]);

    case 'chat.send':
        $id = gd_id($data);
        $seq = $data['seq'] ?? null;
        if (is_float($seq) && $seq === floor($seq) && abs($seq) < 2 ** 53) {
            $seq = (int) $seq;
        }
        if (!is_int($seq) || $seq < 1) {
            gd_fail(400, 'bad-seq');
        }
        $blob = gd_blob($data, GD_CHAT_BLOB_MIN, GD_CHAT_BLOB_MAX);
        $stored = gd_chat_update($id, function (array $chat, int $now) use ($data, $seq, $blob) {
            $side = gd_chat_side($chat, $data);
            if ($chat['na'] === null) {
                gd_fail(409, 'state');
            }
            if ($seq === $chat['sent'][$side]) {
                // The same message again, after a lost reply: it is stored already.
                return [false, false];
            }
            if ($seq !== $chat['sent'][$side] + 1) {
                gd_fail(409, 'seq');
            }
            if (count($chat['queue'][$side]) >= GD_CHAT_QUEUE) {
                gd_fail(429, 'queue-full');
            }
            $minute = intdiv($now, 60);
            [$window, $count] = $chat['rate'][$side] ?? [0, 0];
            $count = $window === $minute ? $count + 1 : 1;
            if ($count > GD_CHAT_RATE) {
                header('Retry-After: ' . (60 - $now % 60));
                gd_fail(429, 'slow-down');
            }
            if (($chat['bytes'] ?? 0) + strlen($blob) > GD_CHAT_BYTES) {
                gd_fail(409, 'chat-full');
            }
            $chat['rate'][$side] = [$minute, $count];
            $chat['bytes'] = ($chat['bytes'] ?? 0) + strlen($blob);
            $chat['last'] = $now;
            $chat['queue'][$side][] = ['seq' => $seq, 'blob' => $blob];
            $chat['sent'][$side] = $seq;
            $chat['seen'][$side] = $now;
            return [true, $chat];
        });
        gd_send($stored ? 201 : 200, ['ok' => true]);

    case 'chat.end':
        gd_chat_update(gd_id($data), function (array $chat, int $now) use ($data) {
            gd_chat_side($chat, $data);
            return [null, null];
        });
        gd_send(200, ['ok' => true]);
}
