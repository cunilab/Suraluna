import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";

const apiRoot = fileURLToPath(new URL("../apps/api/", import.meta.url));
const token = randomBytes(32).toString("hex");
const wrongToken = randomBytes(32).toString("hex");
const codePattern = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{20}$/;
const unknown = "ZZZZZZZZZZZZZZZZZZZZ";
const notFound = { error: "not_found" };

async function isolatedConfig(t) {
  const wranglerState = join(apiRoot, ".wrangler");
  await mkdir(wranglerState, { recursive: true });
  const directory = await mkdtemp(join(wranglerState, "app-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = JSON.parse(
    await readFile(join(apiRoot, "wrangler.json"), "utf8"),
  );
  // Reuse the release build and keep local .dev.vars out of the harness.
  delete config.build;
  config.main = resolve(apiRoot, config.main);
  config.assets.directory = resolve(apiRoot, config.assets.directory);
  for (const db of config.d1_databases) {
    db.migrations_dir = resolve(apiRoot, db.migrations_dir);
  }
  const path = join(directory, "wrangler.json");
  await writeFile(path, JSON.stringify(config));
  return { path, cron: config.triggers.crons[0] };
}

const version = (
  await readFile(new URL("../apps/api/Cargo.toml", import.meta.url), "utf8")
).match(/^version = "([^"]+)"$/m)[1];

function checkHeaders(response) {
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /frame-ancestors 'none'/,
  );
  assert.equal(
    response.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
}

function checkJson(response, status) {
  assert.equal(response.status, status);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^application\/json\b/,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  checkHeaders(response);
  return response.json();
}

function jakartaDay(ms = Date.now()) {
  return new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
}

function daysAfter(date, days) {
  const instant = new Date(`${date}T00:00:00Z`);
  instant.setUTCDate(instant.getUTCDate() + days);
  return instant.toISOString().slice(0, 10);
}

function threeMonthsAfter(date) {
  const instant = new Date(`${date}T00:00:00Z`);
  const day = instant.getUTCDate();
  instant.setUTCDate(1);
  instant.setUTCMonth(instant.getUTCMonth() + 3);
  const lastDay = new Date(instant);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  instant.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  return instant.toISOString().slice(0, 10);
}

