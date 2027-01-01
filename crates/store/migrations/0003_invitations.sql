-- A customer makes invitations, so the table says what it holds.
DROP TRIGGER apply_payment;
ALTER TABLE pages RENAME TO invitations;
ALTER TABLE payments RENAME COLUMN page_code TO invitation_code;
DROP INDEX payments_by_page;
CREATE INDEX payments_by_invitation ON payments(invitation_code);

-- An insert publishes or extends the invitation in the same transaction.
CREATE TRIGGER apply_payment AFTER INSERT ON payments
BEGIN
  UPDATE invitations SET end_date = NEW.end_date WHERE code = NEW.invitation_code;
  SELECT CASE WHEN changes() != 1 THEN RAISE(ABORT, 'payment needs an invitation') END;
END;

-- What the customer typed. Deleting the row removes all of it.
ALTER TABLE invitations ADD COLUMN address TEXT;
ALTER TABLE invitations ADD COLUMN content TEXT;
-- SHA-256 of the private key, and of the browser's token for its first save.
ALTER TABLE invitations ADD COLUMN key_hash TEXT;
ALTER TABLE invitations ADD COLUMN attempt_hash TEXT;
ALTER TABLE invitations ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX invitations_by_address ON invitations(address);
CREATE UNIQUE INDEX invitations_by_attempt ON invitations(attempt_hash);
