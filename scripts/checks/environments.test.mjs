// Staging and production never share a name or a database, their configs keep
// the promises of an online app, and a bad value is refused without being shown.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkDatabase } from "../deploy.mjs";
import {
  addresses,
  environments,
  guestUrl,
  required,
  workerConfig,
} from "../environments.mjs";

const apps = ["api", "invitation"];
const local = Object.fromEntries(
  apps.map((app) => [
    app,
    JSON.parse(
      readFileSync(
        new URL(`../../apps/${app}/wrangler.json`, import.meta.url),
        "utf8",
      ),
    ),
  ]),
);
const account = {
  subdomain: "example",
  databaseId: "11111111-2222-3333-4444-555555555555",
  commit: "a".repeat(40),
};
const online = ["staging", "production"];

test("each online environment has its own names and database", () => {
  assert.deepEqual(Object.keys(environments), ["local", ...online]);
  const own = online.flatMap((name) => {
    const [api, invitation] = apps.map((app) =>
      workerConfig(app, name, local[app], account),
    );
    const suffix = name === "staging" ? "-staging" : "";
    assert.equal(api.name, `suraluna${suffix}`);
    assert.equal(invitation.name, `suraluna-invitation${suffix}`);
    for (const config of [api, invitation]) {
      const [database, ...others] = config.d1_databases;
      assert.deepEqual(others, []);
      assert.equal(database.database_name, `suraluna${suffix}`);
      assert.equal(database.database_id, account.databaseId);
    }
    return [
      api.name,
      invitation.name,
      `database ${environments[name].database}`,
    ];
  });
  assert.equal(new Set(own).size, own.length, own.join());
});

test("an online config is open only at workers.dev and names nobody in logs", () => {
  for (const name of online) {
    const [api, invitation] = apps.map((app) =>
      workerConfig(app, name, local[app], account),
    );
    for (const config of [api, invitation]) {
      assert.equal(config.workers_dev, true);
      assert.equal(config.preview_urls, false);
      assert.equal(config.observability.logs.invocation_logs, false);
      for (const key of ["route", "routes", "build", "dev", "env"]) {
        assert.equal(config[key], undefined, key);
      }
    }
    assert.equal(invitation.observability.enabled, false);
    assert.equal(invitation.observability.logs.enabled, false);
    // The guests' Worker gets no cron, no migration and no secret.
    assert.equal(invitation.triggers, undefined);
    assert.equal(invitation.d1_databases[0].migrations_dir, undefined);
    assert.deepEqual(invitation.vars, {
      GUEST_FORM: "path",
      GUEST_HOST: addresses(name, "example").guestHost,
    });
    assert.deepEqual(api.vars, { COMMIT: account.commit });
    assert.deepEqual(api.triggers, local.api.triggers);
    assert.deepEqual(api.assets, local.api.assets);
  }
});

test("local is the apps' own config", () => {
  assert.throws(
    () => workerConfig("api", "local", local.api, account),
    /not deployed/,
  );
  for (const app of apps) {
    assert.equal(local[app].vars, undefined);
    assert.equal(local[app].workers_dev, false);
    assert.equal(local[app].d1_databases[0].database_name, "suraluna-local");
  }
});

test("guest addresses follow the environment", () => {
  assert.equal(
    guestUrl("local", "raka-nadia"),
    "http://raka-nadia.localhost:8788",
  );
  assert.equal(
    guestUrl("staging", "raka-nadia", "example"),
    "https://suraluna-invitation-staging.example.workers.dev/raka-nadia",
  );
  assert.equal(
    guestUrl("production", "raka-nadia", "example"),
    "https://suraluna-invitation.example.workers.dev/raka-nadia",
  );
  assert.throws(() => guestUrl("test", "raka-nadia"), /Unknown environment/);
});

test("an environment takes only the database that has its name", () => {
  const databases = [
    { uuid: "1", name: "suraluna" },
    { uuid: "2", name: "suraluna-staging" },
    { uuid: "3", name: "other" },
  ];
  checkDatabase("production", "1", databases);
  checkDatabase("staging", "2", databases);
  for (const [name, id] of [
    ["staging", "1"],
    ["production", "2"],
    ["staging", "3"],
    ["production", "4"],
  ]) {
    assert.throws(
      () => checkDatabase(name, id, databases),
      /Nothing is deployed/,
      `${name} with ${id}`,
    );
  }
});

test("a missing or bad value is named, never shown", () => {
  const good = {
    ADMIN_TOKEN: "t".repeat(32),
    CLOUDFLARE_WORKERS_SUBDOMAIN: "example",
    D1_DATABASE_ID: account.databaseId,
  };
  const names = Object.keys(good);
  assert.deepEqual(required(names, good), good);
  for (const [name, value] of [
    ["ADMIN_TOKEN", undefined],
    ["ADMIN_TOKEN", "short"],
    ["CLOUDFLARE_WORKERS_SUBDOMAIN", "evil.example/x"],
    ["D1_DATABASE_ID", "00000000-0000-0000-0000-000000000000"],
    ["D1_DATABASE_ID", ""],
  ]) {
    assert.throws(
      () => required(names, { ...good, [name]: value }),
      (error) => {
        assert.equal(error.message, `Missing or badly formed: ${name}.`);
        return true;
      },
    );
  }
});
