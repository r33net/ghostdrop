# Security

## Reporting a vulnerability

Report security problems in private: open the **Security** tab of this
repository and choose **Report a vulnerability**. Do not open a public issue
for anything that puts users at risk.

Include what you found, how to reproduce it, and which version or commit you
tested. You get a first answer within a week. A fix and a short advisory
follow once the report is confirmed.

## What counts

- A way for the server, or for someone who reads a stored blob, to learn a
  secret or a key
- A way to fetch a one-time secret more than once
- A way to make the sender encrypt an answer for a key other than the one in
  the request link without the fingerprint check failing
- Script injection into the page, or a weakness in the Content Security Policy
- A way around the size limits, the rate limit or the proof of work that lets
  someone fill the server

## Known limits

These follow from the design and are described in the README under
"What ghostdrop protects against":

- Someone who reads a one-time link before the recipient opens it can fetch
  the secret. The recipient then sees that the secret is gone.
- A server operator who serves changed JavaScript can read secrets. Run your
  own copy if you do not trust the operator.
- The private key of a request sits unencrypted in the browser's local
  storage until the answer has been opened.

## Status

ghostdrop has had no independent security audit. AES-256-GCM, HKDF and PBKDF2
come from the browser's WebCrypto API. The post-quantum part comes from
@noble/post-quantum, which its author has reviewed but which has not been
independently audited either. X-Wing is still an IETF draft. Weigh that before
you rely on ghostdrop for secrets that must stay secret for many years.
