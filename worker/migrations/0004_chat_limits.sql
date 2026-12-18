-- Limits against using a chat as a relay: ten minutes without a message end
-- it, each side may send 30 messages a minute, a chat carries at most about
-- 2 MB. Running chats count their quiet time from now on.
ALTER TABLE chats ADD COLUMN last INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN win_a INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN cnt_a INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN win_b INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN cnt_b INTEGER NOT NULL DEFAULT 0;
UPDATE chats SET last = seen_a;
