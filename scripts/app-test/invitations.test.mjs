// A customer makes an invitation and comes back to it with the private link.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  isAddress,
  isReserved,
  slug,
} from "../../apps/web/src/invitations/address.ts";
import { apiProblem } from "../../apps/web/src/invitations/api-problem.ts";
import { firstSave } from "../../apps/web/src/invitations/api.ts";
import { check } from "../../apps/web/src/invitations/wedding/check.ts";
import { emptyContent } from "../../apps/web/src/invitations/wedding/content.ts";
import { daysAfter, jakartaDay, threeMonthsAfter } from "./days.mjs";
import { checkHtml, checkJson } from "./responses.mjs";
import { codePattern, startApp } from "./start-app.mjs";
import { editKey, wedding, weddingDate, weddingYear } from "./wedding.mjs";

const webOut = new URL("../../apps/web/out/", import.meta.url);
const migrations = new URL("../../crates/store/migrations/", import.meta.url);
const version = (
  await readFile(new URL("../../apps/api/Cargo.toml", import.meta.url), "utf8")
).match(/^version = "([^"]+)"$/m)[1];
const unknownCode = "ZZZZZZZZZZZZZZZZZZZZ";
const notFound = { error: "not_found" };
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
const closedText = "Halaman ini sudah ditutup. Terima kasih sudah mampir.</h1>";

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

