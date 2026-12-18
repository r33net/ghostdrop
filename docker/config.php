<?php
// Settings of the ghostdrop image, taken from environment variables. Each one
// is optional; see docker/README or the documentation for the defaults.
$env = static function (string $name, $default) {
    $value = getenv($name);
    return $value === false || $value === '' ? $default : $value;
};
$list = static fn (string $text): array => array_values(array_filter(array_map('trim', explode(',', $text)), 'strlen'));

return [
    'data_dir' => '/var/lib/ghostdrop',
    'allowed_origins' => $list((string) $env('GHOSTDROP_ALLOWED_ORIGINS', '')),
    'ttl_options' => array_map('intval', $list((string) $env('GHOSTDROP_TTL_OPTIONS', '3600,86400,604800'))),
    'max_text_bytes' => (int) $env('GHOSTDROP_MAX_TEXT_BYTES', 65536),
    'pow_bits' => (int) $env('GHOSTDROP_POW_BITS', 16),
    'rate_limits' => [
        'write' => (int) $env('GHOSTDROP_RATE_WRITE', 30),
        'read' => (int) $env('GHOSTDROP_RATE_READ', 300),
        'chat' => (int) $env('GHOSTDROP_RATE_CHAT', 10),
    ],
    'receipt_days' => (int) $env('GHOSTDROP_RECEIPT_DAYS', 7),
    // Apache's mod_remoteip has already put the client address into REMOTE_ADDR.
    'ip_header' => null,
];
