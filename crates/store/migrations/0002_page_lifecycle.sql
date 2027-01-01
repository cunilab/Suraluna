CREATE TABLE pages (
  code TEXT PRIMARY KEY NOT NULL,
  last_changed_on TEXT NOT NULL,
  end_date TEXT
) STRICT;

CREATE INDEX draft_cleanup ON pages(last_changed_on) WHERE end_date IS NULL;
CREATE INDEX paid_cleanup ON pages(end_date) WHERE end_date IS NOT NULL;

-- Keep receipts after the page is removed. The end date records the answer
-- to this confirmation so a retry returns the same answer after a later renewal.
CREATE TABLE payments (
  transaction_number TEXT COLLATE NOCASE PRIMARY KEY NOT NULL,
  page_code TEXT NOT NULL,
  amount_idr INTEGER NOT NULL CHECK (amount_idr > 0),
  method TEXT NOT NULL CHECK (method = 'gopay_manual'),
  confirmed_at_ms INTEGER NOT NULL,
  end_date TEXT NOT NULL
) STRICT;

CREATE INDEX payments_by_page ON payments(page_code);

-- An insert publishes or extends the page in the same transaction.
CREATE TRIGGER apply_payment AFTER INSERT ON payments
BEGIN
  UPDATE pages SET end_date = NEW.end_date WHERE code = NEW.page_code;
  SELECT CASE WHEN changes() != 1 THEN RAISE(ABORT, 'payment needs a page') END;
END;

DROP TABLE app_health;
