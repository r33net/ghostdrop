<?php
// Copy this file to config.php and adjust it. Without a config.php the
// defaults below apply. config.php is not part of the repository.

return [
    // Where the encrypted blobs are stored. Put this outside the web root if
    // you can. The folder must be writable by PHP.
    'data_dir' => __DIR__ . '/data',

    // Origins that may call the API from the browser. Only needed when the
    // page and the API are on different hosts, for example
    // ['https://www.example.org'].
    'allowed_origins' => [],

    // Lifetimes a client may choose, in seconds.
    'ttl_options' => [3600, 86400, 604800],

    // Largest secret in bytes (UTF-8 text). The limits for the stored blobs
    // follow from it; set 'max_secret_blob' and 'max_answer_blob' (base64url
    // characters) only to override them. Check that PHP's post_max_size is
    // larger than the biggest blob.
    'max_text_bytes' => 65536,

    // Proof of work for write requests in leading zero bits. 16 costs a
    // browser a fraction of a second. 0 turns it off.
    'pow_bits' => 16,

    // Requests per client and hour. 0 turns a limit off. 'chat' counts new
    // chats on top of the write limit.
    'rate_limits' => ['write' => 30, 'read' => 300, 'chat' => 10],

    // How many days after a secret's expiry the sender can still ask whether
    // it was fetched. The server keeps only the time of the fetch.
    'receipt_days' => 7,

    // Behind a reverse proxy, name the $_SERVER key that carries the client
    // address, for example 'HTTP_CF_CONNECTING_IP' behind Cloudflare. Only
    // set this if the proxy is the only way to reach the API, otherwise
    // clients can fake the header.
    'ip_header' => null,

    // With a header that is a list (X-Forwarded-For), the real address is the
    // one your own proxy appended, counted from the right. Set this to the
    // number of your own proxies (1 for a single nginx that appends). The
    // address must survive FILTER_VALIDATE_IP, otherwise REMOTE_ADDR is used.
    'ip_header_hops' => 1,
];
