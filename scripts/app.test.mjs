import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { get } from "node:http";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import {
  check,
  dayAfterClosing,
  emptyContent,
  offerEnd,
  slug,
  suggestAddress,
} from "../apps/web/src/invitations/wedding/rules.ts";

const apiRoot = fileURLToPath(new URL("../apps/api/", import.meta.url));
const webOut = new URL("../apps/web/out/", import.meta.url);
const migrations = new URL("../crates/store/migrations/", import.meta.url);
const token = randomBytes(32).toString("hex");
const wrongToken = randomBytes(32).toString("hex");
const codePattern = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{20}$/;
const unknownCode = "ZZZZZZZZZZZZZZZZZZZZ";
const notFound = { error: "not_found" };
const closedText = "Halaman ini sudah ditutup. Terima kasih sudah mampir.</h1>";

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

async function checkJson(response, status) {
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  assert.match(
    response.headers.get("content-type") ?? "",
    /^application\/json\b/,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  checkHeaders(response);
  return body;
}

/** A page made by the Worker for a guest, with its strict policy. */
async function checkHtml(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  checkHeaders(response);
  const policy = response.headers.get("content-security-policy");
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /script-src 'self';/);
  assert.doesNotMatch(policy, /unsafe/);
  const html = await response.text();
  // The policy above would block these, so the page must not depend on them.
  assert.doesNotMatch(html, /<style|<[^>]+\sstyle=|<[^>]+\son\w+=/i);
  assert.equal(
    (html.match(/<script/g) ?? []).length,
    (html.match(/<script src="\/taman\/countdown\.js" defer><\/script>/g) ?? [])
      .length,
  );
  return html;
}

/** A browser navigation. `fetch` cannot send this header. */
function navigate(url) {
  return new Promise((done, fail) => {
    get(
      url,
      { headers: { Accept: "text/html", "Sec-Fetch-Mode": "navigate" } },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (body += chunk));
        response.on("end", () =>
          done({
            status: response.statusCode,
            body,
            headers: response.headers,
          }),
        );
      },
    ).on("error", fail);
  });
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

function wedding(change = () => {}) {
  const content = {
    groom: {
      call: "Raka",
      full: "Raka Aditya Pranata",
      parents: "Putra pertama dari Bapak Hendra & Ibu Maya",
    },
    bride: { call: "Nadia", full: "Nadia Kirana Putri", parents: "" },
    zone: "WIB",
    first: {
      name: "Akad Nikah",
      date: "2027-06-12",
      start: "09:00",
      end: "10:00",
      place: "Balai Kirana Wening",
      address: "Jalan Taman Kirana No. 12\nBandung",
      map: "",
    },
    second: null,
  };
  change(content);
  return content;
}

const attempt = () => randomBytes(16).toString("hex");

