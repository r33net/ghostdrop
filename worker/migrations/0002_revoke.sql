-- The sender can revoke an unread secret. The receipt keeps the time.
ALTER TABLE receipts ADD COLUMN revoked_at INTEGER;