test("invitations", async (t) => {
  const app = await startApp(t, { migrate: false });
  const { server, worker, cron, at, api, create, save, read } = app;
  const { preview, guest, draft, pay, today } = app;

  await t.test(
    "reports a failed cleanup and an unready database safely",
    async () => {
      const worker = server.getWorker();
      server.clearLogs();
      const [unavailable, cleanupResult] = await Promise.all([
        api("/api/health"),
        worker.scheduled({ cron, scheduledTime: new Date() }),
      ]);
      assert.deepEqual(await checkJson(unavailable, 503), {
        version,
        database: false,
      });
      assert.equal(cleanupResult.outcome, "exception");
      assert.match(
        JSON.stringify(server.getLogs()),
        /Invitation cleanup failed/,
      );
      assert.match(
        await checkHtml(await guest("raka-nadia"), 503),
        /terjadi kesalahan[^]*<p lang="en">Sorry, something went wrong/,
      );

      await worker.applyD1Migrations("DB");
      assert.deepEqual(await checkJson(await api("/api/health"), 200), {
        version,
        database: true,
      });
      const badMethod = await api("/api/health", { method: "POST" });
      assert.equal(badMethod.headers.get("allow"), "GET");
      assert.deepEqual(await checkJson(badMethod, 405), {
        error: "method_not_allowed",
      });
    },
  );

  await app.migrate();
  const { db, row, receipt, setEnd, setChanged } = app;

  await t.test(
    "lives a full life: save, change, preview, pay, open, close, delete",
    async () => {
      const page = await draft("raka-nadia");
      const stored = await row(page.code);
      assert.equal(stored.last_changed_on, jakartaDay());
      assert.ok(
        !JSON.stringify(stored).includes(page.key),
        "the database holds only a hash of the key",
      );
      assert.match(stored.key_hash, /^[0-9a-f]{64}$/);

      // Reading and previewing do not move a draft's last change.
      await setChanged(page.code, daysAfter(today, -10));
      const loaded = await checkJson(await read(page.link), 200);
      assert.deepEqual(loaded, {
        code: page.code,
        address: "raka-nadia",
        revision: 0,
        content: wedding(),
        state: "draft",
        end_date: null,
      });
      const look = await checkHtml(await preview(page.link), 200);
      assert.match(look, /Akad Nikah/);
      assert.match(look, /class="count"[^>]*><p><b>\d+/);
      assert.doesNotMatch(look, /<script/);
      assert.equal(
        (await row(page.code)).last_changed_on,
        daysAfter(today, -10),
      );
      const draftGuest = await guest("raka-nadia");
      assert.equal(draftGuest.status, 404);
      await draftGuest.text();

      const changed = wedding((content) => {
        content.second = { ...content.first, name: "Resepsi", end: "" };
        content.second.start = "11:00";
      });
      assert.deepEqual(
        await checkJson(
          await save(page.link, 0, "raka-dan-nadia", changed),
          200,
        ),
        { address: "raka-dan-nadia", revision: 1 },
      );
      assert.equal((await row(page.code)).last_changed_on, jakartaDay());

      const paid = await checkJson(await pay(page.code, "life-1"), 200);
      assert.deepEqual(paid, {
        end_date: threeMonthsAfter(jakartaDay()),
        address: "raka-dan-nadia",
      });
      const html = await checkHtml(await guest("raka-dan-nadia"), 200);
      assert.match(
        html,
        /<title>Undangan Pernikahan Raka &amp; Nadia<\/title>/,
      );
      assert.match(html, /property="og:title"/);
      assert.match(
        html,
        new RegExp(`name="description" content="[^"]*12 Juni ${weddingYear}`),
      );
      assert.match(html, /name="description"/);
      assert.match(html, /name="robots" content="noindex, nofollow"/);
      assert.match(
        html,
        new RegExp(`data-until="${weddingDate}T09:00:00\\+07:00" hidden`),
      );
      for (const text of [
        "Hari Bahagia",
        "Raka Aditya Pranata".split(" ")[2],
        "Putra pertama dari Bapak Hendra &amp; Ibu Maya",
        "Resepsi",
        "11.00 WIB – selesai",
        "Terima Kasih",
        "Dibuat dengan Suraluna",
      ]) {
        assert.ok(html.includes(text), text);
      }
      for (const left of ["Kepada Yth", "Konfirmasi Kehadiran", "Ucapan"]) {
        assert.ok(!html.includes(left), left);
      }

      // Online: content may change, the address may not.
      const online = await checkJson(await read(page.link), 200);
      assert.equal(online.state, "online");
      assert.equal(online.end_date, paid.end_date);
      const refused = await checkJson(
        await save(page.link, online.revision, "raka-renamed", changed),
        422,
      );
      assert.deepEqual(Object.keys(refused.fields), ["address"]);
      assert.deepEqual(refused.fields.address, { code: "address_fixed" });
      changed.bride.call = "Nadya";
      await checkJson(
        await save(page.link, online.revision, "raka-dan-nadia", changed),
        200,
      );
      assert.match(
        await checkHtml(await guest("raka-dan-nadia"), 200),
        /Nadya/,
      );

      // Closed: guests see the closed page and nothing may change.
      await setEnd(page.code, daysAfter(today, -2));
      const closed = await checkHtml(await guest("raka-dan-nadia"), 410);
      assert.ok(closed.includes(closedText));
      assert.ok(!closed.includes("Nadya"));
      for (const response of [
        await read(page.link),
        await preview(page.link),
        await save(page.link, 2, "raka-dan-nadia", changed),
      ]) {
        assert.deepEqual(await checkJson(response, 410), {
          error: "invitation_closed",
        });
      }

      // Deleted: gone for everyone before cleanup, then from the database.
      await setEnd(page.code, daysAfter(today, -31));
      const gone = await guest("raka-dan-nadia");
      assert.equal(gone.status, 404);
      await gone.text();
      assert.deepEqual(await checkJson(await read(page.link), 404), notFound);
      const cleanup = await worker.scheduled({
        cron,
        scheduledTime: new Date(),
      });
      assert.equal(cleanup.outcome, "ok");
      assert.equal(await row(page.code), null);
      const everything = JSON.stringify([
        await db.prepare("SELECT * FROM invitations").all(),
        await db.prepare("SELECT * FROM payments").all(),
      ]);
      for (const text of ["Raka", "Nadya", "Kirana", "raka", stored.key_hash]) {
        assert.ok(!everything.includes(text), text);
      }
      assert.equal((await receipt("life-1")).invitation_code, page.code);
      assert.deepEqual(await checkJson(await pay(page.code, "life-1"), 200), {
        end_date: paid.end_date,
        address: null,
      });
      await draft("raka-dan-nadia");
    },
  );

  await t.test("refuses every field that breaks its limit", async () => {
    const long = (length) => "aaaa ".repeat(length).slice(0, length - 1) + "a";
    const event = {
      name: long(41),
      date: "2027-02-29",
      start: "25:00",
      end: "7pm",
      place: long(61),
      address: long(201),
      map: `https://maps.app.goo.gl/${"a".repeat(500)}`,
    };
    const person = { call: long(31), full: long(61), parents: long(121) };
    const content = {
      groom: person,
      bride: person,
      zone: "WIB",
      first: event,
      second: event,
    };
    const { fields } = await checkJson(await create(long(51), content), 422);
    const every = ["address"];
    for (const key of ["groom", "bride"]) {
      every.push(...Object.keys(person).map((part) => `${key}.${part}`));
    }
    for (const key of ["first", "second"]) {
      every.push(...Object.keys(event).map((part) => `${key}.${part}`));
    }
    assert.deepEqual(Object.keys(fields).sort(), every.sort());
    assert.deepEqual(fields["groom.call"], { code: "too_long", max: 30 });
    assert.deepEqual(fields["first.date"], { code: "invalid_date" });
    // The browser's checks say the same about what both of them check.
    const early = check(content, long(51));
    for (const [field, error] of Object.entries(early)) {
      assert.deepEqual(fields[field], error, field);
    }

    const oneWord = wedding((c) => (c.bride.full = "a".repeat(25)));
    const refused = await checkJson(await create("one-word", oneWord), 422);
    assert.deepEqual(refused.fields, check(oneWord, "one-word"));
    for (const bad of ["\u0000", "\u202e", "\u200b", "\n"]) {
      const result = await checkJson(
        await create(
          "characters",
          wedding((c) => (c.groom.call = `Ra${bad}ka`)),
        ),
        422,
      );
      assert.deepEqual(Object.keys(result.fields), ["groom.call"]);
    }
  });

  await t.test("reads strict JSON only, with a size limit", async () => {
    const good = JSON.stringify({
      address: "strict-body",
      content: wedding(),
    });
    const send = (body, headers) =>
      api("/api/invitations", {
        method: "POST",
        link: editKey(),
        body,
        headers,
      });
    for (const body of [
      "",
      "null",
      "[]",
      good.slice(0, -1),
      `${good} {}`,
      good.replace('"zone":"WIB"', '"zone":"WIB","extra":1'),
      good.replace('"zone":"WIB"', '"zone":"WIB","zone":"WIT"'),
      good.replace('"call":"Raka"', '"call":"Raka","call":"x"'),
      good.replace('"call":"Raka"', '"call":1'),
      good.replace(
        /"bride":\{[^}]*\}/,
        '"bride":["Nadia","Nadia Kirana Putri",""]',
      ),
      good.replace('"language":"id"', '"language":"fr"'),
    ]) {
      assert.deepEqual(
        await checkJson(await send(body), 400),
        { error: "invalid_json" },
        body.slice(0, 80),
      );
    }
    for (const link of [undefined, "short", "A".repeat(32)]) {
      assert.deepEqual(
        await checkJson(
          await api("/api/invitations", { method: "POST", body: good, link }),
          400,
        ),
        { error: "invalid_edit_key" },
      );
    }
    assert.deepEqual(
      await checkJson(await send(good, { "Content-Type": "text/plain" }), 415),
      { error: "unsupported_media_type" },
    );
    assert.deepEqual(
      await checkJson(await send(good + " ".repeat(16 * 1024)), 413),
      { error: "body_too_large" },
    );
    const streamed = await fetch(at("/api/invitations"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      duplex: "half",
      body: new ReadableStream({
        start(controller) {
          for (let part = 0; part < 3; part += 1) {
            controller.enqueue(new TextEncoder().encode(" ".repeat(8000)));
          }
          controller.close();
        },
      }),
    });
    assert.deepEqual(await checkJson(streamed, 413), {
      error: "body_too_large",
    });
    await draft("strict-body");
    const method = await api("/api/invitations", { method: "DELETE" });
    assert.equal(method.headers.get("allow"), "GET, POST, PUT");
    await checkJson(method, 405);
  });

  await t.test(
    "keeps site paths and taken addresses free of pages",
    async () => {
      const paths = (await readdir(webOut))
        .map((name) => name.replace(/\.html$/, ""))
        .filter((name) => /^(?=.{3,50}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(name));
      for (const path of ["404", "create", "edit", "brand", "themes"]) {
        assert.ok(paths.includes(path), path);
      }
      for (const address of [
        ...new Set([...paths, "www", "api", "admin", "mail", "app", "help"]),
        "status",
        "suraluna",
        "buat",
        "ubah",
        "taman",
      ]) {
        const result = await checkJson(await create(address), 422);
        assert.deepEqual(
          result.fields.address,
          { code: "address_reserved" },
          address,
        );
      }

      // The language paths are too short to be an address.
      for (const address of ["en", "id"]) {
        const result = await checkJson(await create(address), 422);
        assert.deepEqual(result.fields.address, { code: "address_format" });
      }

      await draft("dewi-bima");
      const taken = await checkJson(await create("dewi-bima"), 409);
      assert.equal(taken.error, "address_taken");
      assert.equal(taken.suggestion, `dewi-bima-${weddingYear}`);
      await draft(taken.suggestion);
      const again = await checkJson(await create("dewi-bima"), 409);
      assert.equal(again.suggestion, "dewi-bima-2");

      // Changing to a taken address is refused the same way.
      const other = await draft("sari-tono");
      const moved = await checkJson(
        await save(other.link, 0, "dewi-bima"),
        409,
      );
      assert.equal(moved.error, "address_taken");
      assert.equal((await row(other.code)).address, "sari-tono");
      assert.equal((await row(other.code)).revision, 0);

      // A page that is due for removal no longer holds its address.
      await setChanged(other.code, daysAfter(today, -31));
      await draft("sari-tono");
      assert.equal(await row(other.code), null);
    },
  );

  await t.test("gives one address to one of simultaneous saves", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => create("contested")),
    );
    assert.deepEqual(
      results.map((response) => response.status).sort(),
      [201, 409, 409, 409, 409],
    );
    await Promise.all(results.map((response) => response.text()));
    const { count } = await db
      .prepare(
        "SELECT COUNT(*) AS count FROM invitations WHERE address = 'contested'",
      )
      .first();
    assert.equal(count, 1);
  });

  await t.test(
    "the browser recovers a lost first answer with the same or changed text",
    async (t) => {
      for (const changed of [false, true]) {
        const key = editKey();
        const address = changed ? "lost-changed" : "lost-same";
        const body = { address, content: wedding() };
        const request = globalThis.fetch;
        const calls = [];
        const fetch = t.mock.method(
          globalThis,
          "fetch",
          async (path, options) => {
            if (path !== "/api/invitations") return request(path, options);
            calls.push(options.method);
            const response = await request(at(path), options);
            if (calls.length === 1) {
              await checkJson(response, 201);
              throw new Error("Lost response");
            }
            return response;
          },
        );
        let link;
        const received = (value) => {
          link = value;
        };
        try {
          await assert.rejects(firstSave(body, key, received), /Lost response/);
          assert.equal(link, undefined);
          if (changed) body.content.groom.call = "Rakha";
          const answer = await firstSave(body, key, received);
          assert.equal(answer.status, 200);
          assert.equal(answer.revision, changed ? 1 : 0);
          assert.deepEqual(
            calls,
            changed ? ["POST", "POST", "PUT"] : ["POST", "POST"],
          );
          const saved = await checkJson(await read(link), 200);
          assert.equal(saved.content.groom.call, body.content.groom.call);
        } finally {
          fetch.mock.restore();
        }
      }
    },
  );

  await t.test(
    "simultaneous first saves agree and late repeats leave edits and the link intact",
    async () => {
      const key = editKey();
      const responses = await Promise.all([
        create("same-first-save", wedding(), key),
        create("same-first-save", wedding(), key),
      ]);
      assert.deepEqual(
        responses.map(({ status }) => status).sort(),
        [200, 201],
      );
      const [first, second] = await Promise.all(responses.map((r) => r.json()));
      assert.equal(first.code, second.code);
      assert.equal(first.revision, 0);
      assert.equal(second.revision, 0);
      const link = `${first.code}.${key}`;
      const changed = wedding((c) => (c.groom.call = "Rakha"));
      await checkJson(await save(link, 0, "renamed-first-save", changed), 200);
      await setChanged(first.code, daysAfter(today, -3));
      const before = await row(first.code);
      const late = await checkJson(
        await create("same-first-save", wedding(), key),
        200,
      );
      assert.equal(late.revision, 1);
      assert.equal(late.address, "renamed-first-save");
      assert.equal(late.matches, false);
      assert.deepEqual(await row(first.code), before);
      const published = await checkJson(
        await pay(first.code, "replayed-first-save"),
        200,
      );
      const after = await checkJson(
        await create("same-first-save", wedding(), key),
        200,
      );
      assert.deepEqual(after, { ...late, end_date: published.end_date });
      assert.equal(
        (await checkJson(await read(link), 200)).content.groom.call,
        "Rakha",
      );
      assert.deepEqual(
        await checkJson(await save(link, 0, "same-first-save"), 409),
        { error: "conflict" },
      );
    },
  );

  await t.test("answers a wrong key like an unknown page", async () => {
    const page = await draft("private");
    const other = await draft("private-other");
    for (const link of [
      `${page.code}.${"0".repeat(32)}`,
      `${page.code}.${other.key}`,
      `${unknownCode}.${page.key}`,
      `${page.code}`,
      `${page.code}.${page.key.toUpperCase()}`,
      undefined,
    ]) {
      for (const response of [
        await read(link),
        await preview(link),
        await save(link, 0, "stolen"),
      ]) {
        assert.deepEqual(await checkJson(response, 404), notFound, link);
      }
    }
    assert.equal((await row(page.code)).address, "private");
    assert.equal((await row(page.code)).revision, 0);
  });

  await t.test("does not let an old tab overwrite newer content", async () => {
    const page = await draft("two-tabs");
    const named = (call) => wedding((c) => (c.groom.call = call));
    await checkJson(await save(page.link, 0, "two-tabs", named("Newer")), 200);
    await setChanged(page.code, daysAfter(today, -3));
    assert.deepEqual(
      await checkJson(
        await save(page.link, 0, "two-tabs", named("Older")),
        409,
      ),
      { error: "conflict" },
    );
    let current = await checkJson(await read(page.link), 200);
    assert.equal(current.content.groom.call, "Newer");
    assert.equal((await row(page.code)).last_changed_on, daysAfter(today, -3));

    const pair = await Promise.all([
      save(page.link, 1, "two-tabs", named("First")),
      save(page.link, 1, "two-tabs", named("Second")),
    ]);
    assert.deepEqual(
      pair.map((response) => response.status).sort(),
      [200, 409],
    );
    await Promise.all(pair.map((response) => response.text()));
    current = await checkJson(await read(page.link), 200);
    assert.equal(current.revision, 2);
  });
});
