// The owner confirms payments: once per transaction, with renewals, overdue
// invitations and the cleanup around them.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  dayAfterClosing,
  offerEnd,
} from "../../apps/web/src/payments/offer.ts";
import { daysAfter, jakartaDay, threeMonthsAfter } from "./days.mjs";
import { checkHtml, checkJson } from "./responses.mjs";
import { startApp } from "./start-app.mjs";

const unknownCode = "ZZZZZZZZZZZZZZZZZZZZ";
const notFound = { error: "not_found" };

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

test("payments", async (t) => {
  const app = await startApp(t);
  const { api, read, guest, draft, pay, db, row, receipt, setEnd } = app;
  const { setChanged, today, token, worker, cron, server } = app;
  const wrongToken = randomBytes(32).toString("hex");

  await t.test("has no admin route for drafts any more", async () => {
    for (const path of [
      "/api",
      "/api/nobody-here",
      "/api/admin/pages",
      `/api/pages/${unknownCode}`,
    ]) {
      const response = await api(path, { link: token });
      assert.deepEqual(await checkJson(response, 404), notFound, path);
    }
  });

  await t.test(
    "publishes once per payment and extends for distinct concurrent payments",
    async () => {
      const page = await draft("paid");
      const other = await draft("paid-other");
      const code = page.code;

      const earliest = Date.now();
      const pair = await Promise.all([
        pay(code, "test-first"),
        pay(code, "test-first"),
      ]);
      const original = await checkJson(pair[0], 200);
      assert.deepEqual(await checkJson(pair[1], 200), original);
      const saved = await receipt("test-first");
      assert.equal(saved.invitation_code, code);
      assert.equal(saved.amount_idr, 149_000);
      assert.equal(saved.method, "gopay_manual");
      assert.ok(
        saved.confirmed_at_ms >= earliest &&
          saved.confirmed_at_ms <= Date.now(),
      );
      assert.equal(
        original.end_date,
        threeMonthsAfter(jakartaDay(saved.confirmed_at_ms)),
      );
      assert.deepEqual(
        await checkJson(await pay(code, "TEST-FIRST"), 200),
        original,
      );
      const count = await db
        .prepare(
          "SELECT COUNT(*) AS count FROM payments WHERE invitation_code = ?",
        )
        .bind(code)
        .first();
      assert.equal(count.count, 1);
      assert.deepEqual(
        await checkJson(await pay(other.code, "TEST-FIRST"), 409),
        { error: "transaction_already_used" },
      );
      assert.equal((await row(other.code)).end_date, null);

      const renewals = await Promise.all([
        pay(code, "test-renew-a"),
        pay(code, "test-renew-b"),
      ]);
      const firstRenewal = threeMonthsAfter(original.end_date);
      const secondRenewal = threeMonthsAfter(firstRenewal);
      const renewed = await Promise.all(
        renewals.map((response) => checkJson(response, 200)),
      );
      assert.deepEqual(renewed.map((result) => result.end_date).sort(), [
        firstRenewal,
        secondRenewal,
      ]);
      assert.equal((await row(code)).end_date, secondRenewal);
      assert.deepEqual(
        await checkJson(await pay(code, "test-first"), 200),
        original,
      );
      assert.deepEqual(await receipt("test-first"), saved);

      const contenders = await Promise.all([
        pay(other.code, "test-shared"),
        pay(code, "test-shared"),
      ]);
      const shared = await receipt("test-shared");
      assert.deepEqual(
        contenders.map((response) => response.status),
        shared.invitation_code === other.code ? [200, 409] : [409, 200],
      );
      await Promise.all(contenders.map((response) => response.text()));
    },
  );

  await t.test("refuses malformed payment requests", async () => {
    const { code } = await draft();
    for (const body of [
      "",
      "null",
      '["test"]',
      "{}",
      '{"transaction_number":',
      '{"transaction_number":123}',
      '{"transaction_number":"test","amount_idr":1}',
      '{"transaction_number":"a","transaction_number":"b"}',
      '{"transaction_number":"test"} {}',
    ]) {
      assert.deepEqual(await checkJson(await pay(code, "", { body }), 400), {
        error: "invalid_json",
      });
    }
    for (const value of ["", "has spaces", "a".repeat(129)]) {
      assert.deepEqual(await checkJson(await pay(code, value), 400), {
        error: "invalid_transaction_number",
      });
    }
    assert.deepEqual(
      await checkJson(await pay(code, "", { body: " ".repeat(1200) }), 413),
      { error: "body_too_large" },
    );
    assert.equal((await row(code)).end_date, null);
    assert.deepEqual(
      await checkJson(await pay(unknownCode, "test-unknown"), 404),
      notFound,
    );
    const wrongMethod = await pay(code, "", { method: "GET" });
    assert.equal(wrongMethod.headers.get("allow"), "POST");
    await checkJson(wrongMethod, 405);
  });

  await t.test(
    "refuses a new payment for an upgraded row and returns its old receipt",
    async () => {
      const code = "YYYYYYYYYYYYYYYYYYYY";
      const end = threeMonthsAfter(today);
      // Rows from migration 0002 have no address, content or key.
      await db
        .prepare(
          "INSERT INTO invitations (code, last_changed_on) VALUES (?, ?)",
        )
        .bind(code, today)
        .run();
      assert.deepEqual(
        await checkJson(await pay(code, "test-legacy-draft"), 409),
        { error: "invitation_incomplete" },
      );
      assert.equal(await receipt("test-legacy-draft"), null);
      assert.equal((await row(code)).end_date, null);
      await db
        .prepare(
          `INSERT INTO payments
       (transaction_number, invitation_code, amount_idr, method, confirmed_at_ms, end_date)
       VALUES ('test-legacy-receipt', ?, 149000, 'gopay_manual', 1, ?)`,
        )
        .bind(code, end)
        .run();
      assert.deepEqual(
        await checkJson(await pay(code, "TEST-LEGACY-RECEIPT"), 200),
        { end_date: end, address: null },
      );
      assert.deepEqual(
        await checkJson(await pay(code, "test-legacy-renewal"), 409),
        { error: "invitation_incomplete" },
      );
      assert.equal(await receipt("test-legacy-renewal"), null);
      assert.equal((await row(code)).end_date, end);
    },
  );

  await t.test(
    "rolls back a failed payment and keeps private values out of application logs",
    async () => {
      server.clearLogs();
      const page = await draft("private-log");
      await db
        .prepare(
          `CREATE TRIGGER reject_test_update BEFORE UPDATE OF end_date ON invitations
           BEGIN SELECT RAISE(ABORT, 'forced test failure'); END`,
        )
        .run();
      try {
        assert.deepEqual(
          await checkJson(await pay(page.code, "test-retry"), 503),
          { error: "unavailable" },
        );
        assert.equal(await receipt("test-retry"), null);
        assert.equal((await row(page.code)).end_date, null);
      } finally {
        await db.prepare("DROP TRIGGER reject_test_update").run();
      }
      await checkJson(await pay(page.code, "test-retry"), 200);
      await checkJson(await read(page.link), 200);
      await checkHtml(await guest("private-log"), 200);

      // The Worker's own lines. The local server also lists request paths,
      // which hold a page address or, for the owner, a page code.
      const logs = server
        .getLogs()
        .map((entry) => entry.message)
        .filter((message) => !/\] (GET|POST|PUT|HEAD) /.test(message))
        .join("\n");
      assert.match(logs, /Request failed \(\w+\)/);
      for (const value of [
        page.code,
        page.key,
        "Raka",
        "private-log",
        token,
        "test-retry",
        "forced test failure",
      ]) {
        assert.ok(!logs.includes(value), `logged: ${value}`);
      }
    },
  );

  await t.test(
    "closes and hides overdue pages before cron and sweeps twice safely",
    async () => {
      const page = await draft("time-over");
      const code = page.code;
      const oldDraft = (await draft("old-draft")).code;
      const keptDraft = (await draft("new-draft")).code;
      const keptClosed = (await draft("just-closed")).code;
      const original = await checkJson(await pay(code, "test-life"), 200);
      await setEnd(code, daysAfter(today, -2));
      await checkHtml(await guest("time-over"), 410);
      const reopened = await checkJson(await pay(code, "test-reopen"), 200);
      const saved = await receipt("test-reopen");
      assert.equal(
        reopened.end_date,
        threeMonthsAfter(jakartaDay(saved.confirmed_at_ms)),
      );
      await checkHtml(await guest("time-over"), 200);

      await setEnd(code, daysAfter(today, -31));
      await setChanged(oldDraft, daysAfter(today, -31));
      await setChanged(keptDraft, daysAfter(today, -30));
      await checkJson(await pay(keptClosed, "test-kept"), 200);
      await setEnd(keptClosed, daysAfter(today, -30));
      assert.deepEqual(
        await checkJson(await pay(code, "test-too-late"), 404),
        notFound,
      );
      assert.deepEqual(
        await checkJson(await pay(oldDraft, "test-expired-draft"), 404),
        notFound,
      );
      assert.equal(await receipt("test-too-late"), null);
      assert.equal(await receipt("test-expired-draft"), null);

      const scheduledTime = new Date(`${today}T00:00:00+07:00`);
      for (let run = 0; run < 2; run += 1) {
        const result = await worker.scheduled({ cron, scheduledTime });
        assert.equal(result.outcome, "ok");
        assert.equal(await row(code), null);
        assert.equal(await row(oldDraft), null);
        assert.ok(await row(keptDraft));
        assert.ok(await row(keptClosed));
        assert.deepEqual(await receipt("test-reopen"), saved);
      }
      assert.deepEqual(await checkJson(await pay(code, "TEST-LIFE"), 200), {
        ...original,
        address: null,
      });
      assert.deepEqual(
        await checkJson(await pay(keptDraft, "test-life"), 409),
        { error: "transaction_already_used" },
      );
      assert.equal((await row(keptDraft)).end_date, null);
    },
  );

  await t.test(
    "renewals racing cleanup keep the page and receipt together",
    async () => {
      for (let round = 0; round < 6; round++) {
        const { code } = await draft(`race-${round}`);
        const transaction = `test-cleanup-race-${round}`;
        const raceDay = jakartaDay();
        await setEnd(code, daysAfter(raceDay, -30));

        const scheduledTime = new Date(
          `${daysAfter(raceDay, 1)}T00:00:00+07:00`,
        );
        const [payment, sweep] = await Promise.all([
          pay(code, transaction),
          worker.scheduled({ cron, scheduledTime }),
        ]);
        assert.equal(sweep.outcome, "ok");

        if (payment.status === 200) {
          const renewed = await checkJson(payment, 200);
          const saved = await receipt(transaction);
          assert.equal(saved.invitation_code, code);
          assert.equal(saved.end_date, renewed.end_date);
          assert.equal((await row(code)).end_date, renewed.end_date);
        } else {
          assert.deepEqual(await checkJson(payment, 404), notFound);
          assert.equal(await row(code), null);
          assert.equal(await receipt(transaction), null);
        }
      }
    },
  );

  await t.test(
    "admin fails closed with missing, short or incorrect credentials",
    async () => {
      for (const [setting, supplied] of [
        [undefined, token],
        ["too-short", "too-short"],
        [token, null],
        [token, wrongToken],
        [token, token + "A"],
      ]) {
        await app.restart(
          setting === undefined ? {} : { ADMIN_TOKEN: setting },
        );
        const response = await pay(unknownCode, "test-auth", {
          bearer: supplied,
        });
        assert.deepEqual(await checkJson(response, 401), {
          error: "unauthorized",
        });
        assert.equal(response.headers.get("www-authenticate"), "Bearer");
      }
    },
  );
});
