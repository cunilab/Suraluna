// A database from an earlier step keeps what it holds.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

const migrations = new URL("../../crates/store/migrations/", import.meta.url);

test("a database from step 2 keeps its invitations and payments after the upgrade", async () => {
  const db = new DatabaseSync(":memory:");
  const files = (await readdir(migrations)).sort();
  const run = async (file) =>
    db.exec(await readFile(new URL(file, migrations), "utf8"));
  const rows = (sql) =>
    db
      .prepare(sql)
      .all()
      .map((row) => ({ ...row }));
  const pay = (transaction, table, code, end) =>
    db.exec(
      `INSERT INTO payments (transaction_number, ${table}, amount_idr, method, confirmed_at_ms, end_date)
       VALUES ('${transaction}', '${code}', 149000, 'gopay_manual', 1, '${end}')`,
    );

  for (const file of files.filter((file) => file < "0003")) await run(file);
  db.exec(`INSERT INTO pages VALUES ('A', '2027-01-01', NULL),
           ('B', '2027-01-01', NULL)`);
  pay("before", "page_code", "B", "2027-04-01");
  for (const file of files.filter((file) => file >= "0003")) await run(file);

  assert.deepEqual(
    rows("SELECT code, end_date, address, revision FROM invitations"),
    [
      { code: "A", end_date: null, address: null, revision: 0 },
      { code: "B", end_date: "2027-04-01", address: null, revision: 0 },
    ],
  );
  assert.deepEqual(
    rows("SELECT transaction_number, invitation_code FROM payments"),
    [{ transaction_number: "before", invitation_code: "B" }],
  );
  // The trigger follows the new names, both ways.
  pay("after", "invitation_code", "A", "2027-05-01");
  assert.deepEqual(rows("SELECT end_date FROM invitations WHERE code = 'A'"), [
    { end_date: "2027-05-01" },
  ]);
  assert.throws(
    () => pay("nobody", "invitation_code", "Z", "2027-05-01"),
    /payment needs an invitation/,
  );
  assert.deepEqual(
    rows(
      `SELECT name, tbl_name FROM sqlite_schema
       WHERE type IN ('index', 'trigger') AND sql IS NOT NULL ORDER BY name`,
    ),
    [
      { name: "apply_payment", tbl_name: "payments" },
      { name: "draft_cleanup", tbl_name: "invitations" },
      { name: "invitations_by_address", tbl_name: "invitations" },
      { name: "invitations_by_key", tbl_name: "invitations" },
      { name: "paid_cleanup", tbl_name: "invitations" },
      { name: "payments_by_invitation", tbl_name: "payments" },
    ],
  );
  assert.deepEqual(rows("PRAGMA integrity_check"), [{ integrity_check: "ok" }]);
});