test("the built Suraluna app runs as one local Worker", async (t) => {
  const { path: configPath, cron } = await isolatedConfig(t);
  const server = createTestHarness({ workers: [{ configPath }] });
  t.after(() => server.close());
  let { url } = await server.listen();

  async function adminRequest(
    path = "",
    { bearer = token, body = "{}", method = "POST" } = {},
  ) {
    return fetch(new URL(`/api/admin/pages${path}`, url), {
      method,
      headers: {
        ...(bearer !== null && { Authorization: `Bearer ${bearer}` }),
        "Content-Type": "application/json",
      },
      body: method === "POST" ? body : undefined,
    });
  }

  async function draft() {
    const { code } = await checkJson(await adminRequest(), 201);
    assert.match(code, codePattern);
    return code;
  }

  function pay(code, transaction, options) {
    return adminRequest(`/${code}/payments`, {
      body: JSON.stringify({ transaction_number: transaction }),
      ...options,
    });
  }

  function page(code) {
    return fetch(new URL(`/api/pages/${code}`, url));
  }

  await t.test(
    "serves the Indonesian homepage with a disabled button and security headers",
    async () => {
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/);
      checkHeaders(response);
      const html = await response.text();
      assert.match(html, /<html lang="id"/);
      assert.match(html, /Mau kirim apa hari ini\?/);
      assert.match(
        html,
        /<button[^>]+\bdisabled=""[^>]*>Segera hadir<\/button>/,
      );
      assert.match(html, /\/brand\/suraluna-wide-colour-for-light\.svg/);
      const logo = await fetch(
        new URL("/brand/suraluna-wide-colour-for-light.svg", url),
      );
      assert.equal(logo.status, 200);
      assert.match(logo.headers.get("content-type") ?? "", /^image\/svg\+xml/);
      await logo.body.cancel();
    },
  );

  await t.test(
    "serves a real HTML 404 for unknown pages and JSON 404s for API paths",
    async () => {
      const page = await fetch(new URL("/tidak/ada", url), {
        headers: { Accept: "text/html" },
      });
      assert.equal(page.status, 404);
      assert.match(page.headers.get("content-type") ?? "", /^text\/html\b/);
      checkHeaders(page);
      assert.match(await page.text(), /Halaman tidak ditemukan/);

      for (const path of ["/api", "/api/tidak-ada"]) {
        const api = await fetch(new URL(path, url), {
          headers: { Accept: "text/html" },
        });
        assert.deepEqual(await checkJson(api, 404), { error: "not_found" });
      }
    },
  );

  await t.test(
    "reports a failed cleanup while health requests stay available",
    async () => {
      const healthUrl = new URL("/api/health", url);
      const worker = server.getWorker();
      server.clearLogs();
      const [unavailable, cleanupResult] = await Promise.all([
        fetch(healthUrl),
        worker.scheduled({ cron, scheduledTime: new Date() }),
      ]);
      assert.deepEqual(await checkJson(unavailable, 503), {
        version,
        database: false,
      });

      assert.equal(cleanupResult.outcome, "exception");
      assert.match(JSON.stringify(server.getLogs()), /Page cleanup failed/);
      await worker.applyD1Migrations("DB");
      const healthy = await fetch(healthUrl);
      assert.deepEqual(await checkJson(healthy, 200), {
        version,
        database: true,
      });

      const badMethod = await fetch(healthUrl, { method: "POST" });
      assert.equal(badMethod.headers.get("allow"), "GET");
      assert.deepEqual(await checkJson(badMethod, 405), {
        error: "method_not_allowed",
      });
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
        if (setting !== undefined) {
          await server.update({
            workers: [{ configPath, secrets: { ADMIN_TOKEN: setting } }],
          });
          ({ url } = await server.listen());
        }
        for (const response of [
          await adminRequest("", { bearer: supplied }),
          await pay(unknown, "test-auth", { bearer: supplied }),
        ]) {
          assert.deepEqual(await checkJson(response, 401), {
            error: "unauthorized",
          });
          assert.equal(response.headers.get("www-authenticate"), "Bearer");
        }
      }
    },
  );

  const worker = server.getWorker();
  await worker.applyD1Migrations("DB");
  const { DB: db } = await worker.getEnv();
  const today = jakartaDay();
  const dates = (code) =>
    db
      .prepare("SELECT last_changed_on, end_date FROM pages WHERE code = ?")
      .bind(code)
      .first();
  const receipt = (transaction) =>
    db
      .prepare("SELECT * FROM payments WHERE transaction_number = ?")
      .bind(transaction)
      .first();
  const setEnd = (code, end) =>
    db
      .prepare("UPDATE pages SET end_date = ? WHERE code = ?")
      .bind(end, code)
      .run();
  const setChanged = (code, changed) =>
    db
      .prepare("UPDATE pages SET last_changed_on = ? WHERE code = ?")
      .bind(changed, code)
      .run();

  await t.test(
    "rejects malformed JSON, unknown fields and oversized streams",
    async () => {
      const code = await draft();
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
        await checkJson(
          await adminRequest("", { body: '{"extra":true}' }),
          400,
        ),
        {
          error: "invalid_json",
        },
      );
      assert.deepEqual(
        await checkJson(await adminRequest("", { body: "[]" }), 400),
        {
          error: "invalid_json",
        },
      );
      const streaming = await fetch(
        new URL(`/api/admin/pages/${code}/payments`, url),
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          duplex: "half",
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(" ".repeat(600)));
              controller.enqueue(new TextEncoder().encode(" ".repeat(600)));
              controller.close();
            },
          }),
        },
      );
      assert.deepEqual(await checkJson(streaming, 413), {
        error: "body_too_large",
      });
      assert.equal((await dates(code)).end_date, null);
      assert.deepEqual(await checkJson(await page(code), 404), notFound);
      assert.deepEqual(
        await checkJson(await pay(unknown, "test-unknown"), 404),
        notFound,
      );
      const wrongMethod = await adminRequest("", { method: "GET" });
      assert.deepEqual(await checkJson(wrongMethod, 405), {
        error: "method_not_allowed",
      });
      assert.equal(wrongMethod.headers.get("allow"), "POST");
    },
  );

  await t.test(
    "publishes once per payment and extends for distinct concurrent payments",
    async () => {
      const code = await draft();
      const other = await draft();
      assert.notEqual(code, other);
      assert.deepEqual(await checkJson(await page(code), 404), notFound);
      assert.deepEqual(await checkJson(await page(unknown), 404), notFound);

      const earliest = Date.now();
      const pair = await Promise.all([
        pay(code, "test-first"),
        pay(code, "test-first"),
      ]);
      const original = await checkJson(pair[0], 200);
      assert.deepEqual(await checkJson(pair[1], 200), original);
      const saved = await receipt("test-first");
      assert.equal(saved.page_code, code);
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
      assert.deepEqual(await checkJson(await page(code), 200), original);
      const count = await db
        .prepare("SELECT COUNT(*) AS count FROM payments WHERE page_code = ?")
        .bind(code)
        .first();
      assert.equal(count.count, 1);
      assert.deepEqual(await checkJson(await pay(other, "TEST-FIRST"), 409), {
        error: "transaction_already_used",
      });
      assert.equal((await dates(other)).end_date, null);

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
      assert.deepEqual(await checkJson(await page(code), 200), {
        end_date: secondRenewal,
      });
      assert.deepEqual(
        await checkJson(await pay(code, "test-first"), 200),
        original,
      );
      assert.deepEqual(await receipt("test-first"), saved);

      const contenders = await Promise.all([
        pay(other, "test-shared"),
        pay(code, "test-shared"),
      ]);
      const shared = await receipt("test-shared");
      assert.deepEqual(
        await checkJson(contenders[0], shared.page_code === other ? 200 : 409),
        shared.page_code === other
          ? { end_date: shared.end_date }
          : { error: "transaction_already_used" },
      );
      assert.deepEqual(
        await checkJson(contenders[1], shared.page_code === code ? 200 : 409),
        shared.page_code === code
          ? { end_date: shared.end_date }
          : { error: "transaction_already_used" },
      );
    },
  );

  await t.test(
    "rolls back the receipt when the associated page update fails",
    async () => {
      const code = await draft();
      server.clearLogs();
      await db
        .prepare(
          `CREATE TRIGGER reject_test_update BEFORE UPDATE OF end_date ON pages
       BEGIN SELECT RAISE(ABORT, 'forced test failure'); END`,
        )
        .run();
      try {
        assert.deepEqual(await checkJson(await pay(code, "test-retry"), 503), {
          error: "unavailable",
        });
        assert.equal(await receipt("test-retry"), null);
        assert.equal((await dates(code)).end_date, null);
      } finally {
        await db.prepare("DROP TRIGGER reject_test_update").run();
      }
      const restored = await checkJson(await pay(code, "test-retry"), 200);
      assert.deepEqual(await checkJson(await page(code), 200), restored);
      const logs = JSON.stringify(server.getLogs());
      assert.match(logs, /API request failed \(\w+\)/);
      for (const value of [code, token, "test-retry", "forced test failure"]) {
        assert.ok(
          !logs.includes(value),
          "Worker logs must omit sensitive values and raw errors",
        );
      }
    },
  );

  await t.test(
    "closes and hides overdue pages before cron and sweeps twice safely",
    async () => {
      const code = await draft();
      const oldDraft = await draft();
      const keptDraft = await draft();
      const keptClosed = await draft();
      const original = await checkJson(await pay(code, "test-life"), 200);
      await setEnd(code, daysAfter(today, -2));
      assert.deepEqual(await checkJson(await page(code), 410), {
        error: "page_closed",
      });
      const reopened = await checkJson(await pay(code, "test-reopen"), 200);
      const saved = await receipt("test-reopen");
      assert.equal(
        reopened.end_date,
        threeMonthsAfter(jakartaDay(saved.confirmed_at_ms)),
      );
      assert.deepEqual(await checkJson(await page(code), 200), reopened);

      await setEnd(code, daysAfter(today, -31));
      await setChanged(oldDraft, daysAfter(today, -31));
      await setChanged(keptDraft, daysAfter(today, -30));
      await checkJson(await pay(keptClosed, "test-kept"), 200);
      await setEnd(keptClosed, daysAfter(today, -30));
      assert.ok(await dates(code));
      assert.ok(await dates(oldDraft));
      assert.deepEqual(await checkJson(await page(code), 404), notFound);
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
        assert.equal(await dates(code), null);
        assert.equal(await dates(oldDraft), null);
        assert.ok(await dates(keptDraft));
        assert.ok(await dates(keptClosed));
        assert.deepEqual(await receipt("test-reopen"), saved);
      }
      assert.deepEqual(await checkJson(await page(code), 404), notFound);
      assert.deepEqual(
        await checkJson(await pay(code, "TEST-LIFE"), 200),
        original,
      );
      assert.deepEqual(
        await checkJson(await pay(keptDraft, "test-life"), 409),
        {
          error: "transaction_already_used",
        },
      );
      assert.equal((await dates(keptDraft)).end_date, null);
    },
  );

  await t.test(
    "renewals racing cleanup keep the page and receipt together",
    async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        const code = await draft();
        const transaction = `test-cleanup-race-${attempt}`;
        const raceDay = jakartaDay();
        await setEnd(code, daysAfter(raceDay, -30));
        assert.deepEqual(await checkJson(await page(code), 410), {
          error: "page_closed",
        });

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
          assert.equal(saved.page_code, code);
          assert.equal(saved.end_date, renewed.end_date);
          assert.deepEqual(await checkJson(await page(code), 200), renewed);
        } else {
          assert.deepEqual(await checkJson(payment, 404), notFound);
          assert.equal(await dates(code), null);
          assert.equal(await receipt(transaction), null);
          assert.deepEqual(await checkJson(await page(code), 404), notFound);
        }
      }
    },
  );
});
