-- The couple's page. Deleting the row removes all of it.
ALTER TABLE pages ADD COLUMN address TEXT;
ALTER TABLE pages ADD COLUMN content TEXT;
-- SHA-256 of the private key, and of the browser's token for its first save.
ALTER TABLE pages ADD COLUMN key_hash TEXT;
ALTER TABLE pages ADD COLUMN attempt_hash TEXT;
ALTER TABLE pages ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX pages_by_address ON pages(address);
CREATE UNIQUE INDEX pages_by_attempt ON pages(attempt_hash);