test("the browser makes sensible addresses and the same checks", () => {
  assert.equal(suggestAddress("Raka", "Nadia"), "raka-nadia");
  assert.equal(slug("  André  & Zoë! "), "andre-zoe");
  assert.equal(
    slug("Nur'aini Đỗ Søren Łukasz ß"),
    "nuraini-do-soren-lukasz-ss",
  );
  assert.equal(slug("İpek 新 ✿"), "ipek");
  assert.equal(slug(`${"a".repeat(49)} b`), "a".repeat(49));
  for (const [start, end] of [
    ["2026-07-15", "2026-10-15"],
    ["2026-11-30", "2027-02-28"],
    ["2027-11-30", "2028-02-29"],
    ["2026-01-31", "2026-04-30"],
  ]) {
    assert.equal(offerEnd(start), end);
  }
  const content = wedding();
  assert.equal(dayAfterClosing(content, "2027-06-12"), null);
  assert.equal(dayAfterClosing(content, "2027-06-11"), "2027-06-12");
  content.second = { ...content.first, date: "2027-03-01" };
  assert.equal(dayAfterClosing(content, "2027-02-01"), "2027-03-01");
  assert.deepEqual(check(content, "raka-nadia"), {});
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

test("a database from step 2 keeps its pages after the upgrade", async () => {
  const db = new DatabaseSync(":memory:");
  const files = (await readdir(migrations)).sort();
  const run = async (file) =>
    db.exec(await readFile(new URL(file, migrations), "utf8"));
  for (const file of files.filter((file) => file < "0003")) await run(file);
  db.exec(`INSERT INTO pages VALUES ('A', '2027-01-01', NULL),
           ('B', '2027-01-01', '2027-04-01')`);
  for (const file of files.filter((file) => file >= "0003")) await run(file);
  assert.deepEqual(
    db
      .prepare("SELECT code, end_date, address, revision FROM pages")
      .all()
      .map((row) => ({ ...row })),
    [
      { code: "A", end_date: null, address: null, revision: 0 },
      { code: "B", end_date: "2027-04-01", address: null, revision: 0 },
    ],
  );
});

test("the built Suraluna app runs as one local Worker", async (t) => {
  const { path: configPath, cron } = await isolatedConfig(t);
  const server = createTestHarness({ workers: [{ configPath }] });
  t.after(() => server.close());
  let { url } = await server.listen();

  const at = (path) => new URL(path, url);
  const api = (path, { link, body, method = "GET", headers = {} } = {}) =>
    fetch(at(path), {
      method,
      headers: {
        ...(link && { Authorization: `Bearer ${link}` }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...headers,
      },
      body:
        body === undefined || typeof body === "string"
          ? body
          : JSON.stringify(body),
    });
  const create = (address, content = wedding(), token = attempt()) =>
    api("/api/page", {
      method: "POST",
      body: { address, attempt: token, content },
    });
  const save = (link, revision, address, content = wedding()) =>
    api("/api/page", {
      method: "PUT",
      link,
      body: { address, revision, content },
    });
  const read = (link) => api("/api/page", { link });
  const preview = (link) => api("/api/page/preview", { link });
  const guest = (address) => fetch(at(`/${address}`), { redirect: "manual" });

  async function draft(address = `uji-${attempt().slice(0, 12)}`, content) {
    const page = await checkJson(await create(address, content), 201);
    assert.match(page.code, codePattern);
    assert.match(page.key, /^[0-9a-f]{32}$/);
    assert.equal(page.revision, 0);
    return { ...page, link: `${page.code}.${page.key}` };
  }

  function pay(code, transaction, options = {}) {
    const { bearer = token, body } = options;
    return api(`/api/admin/pages/${code}/payments`, {
      method: "POST",
      link: bearer,
      body: body ?? JSON.stringify({ transaction_number: transaction }),
      ...(options.method && { method: options.method, body: undefined }),
    });
  }

  await t.test(
    "serves the homepage, the form and the edit page with security headers",
    async () => {
      for (const [path, text] of [
        ["/", /<a[^>]+href="\/buat"[^>]*>Buat undangan<\/a>/],
        ["/buat", /Nama panggilan/],
        ["/ubah", /Memuat halaman/],
      ]) {
        const response = await fetch(at(path));
        assert.equal(response.status, 200, path);
        assert.match(
          response.headers.get("content-type") ?? "",
          /^text\/html\b/,
        );
        checkHeaders(response);
        const html = await response.text();
        assert.match(html, /<html lang="id"/);
        assert.match(html, text, path);
      }
    },
  );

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
      assert.match(JSON.stringify(server.getLogs()), /Page cleanup failed/);
      assert.match(
        await checkHtml(await guest("raka-nadia"), 503),
        /terjadi kesalahan/,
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

  const worker = server.getWorker();
  await worker.applyD1Migrations("DB");
  const { DB: db } = await worker.getEnv();
  const today = jakartaDay();
  const row = (code) =>
    db.prepare("SELECT * FROM pages WHERE code = ?").bind(code).first();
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

  await t.test("has no admin route for drafts any more", async () => {
    for (const path of [
      "/api",
      "/api/tidak-ada",
      "/api/admin/pages",
      `/api/pages/${unknownCode}`,
    ]) {
      const response = await api(path, { link: token });
      assert.deepEqual(await checkJson(response, 404), notFound, path);
    }
  });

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
      assert.match(html, /name="description" content="[^"]*12 Juni 2027/);
      assert.match(html, /name="robots" content="noindex, nofollow"/);
      assert.match(html, /data-until="2027-06-12T09:00:00\+07:00" hidden/);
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
      const opened = await navigate(at("/raka-dan-nadia"));
      assert.equal(opened.status, 200, "a browser navigation reaches the page");
      const head = await fetch(at("/raka-dan-nadia"), { method: "HEAD" });
      assert.equal(head.status, 200);
      const posted = await fetch(at("/raka-dan-nadia"), { method: "POST" });
      assert.equal(posted.status, 405);
      assert.equal(posted.headers.get("allow"), "GET, HEAD");

      // Online: content may change, the address may not.
      const online = await checkJson(await read(page.link), 200);
      assert.equal(online.state, "online");
      assert.equal(online.end_date, paid.end_date);
      const refused = await checkJson(
        await save(page.link, online.revision, "raka-baru", changed),
        422,
      );
      assert.deepEqual(Object.keys(refused.fields), ["address"]);
      assert.match(refused.fields.address, /tidak bisa diubah/);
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
          error: "page_closed",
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
        await db.prepare("SELECT * FROM pages").all(),
        await db.prepare("SELECT * FROM payments").all(),
      ]);
      for (const text of [
        "Raka",
        "Nadya",
        "Kirana",
        "raka",
        stored.key_hash,
        stored.attempt_hash,
      ]) {
        assert.ok(!everything.includes(text), text);
      }
      assert.equal((await receipt("life-1")).page_code, page.code);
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
    assert.ok(Object.values(fields).every((message) => message.length > 5));
    // The browser's checks say the same about what both of them check.
    const early = check(content, long(51));
    for (const [field, message] of Object.entries(early)) {
      assert.equal(fields[field], message, field);
    }

    const oneWord = wedding((c) => (c.bride.full = "a".repeat(25)));
    const refused = await checkJson(await create("satu-kata", oneWord), 422);
    assert.deepEqual(refused.fields, check(oneWord, "satu-kata"));
    for (const bad of ["\u0000", "\u202e", "\u200b", "\n"]) {
      const result = await checkJson(
        await create(
          "karakter",
          wedding((c) => (c.groom.call = `Ra${bad}ka`)),
        ),
        422,
      );
      assert.deepEqual(Object.keys(result.fields), ["groom.call"]);
    }
  });

  await t.test("shows HTML and script in any field as plain text", async () => {
    const attack = `"><script>a()</script>`;
    const content = wedding((c) => {
      for (const person of [c.groom, c.bride]) {
        person.call = person.full = person.parents = attack;
      }
      c.first.name = c.first.place = c.first.address = attack;
      c.second = { ...c.first, place: `${attack}'`, date: "2027-06-13" };
    });
    const page = await draft("serangan", content);
    await checkJson(await pay(page.code, "attack-1"), 200);
    for (const html of [
      await checkHtml(await guest("serangan"), 200),
      await checkHtml(await preview(page.link), 200),
    ]) {
      assert.ok(!html.includes("<script>"));
      assert.ok(!html.includes(`"><script`));
      assert.ok(html.includes("&quot;&gt;&lt;script&gt;a()&lt;/script&gt;"));
      assert.match(html, /<title>[^<]*&lt;/);
      assert.match(html, /name="description" content="[^"<>]*&lt;/);
    }
    for (const field of ["date", "start", "end", "map"]) {
      const result = await checkJson(
        await create(
          "serangan-2",
          wedding((c) => (c.first[field] = attack)),
        ),
        422,
      );
      assert.deepEqual(Object.keys(result.fields), [`first.${field}`]);
    }
    for (const address of [attack, "a/b", "a%2f", "../buat"]) {
      const result = await checkJson(await create(address), 422);
      assert.deepEqual(Object.keys(result.fields), ["address"]);
    }
    const zone = wedding((c) => (c.zone = attack));
    assert.deepEqual(await checkJson(await create("serangan-3", zone), 400), {
      error: "invalid_json",
    });
  });

  await t.test("accepts only https links to Google Maps", async () => {
    for (const map of [
      "http://maps.app.goo.gl/x",
      "javascript:alert(1)",
      "https://example.com/maps",
      "https://www.google.com/url?q=https://example.com",
      "https://maps.google.com@example.com/",
    ]) {
      const result = await checkJson(
        await create(
          "peta-salah",
          wedding((c) => (c.first.map = map)),
        ),
        422,
      );
      assert.deepEqual(Object.keys(result.fields), ["first.map"], map);
    }
    const map = "https://maps.app.goo.gl/AbC123?g_st=iw&utm=1";
    const page = await draft(
      "peta-benar",
      wedding((c) => (c.first.map = map)),
    );
    const html = await checkHtml(await preview(page.link), 200);
    assert.ok(html.includes(`href="${map.replace("&", "&amp;")}"`));
  });

  await t.test("reads strict JSON only, with a size limit", async () => {
    const good = JSON.stringify({
      address: "ketat",
      attempt: attempt(),
      content: wedding(),
    });
    const send = (body, headers) =>
      api("/api/page", { method: "POST", body, headers });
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
      good.replace(/"attempt":"\w+"/, '"attempt":"pendek"'),
    ]) {
      assert.deepEqual(
        await checkJson(await send(body), 400),
        { error: "invalid_json" },
        body.slice(0, 80),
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
    const streamed = await fetch(at("/api/page"), {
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
    await draft("ketat");
    const method = await api("/api/page", { method: "DELETE" });
    assert.equal(method.headers.get("allow"), "GET, POST, PUT");
    await checkJson(method, 405);
  });

  await t.test(
    "keeps site paths and taken addresses free of pages",
    async () => {
      const paths = (await readdir(webOut))
        .map((name) => name.replace(/\.html$/, ""))
        .filter((name) => /^(?=.{3,50}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(name));
      for (const path of ["404", "buat", "ubah", "brand", "taman"]) {
        assert.ok(paths.includes(path), path);
      }
      for (const address of [
        ...new Set([...paths, "www", "api", "admin", "mail", "app", "help"]),
        "status",
        "suraluna",
      ]) {
        const result = await checkJson(await create(address), 422);
        assert.match(result.fields.address, /dipakai sistem/, address);
      }

      await draft("dewi-bima");
      const taken = await checkJson(await create("dewi-bima"), 409);
      assert.equal(taken.error, "address_taken");
      assert.equal(taken.suggestion, "dewi-bima-2027");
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
      Array.from({ length: 5 }, () => create("rebutan")),
    );
    assert.deepEqual(
      results.map((response) => response.status).sort(),
      [201, 409, 409, 409, 409],
    );
    await Promise.all(results.map((response) => response.text()));
    const { count } = await db
      .prepare("SELECT COUNT(*) AS count FROM pages WHERE address = 'rebutan'")
      .first();
    assert.equal(count, 1);
  });

  await t.test("repeats a first save whose answer was lost", async () => {
    const once = attempt();
    const first = await checkJson(await create("ulang", wedding(), once), 201);
    const changed = wedding((c) => (c.groom.call = "Rakha"));
    const second = await checkJson(await create("ulang", changed, once), 201);
    assert.equal(second.code, first.code);
    assert.notEqual(second.key, first.key);
    assert.equal(second.revision, 1);
    assert.deepEqual(
      await checkJson(await read(`${first.code}.${first.key}`), 404),
      notFound,
    );
    const saved = await checkJson(
      await read(`${second.code}.${second.key}`),
      200,
    );
    assert.equal(saved.content.groom.call, "Rakha");
  });

  await t.test("answers a wrong key like an unknown page", async () => {
    const page = await draft("rahasia");
    const other = await draft("rahasia-lain");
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
        await save(link, 0, "dicuri"),
      ]) {
        assert.deepEqual(await checkJson(response, 404), notFound, link);
      }
    }
    assert.equal((await row(page.code)).address, "rahasia");
    assert.equal((await row(page.code)).revision, 0);
  });

  await t.test("does not let an old tab overwrite newer content", async () => {
    const page = await draft("dua-tab");
    const named = (call) => wedding((c) => (c.groom.call = call));
    await checkJson(await save(page.link, 0, "dua-tab", named("Baru")), 200);
    await setChanged(page.code, daysAfter(today, -3));
    assert.deepEqual(
      await checkJson(await save(page.link, 0, "dua-tab", named("Lama")), 409),
      { error: "conflict" },
    );
    let current = await checkJson(await read(page.link), 200);
    assert.equal(current.content.groom.call, "Baru");
    assert.equal((await row(page.code)).last_changed_on, daysAfter(today, -3));

    const pair = await Promise.all([
      save(page.link, 1, "dua-tab", named("Satu")),
      save(page.link, 1, "dua-tab", named("Dua")),
    ]);
    assert.deepEqual(
      pair.map((response) => response.status).sort(),
      [200, 409],
    );
    await Promise.all(pair.map((response) => response.text()));
    current = await checkJson(await read(page.link), 200);
    assert.equal(current.revision, 2);
  });

  await t.test(
    "answers drafts, deleted pages and unknown paths with one 404",
    async () => {
      await draft("masih-draf");
      const deleted = await draft("sudah-hapus");
      await checkJson(await pay(deleted.code, "gone-1"), 200);
      await setEnd(deleted.code, daysAfter(today, -31));

      const answer = async (path) => {
        const response = await fetch(at(path));
        const headers = Object.fromEntries(response.headers);
        delete headers.date;
        delete headers["cf-ray"];
        return {
          status: response.status,
          headers,
          body: await response.text(),
        };
      };
      const unknown = await answer("/tidak-ada");
      assert.equal(unknown.status, 404);
      assert.match(unknown.headers["content-type"], /^text\/html\b/);
      assert.equal(unknown.headers["cache-control"], "no-store");
      assert.equal(unknown.headers["x-robots-tag"], "noindex, nofollow");
      assert.match(
        unknown.headers["content-security-policy"],
        /frame-ancestors 'none'/,
      );
      assert.match(unknown.body, /Halaman tidak ditemukan/);
      for (const path of [
        "/masih-draf",
        "/sudah-hapus",
        "/tidak/ada",
        "/Masih-Draf",
        "/x",
      ]) {
        assert.deepEqual(await answer(path), unknown, path);
      }
      const browser = await navigate(at("/masih-draf"));
      assert.equal(browser.status, 404);
      assert.equal(browser.body, unknown.body);
    },
  );

  await t.test("keeps the guest page light", async () => {
    const page = await draft("ringan");
    await checkJson(await pay(page.code, "light-1"), 200);
    const size = async (path) => {
      const response = await fetch(at(path));
      assert.equal(response.status, 200, path);
      return (await response.arrayBuffer()).byteLength;
    };
    const html = await checkHtml(await guest("ringan"), 200);
    const css = await (await fetch(at("/taman/style.css"))).text();
    const linked = [...html.matchAll(/(?:href|src)="(\/[^"#]+)"/g)].map(
      (match) => match[1],
    );
    const fonts = [...css.matchAll(/url\("([^"]+)"\)/g)].map(
      (match) => match[1],
    );
    let total = Buffer.byteLength(html);
    let script = 0;
    let extra = 0;
    for (const path of new Set(linked)) {
      const bytes = await size(path);
      total += bytes;
      if (path.endsWith(".js")) script += bytes;
    }
    for (const path of fonts) {
      // The second set loads only for letters such as ł or ő.
      if (path.includes("latin-ext")) extra += await size(path);
      else total += await size(path);
    }
    t.diagnostic(
      `guest page: ${total} bytes, ${total + extra} with every letter set, ${script} bytes of JavaScript`,
    );
    assert.ok(script <= 5 * 1024, `${script} bytes of JavaScript`);
    assert.ok(total + extra <= 200 * 1024, `${total + extra} bytes`);
  });

  await t.test(
    "publishes once per payment and extends for distinct concurrent payments",
    async () => {
      const page = await draft("lunas");
      const other = await draft("lunas-lain");
      const code = page.code;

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
      const count = await db
        .prepare("SELECT COUNT(*) AS count FROM payments WHERE page_code = ?")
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
        shared.page_code === other.code ? [200, 409] : [409, 200],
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
    "rolls back a failed payment and logs nothing private",
    async () => {
      server.clearLogs();
      const page = await draft("log-rahasia");
      await db
        .prepare(
          `CREATE TRIGGER reject_test_update BEFORE UPDATE OF end_date ON pages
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
      await checkHtml(await guest("log-rahasia"), 200);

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
        "log-rahasia",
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
      const page = await draft("masa-habis");
      const code = page.code;
      const oldDraft = (await draft("draf-lama")).code;
      const keptDraft = (await draft("draf-baru")).code;
      const keptClosed = (await draft("baru-tutup")).code;
      const original = await checkJson(await pay(code, "test-life"), 200);
      await setEnd(code, daysAfter(today, -2));
      await checkHtml(await guest("masa-habis"), 410);
      const reopened = await checkJson(await pay(code, "test-reopen"), 200);
      const saved = await receipt("test-reopen");
      assert.equal(
        reopened.end_date,
        threeMonthsAfter(jakartaDay(saved.confirmed_at_ms)),
      );
      await checkHtml(await guest("masa-habis"), 200);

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
        const { code } = await draft(`balapan-${round}`);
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
          assert.equal(saved.page_code, code);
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
});
