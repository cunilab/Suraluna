// The one way every test file starts the built app: both local Workers on one
// database of their own, or the platform alone. The build is shared; nothing is
// built here. With `environment: "staging"` they run under the config a deploy
// would make, so that guests open `<host>/<address>`.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { BASE_HOST } from "../../packages/contract/index.ts";
import { addresses, workerConfig } from "../environments.mjs";
import { jakartaDay } from "./days.mjs";
import { checkJson } from "./responses.mjs";
import { editKey, wedding } from "./wedding.mjs";

const appRoot = (app) =>
  fileURLToPath(new URL(`../../apps/${app}/`, import.meta.url));
export const codePattern = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{20}$/;

/** What stands in for one account's values. The database stays the local one. */
export const sample = {
  subdomain: "example",
  databaseId: "00000000-0000-0000-0000-000000000000",
  commit: "0123456789abcdef0123456789abcdef01234567",
};

/** The real config of both apps, pointing at the release builds. */
async function isolatedConfigs(t, environment, invitationCommit) {
  const wranglerState = join(appRoot("api"), ".wrangler");
  await mkdir(wranglerState, { recursive: true });
  const directory = await mkdtemp(join(wranglerState, "app-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const isolate = async (app) => {
    const root = appRoot(app);
    const local = JSON.parse(
      await readFile(join(root, "wrangler.json"), "utf8"),
    );
    const config =
      environment === "local"
        ? local
        : workerConfig(app, environment, local, {
            ...sample,
            ...(app === "invitation" &&
              invitationCommit && { commit: invitationCommit }),
          });
    // Reuse the release build and keep local .dev.vars out of the harness.
    delete config.build;
    config.main = resolve(root, config.main);
    config.assets.directory = resolve(root, config.assets.directory);
    for (const db of config.d1_databases) {
      if (db.migrations_dir) {
        db.migrations_dir = resolve(root, db.migrations_dir);
      }
    }
    const path = join(directory, `${app}.json`);
    await writeFile(path, JSON.stringify(config));
    return { path, config };
  };
  const [api, invitation] = await Promise.all(
    ["api", "invitation"].map(isolate),
  );
  return { api, invitation };
}

/** The invitation app sets no cookie, in any answer a test gets from it. */
async function cookieless(sent) {
  const response = await sent;
  assert.equal(response.headers.get("set-cookie"), null, "sets a cookie");
  return response;
}

/** Closed again when `t` ends. */
export async function startApp(
  t,
  {
    migrate = true,
    guests = true,
    environment = "local",
    invitationCommit,
  } = {},
) {
  const configs = await isolatedConfigs(t, environment, invitationCommit);
  const { guestHost, guestForm } = addresses(environment, sample.subdomain);
  const byPath = guestForm === "path";
  const cron = configs.api.config.triggers.crons[0];
  const token = randomBytes(32).toString("hex");
  // The platform first. The invitation app gets no secret.
  const workers = (secrets) => [
    { configPath: configs.api.path, secrets },
    ...(guests ? [{ configPath: configs.invitation.path }] : []),
  ];
  const server = createTestHarness({
    workers: workers({ ADMIN_TOKEN: token }),
  });
  t.after(() => server.close());
  let { url } = await server.listen();
  const worker = server.getWorker(configs.api.config.name);
  const invitationApp = server.getWorker(configs.invitation.config.name);
  /** A request to the invitation app under any host name. */
  const visit = (host, path = "/", init = {}) =>
    cookieless(
      invitationApp.fetch(`http://${host}${path}`, {
        redirect: "manual",
        ...init,
      }),
    );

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
    configs,
    token,
    at,
    visit,
    api,
    create,
    today: jakartaDay(),
    /** Starts again with another owner token, or none. */
    async restart(secrets) {
      await server.update({ workers: workers(secrets) });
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
    guestHost,
    /** What a guest of this invitation gets. `path` is what follows its link. */
    guest: (address, path = "/", init) =>
      byPath
        ? visit(
            guestHost,
            `/${address}${path.replace(/^\/(?=$|\?)/, "")}`,
            init,
          )
        : visit(`${address}.${guestHost}`, path, init),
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

/**
 * Staging's two Workers with the invitation app in front, closed again when `t`
 * ends: requests pass its static files first, as online.
 */
export async function startGuestsInFront(t) {
  const { api, invitation } = await isolatedConfigs(t, "staging");
  const token = randomBytes(32).toString("hex");
  const server = createTestHarness({
    workers: [
      { configPath: invitation.path },
      { configPath: api.path, secrets: { ADMIN_TOKEN: token } },
    ],
  });
  t.after(() => server.close());
  await server.listen();
  const platform = server.getWorker(api.config.name);
  await platform.applyD1Migrations("DB");
  const { guestHost } = addresses("staging", sample.subdomain);
  return {
    token,
    platform,
    guests: (path, init) =>
      cookieless(
        server.fetch(`http://${guestHost}${path}`, {
          redirect: "manual",
          ...init,
        }),
      ),
  };
}

/**
 * The invitation app alone, closed again when `t` ends. Only here does the
 * harness serve its static files: a second Worker gets requests straight. It
 * has no tables, so ask it for files only.
 */
export async function startInvitationFiles(t) {
  const { invitation } = await isolatedConfigs(t, "local");
  const server = createTestHarness({
    workers: [{ configPath: invitation.path }],
  });
  t.after(() => server.close());
  await server.listen();
  return (path, init) =>
    cookieless(server.fetch(`http://raka-nadia.${BASE_HOST}${path}`, init));
}
