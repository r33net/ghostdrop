-- Chat between two people online at the same time. The server keeps the
-- public key, the commitment, the KEM ciphertext, both nonces and the token
-- hashes; messages stay only until the other side has fetched them.
CREATE TABLE chats (
  id       TEXT PRIMARY KEY,
  exp      INTEGER NOT NULL,    -- latest end, four hours after the start
  join_exp INTEGER NOT NULL,    -- the second person joins before this
  pk       TEXT NOT NULL,
  commit_a TEXT NOT NULL,       -- SHA-256 of the first person's nonce
  tha      TEXT NOT NULL,
  thb      TEXT,
  ct       TEXT,
  nb       TEXT,
  na       TEXT,
  seen_a   INTEGER NOT NULL,
  seen_b   INTEGER NOT NULL DEFAULT 0,
  sent_a   INTEGER NOT NULL DEFAULT 0,
  sent_b   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE chat_messages (
  chat   TEXT NOT NULL,
  sender TEXT NOT NULL,         -- 'a' or 'b'
  seq    INTEGER NOT NULL,
  blob   TEXT NOT NULL,
  PRIMARY KEY (chat, sender, seq)
);

CREATE INDEX chats_exp ON chats (exp);
