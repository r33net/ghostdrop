<?php
// ghostdrop API helpers. The server stores opaque blobs with an expiry time
// and hands each one out exactly once. It never sees keys or plaintext and
// writes no logs.

declare(strict_types=1);

const GD_ID_RE = '/^[A-Za-z0-9_-]{22}$/';
const GD_B64U_RE = '/^[A-Za-z0-9_-]+$/';
const GD_PUBLIC_KEY_BYTES = 1216;      // X-Wing public key
const GD_SECRET_BLOB_MIN = 380;        // base64url characters
const GD_ANSWER_BLOB_MIN = 1870;
const GD_POW_MAX_AGE = 300;            // seconds a challenge stays valid
const GD_KEM_CIPHERTEXT_BYTES = 1120;  // X-Wing ciphertext
const GD_CHAT_BLOB_MIN = 386;          // base64url characters
const GD_CHAT_BLOB_MAX = 5900;         // message of 4096 bytes plus overhead
const GD_CHAT_JOIN = 900;              // seconds the second person has to join
const GD_CHAT_IDLE = 120;              // a side that does not poll for this long ends the chat
const GD_CHAT_LIFE = 14400;            // a chat ends after four hours at the latest
const GD_CHAT_QUEUE = 100;             // undelivered messages per side
const GD_CHAT_QUIET = 600;             // ten minutes without a message end the chat
const GD_CHAT_RATE = 30;               // messages per side and minute
const GD_CHAT_BYTES = 2000000;         // base64url characters per chat, both sides together

function gd_config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }
    $defaults = [
        'data_dir' => __DIR__ . '/data',
        'allowed_origins' => [],
        'ttl_options' => [3600, 86400, 604800],
        'max_text_bytes' => 65536,
        'pow_bits' => 16,
        'rate_limits' => ['write' => 30, 'read' => 300, 'chat' => 10],
        'ip_header' => null,
        'receipt_days' => 7,
    ];
    $file = getenv('GHOSTDROP_CONFIG') ?: __DIR__ . '/config.php';
    $custom = is_file($file) ? require $file : [];
    $config = array_merge($defaults, is_array($custom) ? $custom : []);
    // A config.php from before the chat names only write and read.
    $config['rate_limits'] = (array) $config['rate_limits'] + $defaults['rate_limits'];
    // Blob limits follow from max_text_bytes unless config.php sets them.
    $limits = gd_blob_limits((int) $config['max_text_bytes']);
    $config['max_secret_blob'] = (int) ($config['max_secret_blob'] ?? $limits['secret']);
    $config['max_answer_blob'] = (int) ($config['max_answer_blob'] ?? $limits['answer']);
    return $config;
}

/**
 * Blob sizes in base64url characters for texts up to $maxText bytes. Same
 * formula as blobLimits() in public/js/crypto.js: padding to 256 bytes,
 * header with salt or X-Wing ciphertext (1120 bytes), IV, GCM tag.
 */
function gd_blob_limits(int $maxText): array
{
    $padded = (int) ceil((4 + $maxText) / 256) * 256;
    $chars = static fn (int $bytes): int => (int) ceil($bytes * 4 / 3);
    return ['secret' => $chars(2 + 16 + 12 + $padded + 16), 'answer' => $chars(2 + 1120 + 12 + $padded + 16)];
}

function gd_dir(string $name): string
{
    $dir = rtrim(gd_config()['data_dir'], '/') . '/' . $name;
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    return $dir;
}

function gd_b64u(string $bytes): string
{
    return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
}

function gd_b64u_decode(string $text): ?string
{
    if (!preg_match(GD_B64U_RE, $text)) {
        return null;
    }
    $bytes = base64_decode(strtr($text, '-_', '+/'), true);
    return $bytes === false ? null : $bytes;
}

function gd_new_id(): string
{
    return gd_b64u(random_bytes(16));
}

// --------------------------------------------------------------- responses

