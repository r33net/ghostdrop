<?php
// Removes expired secrets, requests and answers. The API also does this now
// and then by itself; run this from cron if you want it done on time:
//   */15 * * * * php /path/to/api/cleanup.php
// as the user the web server runs as: the data folder is closed to others.

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/lib.php';

$dir = rtrim(gd_config()['data_dir'], '/');
if (is_dir($dir) && (!is_readable($dir) || !is_writable($dir))) {
    fwrite(STDERR, "cleanup: no access to $dir, nothing removed. Run it as the user of the web server.\n");
    exit(1);
}

echo gd_sweep() . " files removed\n";
