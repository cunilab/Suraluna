// The one query guests can cause, run on the real tables: it returns only what
// guests may see, and no row that is a draft or past its keeping time.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { KEEP_DAYS } from "../../packages/contract/index.ts";

const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const query = read("crates/store/src/invitations/guest.rs").match(
  /const PUBLISHED: &str = "([^"]+)";/,
)[1];

test("the guest query gives only published invitations", () => {
  const db = new DatabaseSync(":memory:");
  const migrations = "crates/store/migrations";
  for (const file of readdirSync(
    new URL(`../../${migrations}/`, import.meta.url),
  ).sort()) {
    db.exec(read(`${migrations}/${file}`));
  }
  const day = (offset) =>
    new Date(Date.UTC(2026, 9, 15 + offset)).toISOString().slice(0, 10);
  const today = day(0);
  // Core's cutoff: the last day from which the keeping time has passed.
  const cutoff = day(-KEEP_DAYS - 1);
  const insert = db.prepare(
    `INSERT INTO invitations (code, last_changed_on, end_date, address, content, key_hash)
     VALUES (?1, ?2, ?3, ?1, 'content of ' || ?1, 'hash of ' || ?1)`,
  );
  for (const [address, endDate] of [
    ["draft", null],
    ["last-online", today],
    ["first-closed", day(-1)],
    ["last-kept", day(-KEEP_DAYS)],
    ["first-gone", day(-KEEP_DAYS - 1)],
  ]) {
    insert.run(address, today, endDate);
  }

  const find = (address) => db.prepare(query).get(address, cutoff);
  for (const address of ["last-online", "first-closed", "last-kept"]) {
    assert.deepEqual(
      Object.keys(find(address)),
      ["content", "end_date"],
      `${address}: no code, key hash or revision`,
    );
  }
  for (const address of ["draft", "first-gone", "unknown"]) {
    assert.equal(find(address), undefined, address);
  }
});
