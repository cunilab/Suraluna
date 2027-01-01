// The one way every test file starts the built app: one local Worker with its
// own database. The build is shared; nothing is built here.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { jakartaDay } from "./days.mjs";
import { checkJson } from "./responses.mjs";
import { editKey, wedding } from "./wedding.mjs";

const apiRoot = fileURLToPath(new URL("../../apps/api/", import.meta.url));
export const codePattern = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{20}$/;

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

/** Closed again when `t` ends. */
export async function startApp(t, { migrate = true } = {}) {
  const { path: configPath, cron } = await isolatedConfig(t);
  const token = randomBytes(32).toString("hex");
  const server = createTestHarness({
    workers: [{ configPath, secrets: { ADMIN_TOKEN: token } }],
  });
  t.after(() => server.close());
  let { url } = await server.listen();
  const worker = server.getWorker();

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
  const create = (address, content = wedding(), key = editKey()) =>
    api("/api/invitations", {
      method: "POST",
      link: key,
      body: { address, content },
    });

  const app = {
    server,
    worker,
    cron,
    configPath,
    token,
    at,
    api,
    create,
    today: jakartaDay(),
    /** Starts again with another owner token, or none. */
    async restart(secrets) {
      await server.update({ workers: [{ configPath, secrets }] });
      ({ url } = await server.listen());
    },
    save: (link, revision, address, content = wedding()) =>
      api("/api/invitations", {
        method: "PUT",
        link,
        body: { address, revision, content },
      }),
    read: (link) => api("/api/invitations", { link }),
    preview: (link) => api("/api/invitations/preview", { link }),
    guest: (path) => fetch(at(`/${path}`), { redirect: "manual" }),
    /** A saved draft with its private link. */
    async draft(address = `test-${editKey().slice(0, 12)}`, content) {
      const key = editKey();
      const saved = await checkJson(await create(address, content, key), 201);
      assert.match(saved.code, codePattern);
      assert.equal(saved.key, undefined);
      assert.equal(saved.revision, 0);
      return { ...saved, key, link: `${saved.code}.${key}` };
    },
    pay(code, transaction, options = {}) {
      const { bearer = token, body } = options;
      return api(`/api/admin/invitations/${code}/payments`, {
        method: "POST",
        link: bearer,
        body: body ?? JSON.stringify({ transaction_number: transaction }),
        ...(options.method && { method: options.method, body: undefined }),
      });
    },
  };

  /** Applies the migrations and gives the rows to look at. */
  app.migrate = async () => {
    await worker.applyD1Migrations("DB");
    const { DB: db } = await worker.getEnv();
    const first = (sql, value) => db.prepare(sql).bind(value).first();
    const change = (column, code, value) =>
      db
        .prepare(`UPDATE invitations SET ${column} = ? WHERE code = ?`)
        .bind(value, code)
        .run();
    Object.assign(app, {
      db,
      row: (code) => first("SELECT * FROM invitations WHERE code = ?", code),
      receipt: (transaction) =>
        first(
          "SELECT * FROM payments WHERE transaction_number = ?",
          transaction,
        ),
      setEnd: (code, end) => change("end_date", code, end),
      setChanged: (code, day) => change("last_changed_on", code, day),
    });
  };
  if (migrate) await app.migrate();
  return app;
}