function gd_send(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

function gd_fail(int $status, string $error): never
{
    gd_send($status, ['error' => $error]);
}

function gd_headers(): void
{
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
    header('X-Robots-Tag: noindex');
    header('X-Frame-Options: DENY');

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && in_array($origin, gd_config()['allowed_origins'], true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type');
        header('Access-Control-Max-Age: 86400');
        header('Vary: Origin');
    }
}

function gd_body(): array
{
    $config = gd_config();
    // Room for the other JSON fields next to the largest blob.
    $limit = max($config['max_secret_blob'], $config['max_answer_blob'], GD_CHAT_BLOB_MAX) + 4096;
    $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($raw !== false && strlen($raw) > $limit) {
        gd_fail(400, 'bad-json');
    }
    $data = json_decode($raw === false ? '' : $raw, true, 4);
    if (!is_array($data)) {
        gd_fail(400, 'bad-json');
    }
    return $data;
}

function gd_string(array $data, string $key): string
{
    $value = $data[$key] ?? null;
    if (!is_string($value) || $value === '') {
        gd_fail(400, 'bad-' . $key);
    }
    return $value;
}

function gd_id(array $data): string
{
    $id = gd_string($data, 'id');
    if (!preg_match(GD_ID_RE, $id)) {
        gd_fail(400, 'bad-id');
    }
    return $id;
}

function gd_blob(array $data, int $min, int $max): string
{
    $blob = gd_string($data, 'blob');
    if (strlen($blob) < $min || strlen($blob) > $max || !preg_match(GD_B64U_RE, $blob)) {
        gd_fail(400, 'bad-blob');
    }
    return $blob;
}

function gd_ttl(array $data): int
{
    $ttl = $data['ttl'] ?? null;
    if (!is_int($ttl) || !in_array($ttl, gd_config()['ttl_options'], true)) {
        gd_fail(400, 'bad-ttl');
    }
    return $ttl;
}

// ----------------------------------------------------------------- storage

function gd_path(string $kind, string $id): string
{
    return gd_dir($kind) . '/' . $id . '.json';
}

/** Writes a new record. Fails if the file already exists. */
function gd_put(string $kind, string $id, array $record): bool
{
    $handle = @fopen(gd_path($kind, $id), 'x');
    if ($handle === false) {
        return false;
    }
    fwrite($handle, json_encode($record, JSON_UNESCAPED_SLASHES));
    fclose($handle);
    return true;
}

/** Reads a record without removing it. Expired records count as missing. */
function gd_peek(string $kind, string $id): ?array
{
    $raw = @file_get_contents(gd_path($kind, $id));
    $record = $raw === false ? null : json_decode($raw, true);
    if (!is_array($record) || ($record['exp'] ?? 0) < time()) {
        return null;
    }
    return $record;
}

/**
 * Reads a record and removes it in one step. rename() is atomic, so when two
 * requests race for the same record exactly one of them gets it.
 */
function gd_take(string $kind, string $id): ?array
{
    $path = gd_path($kind, $id);
    $claimed = $path . '.' . bin2hex(random_bytes(8)) . '.taken';
    if (!@rename($path, $claimed)) {
        return null;
    }
    $raw = file_get_contents($claimed);
    @unlink($claimed);
    $record = $raw === false ? null : json_decode($raw, true);
    if (!is_array($record) || ($record['exp'] ?? 0) < time()) {
        return null;
    }
    return $record;
}

/** Overwrites an existing record. */
function gd_replace(string $kind, string $id, array $record): void
{
    @file_put_contents(gd_path($kind, $id), json_encode($record, JSON_UNESCAPED_SLASHES), LOCK_EX);
}

function gd_delete(string $kind, string $id): void
{
    @unlink(gd_path($kind, $id));
}

/** Removes expired records and stale helper files. */
function gd_sweep(): int
{
    $removed = 0;
    $now = time();
    foreach (glob(gd_dir('chats') . '/*.json') ?: [] as $file) {
        $chat = json_decode((string) @file_get_contents($file), true);
        if (!is_array($chat) || !gd_chat_alive($chat, $now)) {
            $removed += (int) @unlink($file);
        }
    }
    foreach (['secrets', 'requests', 'answers', 'receipts'] as $kind) {
        foreach (glob(gd_dir($kind) . '/*') ?: [] as $file) {
            if (str_ends_with($file, '.taken')) {
                if (filemtime($file) < $now - 60) {
                    $removed += (int) @unlink($file);
                }
                continue;
            }
            $record = json_decode((string) @file_get_contents($file), true);
            if (!is_array($record) || ($record['exp'] ?? 0) < $now) {
                $removed += (int) @unlink($file);
            }
        }
    }
    foreach (['pow' => GD_POW_MAX_AGE + 60, 'rate' => 7200] as $kind => $age) {
        foreach (glob(gd_dir($kind) . '/*') ?: [] as $file) {
            if (filemtime($file) < $now - $age) {
                $removed += (int) @unlink($file);
            }
        }
    }
    return $removed;
}

// ------------------------------------------------------- abuse protection

/** Random server key for signing challenges and hashing IP addresses. */
function gd_server_key(): string
{
    $file = gd_dir('') . '/server.key';
    $key = @file_get_contents($file);
    if ($key !== false && strlen($key) === 32) {
        return $key;
    }
    $key = random_bytes(32);
    $handle = @fopen($file, 'x');
    if ($handle === false) {
        // Another request created it in the meantime.
        $existing = @file_get_contents($file);
        if ($existing === false || strlen($existing) !== 32) {
            gd_fail(500, 'storage');
        }
        return $existing;
    }
    fwrite($handle, $key);
    fclose($handle);
    @chmod($file, 0600);
    return $key;
}

function gd_client_ip(): string
{
    $header = gd_config()['ip_header'];
    if (is_string($header) && !empty($_SERVER[$header])) {
        return trim(explode(',', $_SERVER[$header])[0]);
    }
    return $_SERVER['REMOTE_ADDR'] ?? '';
}

/**
 * Counts requests per client and hour. The IP address is only kept as a
 * keyed hash that changes every hour, so the counters cannot be traced back.
 */
function gd_rate_limit(string $class): void
{
    $limit = gd_config()['rate_limits'][$class] ?? 0;
    if ($limit <= 0) {
        return;
    }
    $hour = intdiv(time(), 3600);
    $name = hash_hmac('sha256', $class . '|' . $hour . '|' . gd_client_ip(), gd_server_key());
    $handle = @fopen(gd_dir('rate') . '/' . $name, 'c+');
    if ($handle === false) {
        return;
    }
    flock($handle, LOCK_EX);
    $count = (int) stream_get_contents($handle) + 1;
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, (string) $count);
    flock($handle, LOCK_UN);
    fclose($handle);
    if ($count > $limit) {
        header('Retry-After: ' . (3600 - time() % 3600));
        gd_fail(429, 'rate-limit');
    }
}

