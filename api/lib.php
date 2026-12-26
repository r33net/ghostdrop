<?php
// ghostdrop API helpers. The server stores opaque blobs with an expiry time
// and hands each one out exactly once. It never sees keys or plaintext and
// writes no logs.

declare(strict_types=1);

const GD_ID_RE = '/^[A-Za-z0-9_-]{22}$/D';
const GD_B64U_RE = '/^[A-Za-z0-9_-]+$/D';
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
const GD_CHAT_OUT = 6000000;           // characters handed out per side, repeats included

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

/**
 * Pause point for the tests (tests/races.test.mjs). Only active with
 * 'test_hooks' => true in config.php: the first request that reaches the point
 * named in data/test-pause waits there, so a test can run another request in
 * the gap. Never set test_hooks on a real server.
 */
function gd_test_point(string $name): void
{
    if (empty(gd_config()['test_hooks'])) {
        return;
    }
    $file = gd_dir('') . '/test-pause';
    $raw = @file_get_contents($file);
    if ($raw === false || !preg_match('/^([a-z.]+) (\d+)$/', trim($raw), $match) || $match[1] !== $name || !@unlink($file)) {
        return;
    }
    usleep((int) $match[2] * 1000);
}

function gd_dir(string $name): string
{
    $dir = rtrim(gd_config()['data_dir'], '/') . '/' . $name;
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    return $dir;
}

/** Lists the files in a folder. Uses scandir, so a data_dir with glob
 *  metacharacters like [ ] in its path is handled correctly. */
