// What the browser checks and says by itself, without a server.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  addressProblem,
  isAddress,
  isReserved,
  shownErrors,
  slug,
  withoutAddressError,
} from "../../apps/web/src/invitations/address.ts";
import { apiProblem } from "../../apps/web/src/invitations/api-problem.ts";
import { check } from "../../apps/web/src/invitations/wedding/check.ts";
import { emptyContent } from "../../apps/web/src/invitations/wedding/content.ts";
import {
  dayAfterClosing,
  offerEnd,
} from "../../apps/web/src/payments/offer.ts";
import { wedding } from "../app-test/wedding.mjs";

// The same list as the Rust test of the shape.
const addressExamples = JSON.parse(
  await readFile(
    new URL(
      "../../crates/core/src/invitations/address_examples.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

test("the browser makes sensible addresses and the same checks", () => {
  assert.equal(slug("Raka Nadia"), "raka-nadia");
  assert.equal(slug("  André  & Zoë! "), "andre-zoe");
  assert.equal(
    slug("Nur'aini Đỗ Søren Łukasz ß"),
    "nuraini-do-soren-lukasz-ss",
  );
  assert.equal(slug("İpek 新 ✿"), "ipek");
  assert.equal(slug(`${"a".repeat(49)} b`), "a".repeat(49));
  assert.deepEqual(check(wedding(), "raka-nadia"), {});
  const midnight = wedding((c) => (c.first.end = "00:30"));
  assert.deepEqual(check(midnight, "raka-nadia"), {});
  const same = wedding((c) => (c.first.end = c.first.start));
  assert.deepEqual(check(same, "raka-nadia"), {
    "first.end": { code: "end_equals_start" },
  });
  assert.deepEqual(Object.keys(check(emptyContent, "a")).sort(), [
    "address",
    "bride.call",
    "bride.full",
    "first.address",
    "first.date",
    "first.name",
    "first.place",
    "first.start",
    "groom.call",
    "groom.full",
  ]);
});

test("the browser knows which addresses the API refuses", () => {
  for (const address of addressExamples.valid) {
    assert.ok(isAddress(address), address);
  }
  for (const address of addressExamples.invalid) {
    assert.ok(!isAddress(address), address);
  }
  const reserved = { address: { code: "address_reserved" } };
  assert.deepEqual(check(wedding(), "docs"), reserved);
  assert.deepEqual(check(wedding(), "docs", "raka-nadia"), reserved);
  // A saved invitation keeps the name it has.
  assert.deepEqual(check(wedding(), "docs", "docs"), {});
  assert.ok(isReserved("docs") && !isReserved("docs", "docs"));
});

test("the form has a message for a code it does not know", () => {
  const t = { broken: "general", checkMarked: "marked" };
  assert.equal(apiProblem("invalid", t), "marked");
  for (const code of ["added_later", "constructor", undefined]) {
    assert.equal(apiProblem(code, t), "general", String(code));
  }
});

test("the form says what the offer will do", () => {
  for (const [start, end] of [
    ["2026-07-15", "2026-10-15"],
    ["2026-11-30", "2027-02-28"],
    ["2027-11-30", "2028-02-29"],
    ["2026-01-31", "2026-04-30"],
  ]) {
    assert.equal(offerEnd(start), end);
  }
  const days = ["2027-06-12", ""];
  assert.equal(dayAfterClosing(days, "2027-06-12"), null);
  assert.equal(dayAfterClosing(days, "2027-06-11"), "2027-06-12");
  days[1] = "2027-03-01";
  assert.equal(dayAfterClosing(days, "2027-02-01"), "2027-03-01");
});

test("the form says a reserved name at once, after its shape", () => {
  const saved = "raka-nadia";
  const reserved = { address: { code: "address_reserved" } };
  assert.deepEqual(shownErrors({}, "docs", saved), reserved);
  assert.deepEqual(shownErrors({}, saved, saved), {});
  // `en` is on the list and too short: saving calls it badly formed, so the
  // form does not call it reserved before.
  assert.equal(addressProblem("en", saved), "address_format");
  assert.deepEqual(shownErrors({}, "en", saved), {});
  assert.equal(check(wedding(), "en").address.code, "address_format");
});

test("another address leaves the old one's error behind", () => {
  const groom = { code: "required" };
  const refused = {
    "groom.call": groom,
    address: { code: "address_reserved" },
  };
  const typedBack = withoutAddressError(refused);
  assert.deepEqual(typedBack, { "groom.call": groom });
  assert.deepEqual(shownErrors(typedBack, "raka-nadia", "raka-nadia"), {
    "groom.call": groom,
  });
});