function gd_pow_challenge(): array
{
    $bits = (int) gd_config()['pow_bits'];
    $payload = time() . '.' . gd_b64u(random_bytes(12)) . '.' . $bits;
    $mac = gd_b64u(hash_hmac('sha256', $payload, gd_server_key(), true));
    return ['challenge' => $payload . '.' . $mac, 'bits' => $bits];
}

function gd_leading_zero_bits(string $hash): int
{
    $bits = 0;
    foreach (unpack('C*', $hash) as $byte) {
        if ($byte === 0) {
            $bits += 8;
            continue;
        }
        for ($mask = 0x80; ($byte & $mask) === 0; $mask >>= 1) {
            $bits++;
        }
        break;
    }
    return $bits;
}

/** Checks the proof of work of a write request. Each challenge works once. */
function gd_pow_verify(array $data): void
{
    if ((int) gd_config()['pow_bits'] <= 0) {
        return;
    }
    $pow = $data['pow'] ?? null;
    $challenge = is_array($pow) ? ($pow['challenge'] ?? null) : null;
    $nonce = is_array($pow) ? ($pow['nonce'] ?? null) : null;
    if (!is_string($challenge) || !is_string($nonce) || strlen($challenge) > 200 || !preg_match('/^\d{1,20}$/', $nonce)) {
        gd_fail(400, 'bad-pow');
    }
    $parts = explode('.', $challenge);
    if (count($parts) !== 4) {
        gd_fail(400, 'bad-pow');
    }
    [$time, $random, $bits, $mac] = $parts;
    $expected = gd_b64u(hash_hmac('sha256', "$time.$random.$bits", gd_server_key(), true));
    if (!hash_equals($expected, $mac) || !ctype_digit($time) || !ctype_digit($bits)) {
        gd_fail(400, 'bad-pow');
    }
    if ((int) $time < time() - GD_POW_MAX_AGE || (int) $time > time() + 5) {
        gd_fail(400, 'pow-expired');
    }
    if (gd_leading_zero_bits(hash('sha256', $challenge . ':' . $nonce, true)) < (int) $bits) {
        gd_fail(400, 'bad-pow');
    }
    $used = @fopen(gd_dir('pow') . '/' . hash('sha256', $challenge), 'x');
    if ($used === false) {
        gd_fail(400, 'pow-used');
    }
    fclose($used);
}

