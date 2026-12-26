-- Polls are free of the per-client rate limit, so count them per chat side and
-- minute: unacknowledged messages must not be re-served without end, which
-- would turn a chat into a relay for outgoing traffic (at most 120 per minute).
ALTER TABLE chats ADD COLUMN pwin_a INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN pcnt_a INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN pwin_b INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chats ADD COLUMN pcnt_b INTEGER NOT NULL DEFAULT 0;
