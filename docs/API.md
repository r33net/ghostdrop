# ghostdrop API

Reference for version 1 of the HTTP API. It describes everything a client
needs to talk to a ghostdrop server without the web page: the endpoints, the
proof of work, the link formats and the layout of the encrypted blobs.

The PHP backend in `api/` implements this API. `worker/` holds a second
implementation that the instance ghostdrop.de runs; it behaves the same, and
the test suite in `tests/api.test.mjs` runs against both.

The API never receives a key or plain text. A client that follows this
document encrypts before it sends and decrypts after it fetches.

- [Basics](#basics)
- [Errors](#errors)
- [Proof of work](#proof-of-work)
- [Send mode](#send-mode): `secret.create`, `secret.status`, `secret.take`, `secret.receipt`, `secret.revoke`
- [Request mode](#request-mode): `request.create`, `request.get`, `request.answer`, `request.collect`, `request.cancel`
- [Chat](#chat): `chat.open`, `chat.get`, `chat.join`, `chat.poll`, `chat.reveal`, `chat.send`, `chat.end`
- [Other endpoints](#other-endpoints): `info`, `challenge`
- [Links](#links)
- [Blob formats](#blob-formats)

## Basics

| | |
|---|---|
| Entry point | `<base>/api/index.php?a=<action>`, on most servers also `<base>/api/?a=<action>` |
| Methods | `GET` for reads, `POST` for everything that changes or consumes something |
| Request body | JSON in UTF-8, `Content-Type: application/json`, at most the largest blob limit plus 4096 bytes. Both backends count bytes and stop reading at the limit (`400 bad-json`), with or without `Content-Length`; invalid UTF-8 is `bad-json` too |
| Response body | JSON, `Content-Type: application/json; charset=utf-8` |
| Binary values | base64url without padding (`A-Z a-z 0-9 - _`) |
| Ids | 22 base64url characters (16 random bytes), created by the server |
| Times | Unix time in seconds |
| Authentication | none; ids are unguessable, collecting an answer needs the request token, chat calls need the chat token |
| Caching | every response carries `Cache-Control: no-store` |

Browsers on other origins may call the API only if the operator listed the
origin in `allowed_origins`. Clients outside a browser are not affected by
that.

Parameters of `GET` actions go into the query string, parameters of `POST`
actions into the JSON body.

## Errors

Errors come as an HTTP status with a JSON body `{"error": "<code>"}`.

| Status | Code | Meaning |
|---|---|---|
| 400 | `bad-json` | body is not a JSON object |
| 400 | `bad-id`, `bad-blob`, `bad-ttl`, `bad-public_key`, `bad-token_hash`, `bad-receipt_hash`, `bad-token`, `bad-commit`, `bad-ciphertext`, `bad-nonce`, `bad-seq`, `bad-ack` | a field is missing, has the wrong type or the wrong size; `bad-nonce` also when `chat.reveal` does not match the commitment |
| 400 | `bad-pow` | proof of work missing, malformed or wrong |
| 400 | `pow-expired` | challenge is older than 300 seconds |
| 400 | `pow-used` | challenge has been used before |
| 403 | `token` | wrong token for this request or receipt |
| 404 | `gone` | secret, request or chat does not exist: fetched, expired, withdrawn or ended |
| 404 | `unknown-action` | no such action |
| 405 | `method` | wrong HTTP method, see the `Allow` header |
| 409 | `answered` | the request already has an answer |
| 409 | `joined` | someone has joined this chat already |
| 409 | `state` | chat: the call does not fit the current step, for example `chat.send` before `chat.reveal` |
| 409 | `seq` | chat: `seq` is not the next number |
| 409 | `chat-full` | chat: about 2 MB have gone through this chat, or one side fetched more than 6 MB with repeats |
| 429 | `queue-full` | chat: 100 messages are waiting for the other side |
| 429 | `slow-down` | chat: more than 30 messages from one side in this minute |
| 429 | `rate-limit` | too many requests from this client this hour, see `Retry-After` (seconds); `info` is not counted |
| 500 | `storage` | the server could not write to its data folder. Nothing was stored, a `secret.take` that fails this way hands out nothing and leaves the secret readable (on Cloudflare a connection to the database that breaks after the delete is the exception) |

The server does not say whether a missing secret was fetched or has expired.

## Proof of work

`secret.create`, `request.create`, `request.answer`, `chat.open` and `chat.join` need a proof of work,
unless the operator turned it off (`bits` is then `0` and the `pow` field may
be left out).

1. `GET ?a=challenge` returns a challenge and the difficulty:

   ```json
   {"challenge": "1797000000.q3mJ0lYc1u0Zb2Qx.16.pJ1c…", "bits": 16}
   ```

2. Find a `nonce`, a decimal number of at most 20 digits, so that
   `SHA-256(challenge + ":" + nonce)` starts with at least `bits` zero bits.
   The input is the ASCII text, for example `1797000000.q3m….16.pJ1c…:48211`.
   Counting up from 0 is fine; 16 bits take about 65,000 attempts on average.

3. Send both with the write request:

   ```json
   "pow": {"challenge": "1797000000.q3mJ0lYc1u0Zb2Qx.16.pJ1c…", "nonce": "48211"}
   ```

A challenge is valid for 300 seconds and for one request. Treat the challenge
as an opaque string; the server signs it and rejects any change.

## Send mode

### `secret.create` (POST)

Stores an encrypted secret.

| Field | Type | |
|---|---|---|
| `blob` | string | secret blob, see [Blob formats](#blob-formats); 380 to `max_secret_blob` characters |
| `ttl` | integer | lifetime in seconds, one of `ttl_options` from `info` |
| `receipt_hash` | string | optional; SHA-256 of a receipt token (32 random bytes), 32 bytes. Turns on the read receipt |
| `pow` | object | see [Proof of work](#proof-of-work) |

```json
{"blob": "AQCk3…", "ttl": 86400, "receipt_hash": "…", "pow": {"challenge": "…", "nonce": "48211"}}
```

Response `201`:

```json
{"id": "GfHQbbrwKxrJMht3afJkTg", "expires": 1797086400}
```

### `secret.status` (GET)

Tells whether a secret exists, without consuming it. Use it before showing a
"reveal" button, so that link previews do not use the link up.

`GET ?a=secret.status&id=GfHQbbrwKxrJMht3afJkTg`

```json
{"exists": true}
```

### `secret.take` (POST)

Returns the secret and deletes it in the same step. Of several simultaneous
calls exactly one succeeds. The read receipt is marked in the same step: it
says `read` exactly when the blob has left the server.

```json
{"id": "GfHQbbrwKxrJMht3afJkTg"}
```

Response `200`:

```json
{"blob": "AQCk3…"}
```

Response `404` with `gone` if it has been fetched before or has expired.

### `secret.receipt` (POST)

Tells the sender whether the secret has been fetched. Needs the token whose
hash was given to `secret.create`. The receipt stays available for
`receipt_days` (default 7) after the secret's expiry.

```json
{"id": "GfHQbbrwKxrJMht3afJkTg", "token": "…"}
```

Response `200`, one of:

```json
{"status": "waiting", "expires": 1797086400}
{"status": "read", "read_at": 1797003412}
{"status": "revoked", "revoked_at": 1797003412}
{"status": "expired", "expired_at": 1797086400}
{"status": "unknown"}
{"status": "gone"}
```

`read` means `secret.take` returned the blob at `read_at`. It does not prove
that the intended recipient was the one who fetched it. `expired` means the
secret ran out unread. `gone` means there is no receipt for this id: none was
requested, or it has expired. `revoked` means the sender deleted the secret
with `secret.revoke`. `unknown` means the secret is missing before its expiry
although neither a fetch nor a revoke was recorded (lost on the server). It is
not a final answer: ask again later. Response `403` with `token` for a wrong
token.

### `secret.revoke` (POST)

Lets the sender delete a secret that has not been fetched yet. Needs the same
token as `secret.receipt`, so only secrets created with a `receipt_hash` can
be revoked.

```json
{"id": "GfHQbbrwKxrJMht3afJkTg", "token": "…"}
```

Response `200`, one of:

```json
{"status": "revoked", "revoked_at": 1797003412}
{"status": "read", "read_at": 1797003412}
{"status": "expired", "expired_at": 1797086400}
{"status": "unknown"}
```

Of a revoke and a fetch at the same moment exactly one wins, and the receipt
says which. `unknown` as for `secret.receipt`. `revoked` means the blob is deleted; a second call returns the same answer.
`read` and `expired` mean there was nothing left to delete. After a revoke,
`secret.status` and `secret.take` answer exactly as for a fetched or expired
secret, so the holder of the link cannot tell the cases apart. Response `404`
with `gone` if there is no receipt for this id, `403` with `token` for a
wrong token.

The server stores the time of the fetch and nothing about who fetched.

## Request mode

### `request.create` (POST)

Stores the public key of a request. Called by the person who wants to receive
a secret.

| Field | Type | |
|---|---|---|
| `public_key` | string | X-Wing public key, 1216 bytes |
| `token_hash` | string | SHA-256 of the collect token, 32 bytes |
| `ttl` | integer | lifetime in seconds, one of `ttl_options` |
| `pow` | object | see [Proof of work](#proof-of-work) |

Response `201`:

```json
{"id": "Aek7_X8-YWRXvjrVbWeJdQ", "expires": 1797086400}
```

The client keeps the secret key and the token (32 random bytes) to itself.

### `request.get` (GET)

Returns the public key and the state of a request. Called by the sender, and
by the recipient to see whether an answer has arrived.

`GET ?a=request.get&id=Aek7_X8-YWRXvjrVbWeJdQ`

```json
{"exists": true, "public_key": "…", "answered": false, "expires": 1797086400}
```

A request that has expired, was withdrawn or whose answer was collected
returns `{"exists": false}`.

The sender must check the public key against the fingerprint from the link
before encrypting, see [Links](#links). Without that check a server could hand
out a key of its own.

### `request.answer` (POST)

Stores the encrypted answer. Each request takes one answer.

| Field | Type | |
|---|---|---|
| `id` | string | id of the request |
| `blob` | string | answer blob, see [Blob formats](#blob-formats); 1870 to `max_answer_blob` characters |
| `pow` | object | see [Proof of work](#proof-of-work) |

Response `201`: `{"ok": true}`. Response `409` with `answered` if an answer is
already stored, `404` with `gone` if the request no longer exists, also when a
`request.cancel` or `request.collect` came in while the answer was on its way:
then nothing is stored. A storage error is `500 storage`, never `409`. The
answer expires together with the request.

### `request.collect` (POST)

Returns the answer and deletes request and answer in one step, so no second
answer can arrive in between. Needs the token whose hash was given to
`request.create`.

```json
{"id": "Aek7_X8-YWRXvjrVbWeJdQ", "token": "…"}
```

Response `200`, no answer yet:

```json
{"status": "pending", "expires": 1797086400}
```

Response `200`, answer present:

```json
{"status": "answered", "blob": "AQA…"}
```

Response `403` with `token` for a wrong token, `404` with `gone` if the
request no longer exists.

### `request.cancel` (POST)

Withdraws a request and deletes a stored answer. Same body and token check as
`request.collect`. Response `200`: `{"ok": true}`.

## Chat

Two people, A and B, online at the same time. A starts the chat, B joins
through the link, both compare a six-digit check code, then they exchange
messages. Both sides poll `chat.poll` about once a second. The server
forwards opaque values and deletes each message once the receiver
acknowledges it.

Limits on the server:

| | |
|---|---|
| Join window | 900 seconds after `chat.open` |
| Idle | a side that has not called `chat.poll`, `chat.send` or `chat.join` for 120 seconds ends the chat |
| Quiet | 600 seconds without `chat.join`, `chat.reveal` or `chat.send` end the chat |
| Lifetime | 14,400 seconds after `chat.open` |
| Queue | 100 undelivered messages per side |
| Message blob | 386 to 5900 base64url characters |
| Rate | 30 messages per side and minute (`429 slow-down` with `Retry-After`) |
| Volume | 2,000,000 base64url characters per chat, both sides together (`409 chat-full`) |
| Handed out | 6,000,000 base64url characters per side, messages sent again without `ack` included (`409 chat-full` on `chat.poll`) |
| New chats | 10 `chat.open` per client and hour on top of the write limit; `rate_limits.chat` or `RATE_CHAT` |

When any limit ends the chat, further calls answer `404 gone`. The next call
with a token or the next clean-up deletes the record. `chat.poll`, `chat.reveal`, `chat.send` and `chat.end` need the
token of A or B and do not count against the rate limit; `chat.open` and
`chat.join` count as writes and need a proof of work.

### `chat.open` (POST)

| Field | |
|---|---|
| `public_key` | A's X-Wing public key, 1216 bytes |
| `commit` | SHA-256 of A's 32-byte random value `nA` |
| `token_hash` | SHA-256 of A's 32-byte token |
| `pow` | proof of work |

`201 {"id": "…", "join_until": 1797370000}`

### `chat.get` (GET)

`?id=…` → `{"exists": true, "joined": false, "public_key": "…", "commit": "…"}`
or `{"exists": false}`. B checks `public_key` against the fingerprint in the
link before joining.

### `chat.join` (POST)

| Field | |
|---|---|
| `id` | chat id |
| `ciphertext` | X-Wing ciphertext to A's public key, 1120 bytes |
| `nonce` | B's 32-byte random value `nB` |
| `token_hash` | SHA-256 of B's 32-byte token |
| `pow` | proof of work |

`201 {"ok": true}`. Works once: a second join gets `409 joined`.

### `chat.poll` (POST)

| Field | |
|---|---|
| `id`, `token` | chat id and the caller's token |
| `ack` | highest message number received from the other side so far, 0 at first |

```json
{"status": "joined", "ciphertext": "…", "nonce": "…", "quiet_left": 587, "messages": [{"seq": 1, "blob": "…"}]}
```

`status` is `waiting` until B has joined, then `joined`. A gets `ciphertext`
and `nonce` (= `nB`) once B has joined. A must take the first pair as final:
if a later poll brings other values, A ends the chat. Otherwise a server that
has seen `nA` could search for values with the same check code. B gets `nonce` (= `nA`) once A has
called `chat.reveal`. `messages` lists the other side's messages above `ack`;
the server deletes those up to `ack`. `quiet_left` appears once B has joined:
seconds until the quiet limit ends the chat. The page shows a countdown in
the last minute.

### `chat.reveal` (POST)

`{"id", "token", "nonce"}` from A, after B has joined. `nonce` is `nA`; the
server checks it against `commit` (`400 bad-nonce`). Only A may call it
(`409 state`). B checks it against `commit` too.

### `chat.send` (POST)

`{"id", "token", "seq", "blob"}`. `seq` starts at 1 and goes up by one per
side. Allowed after `chat.reveal`. `201` stores the message; the same `seq`
again answers `200` and stores nothing, also when two identical calls arrive at
the same moment or the other side has already acknowledged the message; any
other number `409 seq`. After a failed send a client repeats the same `seq`
with the same blob before it sends anything new. A full
queue answers `429 queue-full`, too many messages this minute `429 slow-down`;
in both cases nothing is stored and the same `seq` may go out again later.
`409 chat-full` means the chat has carried its maximum; the page ends it.

### `chat.end` (POST)

`{"id", "token"}` from either side deletes the chat and all messages. Pages
send it with `navigator.sendBeacon` when they close.

## Other endpoints

### `info` (GET)

```json
{"version": 1, "ttl_options": [3600, 86400, 604800], "max_text_bytes": 65536, "max_secret_blob": 87784, "max_answer_blob": 89256, "chat": true}
```

`max_text_bytes` is the largest secret in bytes (UTF-8); clients check the
text against it before encrypting. The blob limits follow from it: padding to
the next multiple of 256 bytes (with the 4-byte length), plus 46 bytes for a
secret (version, flags, salt, IV, GCM tag) or 1150 bytes for an answer
(version, flags, X-Wing ciphertext, IV, GCM tag), in base64url characters.
Servers before 0.4 send no `max_text_bytes` and accept 10,000 bytes.

### `challenge` (GET)

See [Proof of work](#proof-of-work).

## Links

| Mode | Link | Fragment |
|---|---|---|
| Send | `https://host/path/#s/<id>/<key>` | `key`: the 32-byte link key, base64url (43 characters) |
| Request | `https://host/path/#r/<id>/<fingerprint>` | `fingerprint`: first 16 bytes of SHA-256 over the public key, base64url (22 characters) |
| Chat | `https://host/path/#c/<id>/<fingerprint>` | as for a request, over A's public key |

The part after `#` never reaches the server. A client that takes such a link
must not send `key` anywhere.

## Blob formats

All blobs are base64url. Version 1 uses these building blocks:

| | |
|---|---|
| Cipher | AES-256-GCM, 12-byte random IV, 16-byte tag appended to the ciphertext |
| Key derivation | HKDF-SHA-256, output 32 bytes |
| Password hashing | PBKDF2-HMAC-SHA-256, 600,000 iterations, output 32 bytes, password normalized to NFKC and encoded as UTF-8 |
| KEM | X-Wing (ML-KEM-768 + X25519, draft-connolly-cfrg-xwing-kem): public key 1216 bytes, secret key 32 bytes, ciphertext 1120 bytes, shared secret 32 bytes |

**Padding.** Before encryption the text (UTF-8, 1 to `max_text_bytes` bytes) is framed
as a 4-byte big-endian length followed by the text and filled with zero bytes
up to the next multiple of 256 bytes.

**Secret blob** (send mode)

| Bytes | Content |
|---|---|
| 1 | version, `0x01` |
| 1 | flags, bit 0 set if a password is required |
| 16 | PBKDF2 salt, only present if bit 0 is set |
| 12 | IV |
| rest | AES-256-GCM ciphertext and tag of the padded text |

- AES key: `HKDF(ikm = link key, salt = S, info = "ghostdrop/1/secret")`.
  Without a password `S` is 32 zero bytes. With a password `S` is the PBKDF2
  output for the password and the salt from the blob.
- Additional authenticated data: the header, that is version, flags and salt.

**Answer blob** (request mode)

| Bytes | Content |
|---|---|
| 1 | version, `0x01` |
| 1 | flags, `0x00` |
| 1120 | X-Wing ciphertext from encapsulating to the request's public key |
| 12 | IV |
| rest | AES-256-GCM ciphertext and tag of the padded text |

- AES key: `HKDF(ikm = KEM shared secret, salt = SHA-256(public key), info = "ghostdrop/1/answer")`.
- Additional authenticated data: the two header bytes.

**Chat keys and check code**

- `salt = SHA-256("ghostdrop/1/chat" | public key | ciphertext | nA | nB)`
- 64 bytes from `HKDF(ikm = KEM shared secret, salt, info = "ghostdrop/1/chat")`:
  the first 32 are the AES key for messages from A to B, the last 32 for B to A.
- Check code: the first 4 bytes of `SHA-256("ghostdrop/1/chat-code" | salt)`
  as a big-endian number, modulo 1,000,000, as six digits.

A reveals `nA` only after B's `ciphertext` and `nB` are on the server, and B
checks `nA` against the commitment. Neither side, and nobody in between, can
pick values that lead to a chosen check code.

**Chat message blob**

| Bytes | Content |
|---|---|
| 1 | version, `0x01` |
| 4 | `seq`, big-endian |
| 12 | IV |
| rest | AES-256-GCM ciphertext and tag of the padded plain text |

- Plain text: one type byte as the first character (`0x01` text, `0x02`
  check code confirmed) followed by the message, at most 4096 bytes, padded
  as above.
- Additional authenticated data: the five header bytes followed by the
  sender, `a` or `b` in ASCII.
- The receiver accepts only `seq` = last received + 1.

The reference implementation is `public/js/crypto.js`. It runs unchanged in
Node.js 22, which makes it a starting point for clients outside the browser.
