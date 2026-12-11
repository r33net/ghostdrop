<?php
// Removes expired secrets, requests and answers. The API also does this now
// and then by itself; run this from cron if you want it done on time:
//   */15 * * * * php /path/to/api/cleanup.php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/lib.php';

echo gd_sweep() . " files removed\n";