function gd_scandir(string $dir): array
{
    $files = [];
    foreach (@scandir($dir) ?: [] as $name) {
        if ($name !== '.' && $name !== '..') {
            $files[] = $dir . '/' . $name;
        }
    }
    return $files;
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
    // Reject a non-canonical encoding (wrong length or non-zero padding bits):
    // it decodes but re-encodes to a different string, so a byte comparison of
    // the stored hash would never match it again.
    if ($bytes === false || gd_b64u($bytes) !== $text) {
        return null;
    }
    return $bytes;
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
        header('Access-Control-Expose-Headers: Retry-After');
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

/**
 * Lock for everything that touches one id: create, take, replace, delete and
 * the cleanup. 256 fixed lock files, chosen by a hash of the id, are never
 * deleted, so two requests always lock the same file. Returns a handle for
 * gd_unlock(); with $wait = false it returns null when the lock is taken.
 */
function gd_lock(string $id, bool $wait = true)
{
    $dir = gd_dir('locks');
    $handle = @fopen($dir . '/' . substr(hash('sha256', $id), 0, 2), 'c');
    if ($handle === false) {
        gd_fail(500, 'storage');
    }
    if (!flock($handle, $wait ? LOCK_EX : LOCK_EX | LOCK_NB)) {
        fclose($handle);
        if ($wait) {
            gd_fail(500, 'storage');
        }
        return null;
    }
    return $handle;
}

function gd_unlock($handle): void
{
    flock($handle, LOCK_UN);
    fclose($handle);
}

/** Runs $work under the lock for $id. */
function gd_locked(string $id, callable $work): mixed
{
    $lock = gd_lock($id);
    try {
        return $work();
    } finally {
        gd_unlock($lock);
    }
}

/**
 * Writes the whole record to a temporary file next to its place. Returns the
 * temporary path, or null if not every byte reached the disk.
 */
function gd_write_temp(string $path, array $record): ?string
{
    $json = json_encode($record, JSON_UNESCAPED_SLASHES);
    $temp = $path . '.' . bin2hex(random_bytes(8)) . '.tmp';
    $handle = @fopen($temp, 'x');
    if ($handle === false) {
        return null;
    }
    $written = @fwrite($handle, $json);
    $flushed = @fflush($handle) && @fsync($handle);
    $closed = @fclose($handle);
    if ($written !== strlen($json) || !$flushed || !$closed) {
        @unlink($temp);
        return null;
    }
    return $temp;
}

/**
 * Writes a new record: 'ok', 'exists' if there is one already, or 'error'.
 * The record appears complete or not at all (rename is atomic). The caller
 * holds gd_lock($id), which keeps the existence check and the rename together.
 */
function gd_put(string $kind, string $id, array $record): string
{
    $path = gd_path($kind, $id);
    if (file_exists($path)) {
        return 'exists';
    }
    $temp = gd_write_temp($path, $record);
    if ($temp === null) {
        return 'error';
    }
    gd_test_point('put.written');
    if (!@rename($temp, $path)) {
        @unlink($temp);
        return 'error';
    }
    return 'ok';
}

/** Reads a record without removing it. Expired records count as missing. */
function gd_peek(string $kind, string $id): ?array
{
    $path = gd_path($kind, $id);
    $raw = @file_get_contents($path);
    clearstatcache(true, $path);
    if ($raw === false && file_exists($path)) {
        // There, but not readable (wrong owner after a restore). "gone" would
        // tell the recipient that somebody else has fetched it.
        gd_fail(500, 'storage');
    }
    $record = $raw === false ? null : json_decode($raw, true);
    if (!is_array($record) || ($record['exp'] ?? 0) < time()) {
        return null;
    }
    return $record;
}

/** Overwrites an existing record in one step. False if that failed. */
function gd_replace(string $kind, string $id, array $record): bool
{
    $path = gd_path($kind, $id);
    $temp = gd_write_temp($path, $record);
    if ($temp === null) {
        return false;
    }
    if (!@rename($temp, $path)) {
        @unlink($temp);
        return false;
    }
    return true;
}

/** Deletes a record. True if it is gone afterwards. */
function gd_delete(string $kind, string $id): bool
{
    $path = gd_path($kind, $id);
    return @unlink($path) || !file_exists($path);
}

/**
 * Removes expired records and stale helper files. A record is only read and
 * removed under its lock; an id that is busy right now waits for the next run.
 * Temporary files belong to a write in progress and stay for a minute.
 */
function gd_sweep(): int
{
    $removed = 0;
    $now = time();
    // Never create folders here: cron may run as another user than the web
    // server, which could then not write to them.
    $root = rtrim(gd_config()['data_dir'], '/');
    if (!is_dir($root)) {
        return 0;
    }
    gd_drop_rate_keys(intdiv($now, 3600));
    foreach (['secrets', 'requests', 'answers', 'receipts', 'chats'] as $kind) {
        foreach (gd_scandir($root . '/' . $kind) as $file) {
            $name = basename($file);
            if (!preg_match('/^([A-Za-z0-9_-]{22})\.json$/', $name, $match)) {
                // Temporary files of a write and .taken files of older versions.
                $mtime = @filemtime($file);
                if ($mtime !== false && $mtime < $now - 60) {
                    $removed += (int) @unlink($file);
                }
                continue;
            }
            $lock = gd_lock($match[1], false);
            if ($lock === null) {
                continue;
            }
            $raw = @file_get_contents($file);
            // A read that failed (permissions, a race with another request) is
            // not an empty or broken record: leave the file for a later run.
            if ($raw !== false) {
                $record = json_decode($raw, true);
                $dead = $kind === 'chats'
                    ? !is_array($record) || !gd_chat_alive($record, $now)
                    : !is_array($record) || ($record['exp'] ?? 0) < $now;
                if ($dead) {
                    $removed += (int) @unlink($file);
                }
            }
            gd_unlock($lock);
        }
    }
    foreach (['pow' => GD_POW_MAX_AGE + 60, 'rate' => 7200] as $kind => $age) {
        foreach (gd_scandir($root . '/' . $kind) as $file) {
            $mtime = @filemtime($file);
            if ($mtime !== false && $mtime < $now - $age) {
                $removed += (int) @unlink($file);
            }
        }
    }
    return $removed;
}

// ------------------------------------------------------- abuse protection

/**
 * Reads a random 32-byte key, or creates it. Under a lock and with rename, so
 * a crash or a full disk leaves no short file, and one left behind by an older
 * version is replaced. A file that is there but cannot be read stays.
 */
function gd_key(string $file): string
{
    $key = @file_get_contents($file);
    if ($key !== false && strlen($key) === 32) {
        return $key;
    }
    return gd_locked($file, function () use ($file): string {
        $key = @file_get_contents($file);
        if ($key !== false && strlen($key) === 32) {
            return $key;
        }
        if ($key === false && file_exists($file)) {
            gd_fail(500, 'storage');
        }
        $key = random_bytes(32);
        $temp = $file . '.' . bin2hex(random_bytes(8)) . '.tmp';
        $written = @file_put_contents($temp, $key);
        @chmod($temp, 0600);
        if ($written !== 32 || !@rename($temp, $file)) {
            @unlink($temp);
            gd_fail(500, 'storage');
        }
        return $key;
    });
}

/** Server key for signing challenges. */
function gd_server_key(): string
{
    return gd_key(gd_dir('') . '/server.key');
}

/**
 * Key for the request counters of one hour. It is deleted when the hour is
 * over: from then on nobody can work out addresses from old counters.
 */
function gd_rate_key(int $hour): string
{
    $file = gd_dir('') . '/rate-' . $hour . '.key';
    if (!is_file($file)) {
        gd_drop_rate_keys($hour);
    }
    return gd_key($file);
}

function gd_drop_rate_keys(int $hour): void
{
    foreach (gd_scandir(rtrim(gd_dir(''), '/')) as $file) {
        if (preg_match('/^rate-(\d+)\.key/', basename($file), $match) && (int) $match[1] < $hour) {
            @unlink($file);
        }
    }
}

function gd_client_ip(): string
{
    $header = gd_config()['ip_header'];
    if (is_string($header) && !empty($_SERVER[$header])) {
        // A proxy that appends (nginx $proxy_add_x_forwarded_for) puts the real
        // address last, so count from the right. ip_header_hops is the number of
        // own proxies; a wrong value or a bad entry falls back to REMOTE_ADDR.
        $parts = array_map('trim', explode(',', $_SERVER[$header]));
        $hops = max(1, (int) (gd_config()['ip_header_hops'] ?? 1));
        $ip = $parts[count($parts) - $hops] ?? '';
        if (filter_var($ip, FILTER_VALIDATE_IP) !== false) {
            return $ip;
        }
        return $_SERVER['REMOTE_ADDR'] ?? '';
    }
    return $_SERVER['REMOTE_ADDR'] ?? '';
}

/**
 * The address a client is counted under: an IPv6 address is cut to its /64,
 * so a single connection cannot get a fresh counter from each address of its
 * prefix. IPv4-mapped addresses count as IPv4.
 */
function gd_client_net(string $ip): string
{
    $bin = @inet_pton($ip);
    if ($bin === false || strlen($bin) !== 16) {
        return $ip;
    }
    if (str_starts_with($bin, str_repeat("\0", 10) . "\xff\xff")) {
        return (string) inet_ntop(substr($bin, 12));
    }
    return bin2hex(substr($bin, 0, 8)) . '/64';
}

/**
 * Counts requests per client and hour. The IP address is only kept as a
 * keyed hash; the key is deleted after the hour, see gd_rate_key().
 */
function gd_rate_limit(string $class): void
{
    $limit = gd_config()['rate_limits'][$class] ?? 0;
    if ($limit <= 0) {
        return;
    }
    $hour = intdiv(time(), 3600);
    $name = hash_hmac('sha256', $class . '|' . $hour . '|' . gd_client_net(gd_client_ip()), gd_rate_key($hour));
    $handle = @fopen(gd_dir('rate') . '/' . $name, 'c+');
    if ($handle === false) {
        gd_fail(500, 'storage'); // never run without the limit unnoticed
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
    $powFile = gd_dir('pow') . '/' . hash('sha256', $challenge);
    $used = @fopen($powFile, 'x');
    if ($used === false) {
        // The file is only there a second time if this challenge was used
        // before; if it cannot be created for another reason, that is storage.
        gd_fail(file_exists($powFile) ? 400 : 500, file_exists($powFile) ? 'pow-used' : 'storage');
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
 * Reads the chat under its lock and passes the record to $change. $change
 * returns [result, new record], with null to delete the chat or false to keep
 * it as is. The new record replaces the file in one step.
 */
function gd_chat_update(string $id, callable $change): mixed
{
    return gd_locked($id, function () use ($id, $change) {
        $raw = @file_get_contents(gd_path('chats', $id));
        if ($raw === false) {
            gd_fail(404, 'gone');
        }
        $chat = json_decode($raw, true);
        $now = time();
        if (!is_array($chat) || !gd_chat_alive($chat, $now)) {
            gd_delete('chats', $id);
            gd_fail(404, 'gone');
        }
        [$result, $chat] = $change($chat, $now);
        if ($chat === null) {
            if (!gd_delete('chats', $id)) {
                gd_fail(500, 'storage');
            }
        } elseif ($chat !== false && !gd_replace('chats', $id, $chat)) {
            gd_fail(500, 'storage');
        }
        return $result;
    });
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
