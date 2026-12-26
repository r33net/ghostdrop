# Browser checks

Playwright scripts for flows that need a real browser. They run against a
local instance and are not part of `npm test`.

```sh
pip install playwright && python3 -m playwright install chromium
GHOSTDROP_CONFIG=/path/to/test-config.php npm run dev   # rate limits off, see below
for t in tests/browser/*.py; do python3 "$t" http://127.0.0.1:8080/; done
```

A config for local tests turns the rate limits off, otherwise a few runs hit
the write limit:

```php
<?php return ['data_dir' => '/tmp/ghostdrop-dev', 'rate_limits' => ['write' => 0, 'read' => 0, 'chat' => 0], 'pow_bits' => 8];
```

| Script | Checks |
| --- | --- |
| `storage_full.py` | full browser storage: no request link without its key (GD-03) |
| `navigation.py` | two request links in one tab, answers out of order (GD-11) |
| `status_retry.py` | status checks start again after a failure, without a tab switch (GD-13) |
| `chat_retry.py` | a chat message that failed is sent again before the next one (GD-10) |
| `reveal.py` | a fetched secret stays on screen when another link opens or a chat ends |
| `lists.py` | wrong clock, proxy 404, slips and full storage cost no key; failed chat messages all arrive |
