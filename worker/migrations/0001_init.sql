-- ghostdrop on Cloudflare D1. The same data the PHP backend keeps in files:
-- opaque blobs with an expiry time. No keys, no plain text, no addresses.

CREATE TABLE secrets (
  id   TEXT PRIMARY KEY,
  exp  INTEGER NOT NULL,
  blob TEXT NOT NULL
);

CREATE TABLE receipts (
  id         TEXT PRIMARY KEY,
  exp        INTEGER NOT NULL,
  th         TEXT NOT NULL,     -- hash of the sender's receipt token
  secret_exp INTEGER NOT NULL,
  read_at    INTEGER            -- time of the fetch, nothing about who fetched
);

CREATE TABLE requests (
  id  TEXT PRIMARY KEY,
  exp INTEGER NOT NULL,
  pk  TEXT NOT NULL,            -- public key of the request
  th  TEXT NOT NULL             -- hash of the recipient's collect token
);

CREATE TABLE answers (
  id   TEXT PRIMARY KEY,
  exp  INTEGER NOT NULL,
  blob TEXT NOT NULL
);

-- Proof-of-work challenges that have been used once.
CREATE TABLE pow_used (
  hash TEXT PRIMARY KEY,
  exp  INTEGER NOT NULL
);

-- Request counters per client and hour. The bucket is a keyed hash.
CREATE TABLE rate (
  bucket TEXT PRIMARY KEY,
  count  INTEGER NOT NULL,
  exp    INTEGER NOT NULL
);

-- Server key for signing challenges and hashing addresses.
CREATE TABLE meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX secrets_exp ON secrets (exp);
CREATE INDEX receipts_exp ON receipts (exp);
CREATE INDEX requests_exp ON requests (exp);
CREATE INDEX answers_exp ON answers (exp);
CREATE INDEX pow_used_exp ON pow_used (exp);
CREATE INDEX rate_exp ON rate (exp);
