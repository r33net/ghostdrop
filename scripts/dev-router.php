<?php
// Router for local development: php -S 127.0.0.1:8080 scripts/dev-router.php
// Serves public/ (or the folder in GHOSTDROP_ROOT, for example dist/) and maps
// /api/ to the PHP API, like a single-host setup.

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if ($path === '/api/' || $path === '/api/index.php') {
    require __DIR__ . '/../api/index.php';
    return true;
}
if (str_starts_with($path, '/api/')) {
    http_response_code(403);
    return true;
}

$base = getenv('GHOSTDROP_ROOT') ?: __DIR__ . '/../public';
$file = realpath($base . (str_ends_with($path, '/') ? $path . 'index.html' : $path));
$root = realpath($base);
if ($file !== false && is_dir($file) && is_file($file . '/index.html')) {
    header('Location: ' . $path . '/');
    http_response_code(301);
    return true;
}
if ($file === false || !str_starts_with($file, $root . DIRECTORY_SEPARATOR) || !is_file($file)) {
    http_response_code(404);
    echo 'Not found';
    return true;
}
$types = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript', 'css' => 'text/css',
    'svg' => 'image/svg+xml', 'txt' => 'text/plain', 'json' => 'application/json'];
header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
header('Cache-Control: no-store');
readfile($file);
return true;