// ---------------------------------------------------------------- chat

/** Does the chat still run? Ends after the join window, idle or quiet time, or lifetime. */
function gd_chat_alive(array $chat, int $now): bool
{
    if (($chat['exp'] ?? 0) < $now || ($chat['seen']['a'] ?? 0) < $now - GD_CHAT_IDLE) {
        return false;
    }
    if (($chat['thb'] ?? null) === null) {
        return ($chat['join_exp'] ?? 0) >= $now;
    }
    return ($chat['seen']['b'] ?? 0) >= $now - GD_CHAT_IDLE
        && ($chat['last'] ?? 0) >= $now - GD_CHAT_QUIET;
}

/**
 * Opens the chat file with a lock and passes the record to $change. $change
 * returns the new record, null to delete the chat, or false to keep it as
 * is. The lock keeps two requests from writing at the same time.
 */
function gd_chat_update(string $id, callable $change): mixed
{
    $path = gd_path('chats', $id);
    $handle = @fopen($path, 'r+');
    if ($handle === false) {
        gd_fail(404, 'gone');
    }
    flock($handle, LOCK_EX);
    $chat = json_decode((string) stream_get_contents($handle), true);
    $now = time();
    if (!is_array($chat) || !gd_chat_alive($chat, $now)) {
        flock($handle, LOCK_UN);
        fclose($handle);
        @unlink($path);
        gd_fail(404, 'gone');
    }
    try {
        [$result, $chat] = $change($chat, $now);
    } catch (Throwable $error) {
        flock($handle, LOCK_UN);
        fclose($handle);
        throw $error;
    }
    if ($chat === null) {
        @unlink($path);
    } elseif ($chat !== false) {
        ftruncate($handle, 0);
        rewind($handle);
        fwrite($handle, json_encode($chat, JSON_UNESCAPED_SLASHES));
    }
    flock($handle, LOCK_UN);
    fclose($handle);
    return $result;
}

/** Which side the token belongs to: 'a', 'b' or a 403. */
function gd_chat_side(array $chat, array $data): string
{
    $token = gd_b64u_decode(gd_string($data, 'token'));
    $hash = $token === null ? '' : gd_b64u(hash('sha256', $token, true));
    if (hash_equals($chat['tha'], $hash)) {
        return 'a';
    }
    if (($chat['thb'] ?? null) !== null && hash_equals($chat['thb'], $hash)) {
        return 'b';
    }
    gd_fail(403, 'token');
}

function gd_b64u_field(array $data, string $key, int $bytes): string
{
    $value = gd_string($data, $key);
    if (strlen((string) gd_b64u_decode($value)) !== $bytes) {
        gd_fail(400, 'bad-' . $key);
    }
    return $value;
}
