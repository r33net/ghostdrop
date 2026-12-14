<?php
// ghostdrop API. One entry point, the action is chosen with ?a=...
//
//   GET  info              limits and expiry options
//   GET  challenge         proof-of-work challenge for the next write
//   POST secret.create     store an encrypted secret            (send mode)
//   GET  secret.status     does the secret still exist? does not consume it
//   POST secret.take       return the secret and delete it
//   POST secret.receipt    has the secret been fetched? for the sender
//   POST request.create    store a public key                   (request mode)
//   GET  request.get       does the request exist, its public key, was it answered
//   POST request.answer    store the encrypted answer, works once
//   POST request.collect   return the answer and delete request and answer
//   POST request.cancel    withdraw a request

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
$writes = ['secret.create', 'request.create', 'request.answer'];
// 'info' is static and as cheap as a file, and health checks poll it.
if ($action !== 'info') {
    gd_rate_limit(in_array($action, $writes, true) ? 'write' : 'read');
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
        if (!gd_put('secrets', $id, ['exp' => $expires, 'blob' => $blob])) {
            gd_fail(500, 'storage');
        }
        if ($receiptHash !== null) {
            // The receipt outlives the secret so the sender can still look it up.
            gd_put('receipts', $id, [
                'exp' => $expires + 86400 * (int) $config['receipt_days'],
                'th' => $receiptHash,
                'secret_exp' => $expires,
                'read' => null,
                'revoked' => null,
            ]);
        }
        gd_send(201, ['id' => $id, 'expires' => $expires]);

    case 'secret.status':
        gd_send(200, ['exists' => gd_peek('secrets', gd_id($data)) !== null]);

    case 'secret.take':
        $id = gd_id($data);
        $record = gd_take('secrets', $id);
        if ($record === null) {
            gd_fail(404, 'gone');
        }
        $receipt = gd_peek('receipts', $id);
        if ($receipt !== null && $receipt['read'] === null) {
            gd_replace('receipts', $id, ['read' => time()] + $receipt);
        }
        gd_send(200, ['blob' => $record['blob']]);

    case 'secret.receipt':
        $id = gd_id($data);
        $token = gd_b64u_decode(gd_string($data, 'token'));
        $receipt = gd_peek('receipts', $id);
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
        if (gd_peek('secrets', $id) !== null) {
            gd_send(200, ['status' => 'waiting', 'expires' => $receipt['secret_exp']]);
        }
        gd_send(200, ['status' => 'expired', 'expired_at' => $receipt['secret_exp']]);

    case 'secret.revoke':
        // The sender deletes an unread secret. The receipt token is the proof.
        $id = gd_id($data);
        $token = gd_b64u_decode(gd_string($data, 'token'));
        $receipt = gd_peek('receipts', $id);
        if ($receipt === null) {
            gd_fail(404, 'gone');
        }
        if ($token === null || !hash_equals($receipt['th'], gd_b64u(hash('sha256', $token, true)))) {
            gd_fail(403, 'token');
        }
        if (($receipt['revoked'] ?? null) !== null) {
            gd_send(200, ['status' => 'revoked', 'revoked_at' => $receipt['revoked']]);
        }
        // gd_take is atomic: of a fetch and a revoke at the same moment one wins.
        if (gd_take('secrets', $id) === null) {
            $receipt = gd_peek('receipts', $id) ?? $receipt;
            if ($receipt['read'] !== null) {
                gd_send(200, ['status' => 'read', 'read_at' => $receipt['read']]);
            }
            gd_send(200, ['status' => 'expired', 'expired_at' => $receipt['secret_exp']]);
        }
        $now = time();
        gd_replace('receipts', $id, ['revoked' => $now] + $receipt);
        gd_send(200, ['status' => 'revoked', 'revoked_at' => $now]);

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
        if (!gd_put('requests', $id, ['exp' => $expires, 'pk' => $publicKey, 'th' => $tokenHash])) {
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
        $request = gd_peek('requests', $id);
        if ($request === null) {
            gd_fail(404, 'gone');
        }
        gd_pow_verify($data);
        if (!gd_put('answers', $id, ['exp' => $request['exp'], 'blob' => $blob])) {
            gd_fail(409, 'answered');
        }
        gd_send(201, ['ok' => true]);

    case 'request.collect':
    case 'request.cancel':
        $id = gd_id($data);
        $token = gd_b64u_decode(gd_string($data, 'token'));
        $request = gd_peek('requests', $id);
        if ($request === null) {
            gd_fail(404, 'gone');
        }
        if ($token === null || !hash_equals($request['th'], gd_b64u(hash('sha256', $token, true)))) {
            gd_fail(403, 'token');
        }
        if ($action === 'request.cancel') {
            gd_delete('answers', $id);
            gd_delete('requests', $id);
            gd_send(200, ['ok' => true]);
        }
        $answer = gd_take('answers', $id);
        if ($answer === null) {
            gd_send(200, ['status' => 'pending', 'expires' => $request['exp']]);
        }
        gd_delete('requests', $id);
        gd_send(200, ['status' => 'answered', 'blob' => $answer['blob']]);
}
