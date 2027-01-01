import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";

process.chdir(fileURLToPath(new URL("../apps/api/", import.meta.url)));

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

test("the built Suraluna app runs as one local Worker", async (t) => {
  const server = createTestHarness({
    workers: [
      { configPath: new URL("../apps/api/wrangler.json", import.meta.url) },
    ],
  });
  t.after(() => server.close());
  const { url } = await server.listen();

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
    "returns a generic 503 when D1 cannot answer the health query, and 200 after migration",
    async () => {
      const healthUrl = new URL("/api/health", url);
      const unavailable = await fetch(healthUrl);
      assert.deepEqual(await checkJson(unavailable, 503), {
        version,
        database: false,
      });

      const worker = server.getWorker();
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
});
