// Puts one online environment live: `node scripts/deploy.mjs <step> <name>`.
//
//   preflight  refuses, before anything is built, what must not be deployed
//   build      the website for this environment, and both Workers
//   publish    migrations on the database, then both Workers
//   dry-run    the build and both uploads without an account or a secret
//
// A build is for one environment: publish what was just built for it.
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  addresses,
  environment,
  isMain,
  required,
  userAgent,
  writeConfig,
} from "./environments.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    encoding: "utf8",
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error("A command failed, see above. Nothing further is done.");
  }
  return result.stdout;
}

const wrangler = (args, options) =>
  run(
    process.execPath,
    [join(root, "node_modules/wrangler/bin/wrangler.js"), ...args],
    options,
  );

/** A database has one name, so staging and production can never share one. */
export function checkDatabase(name, id, databases) {
  const { database } = environment(name);
  const found = databases.find(({ uuid }) => uuid === id);
  if (found?.name !== database) {
    const actual = found ? `"${found.name}"` : "none of this account";
    throw new Error(
      `${name} uses only the database "${database}", and D1_DATABASE_ID is ${actual}. Nothing is deployed.`,
    );
  }
}

/** The label goes into host names that get secrets: it must be the account's. */
export async function checkSubdomain({
  accountId,
  token,
  subdomain,
  api = "https://api.cloudflare.com/client/v4",
}) {
  const response = await fetch(
    `${api}/accounts/${accountId}/workers/subdomain`,
    {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": userAgent },
      signal: AbortSignal.timeout(30_000),
    },
  );
  const label = response.ok
    ? (await response.json()).result?.subdomain
    : undefined;
  if (!label) {
    throw new Error(
      `Cloudflare gave no workers.dev label for this account (${response.status}): register one, and check the token. Nothing is deployed.`,
    );
  }
  if (label !== subdomain) {
    throw new Error(
      "CLOUDFLARE_WORKERS_SUBDOMAIN is not this account's workers.dev label. Nothing is deployed.",
    );
  }
}

function checkOwnDatabase(name, id) {
  const list = wrangler(["d1", "list", "--json"], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  checkDatabase(name, id, JSON.parse(list));
}

const toPublish = [
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_WORKERS_SUBDOMAIN",
  "D1_DATABASE_ID",
  "ADMIN_TOKEN",
  "DEPLOY_COMMIT",
];

/** What the account says about these values. It only reads. */
async function checkAccount(name, values) {
  await checkSubdomain({
    accountId: values.CLOUDFLARE_ACCOUNT_ID,
    token: values.CLOUDFLARE_API_TOKEN,
    subdomain: values.CLOUDFLARE_WORKERS_SUBDOMAIN,
    // Wrangler reads the same variable.
    api: process.env.CLOUDFLARE_API_BASE_URL,
  });
  checkOwnDatabase(name, values.D1_DATABASE_ID);
}

/** Everything the whole deploy needs, the smoke test after it too. */
async function preflight(name) {
  const values = required([
    ...toPublish,
    "CF_ACCESS_CLIENT_ID",
    "CF_ACCESS_CLIENT_SECRET",
  ]);
  await checkAccount(name, values);
  console.log(`${name}: ready to build.`);
}

function build(name) {
  const { CLOUDFLARE_WORKERS_SUBDOMAIN: subdomain } = required([
    "CLOUDFLARE_WORKERS_SUBDOMAIN",
  ]);
  const { guestHost, guestForm } = addresses(name, subdomain);
  run("pnpm build:web", [], {
    shell: true,
    env: {
      ...process.env,
      NEXT_PUBLIC_GUEST_HOST: guestHost,
      NEXT_PUBLIC_GUEST_FORM: guestForm,
    },
  });
  run(process.execPath, ["scripts/build-worker.mjs"]);
}

async function configs(name, { subdomain, databaseId, commit }) {
  const values = { subdomain, databaseId, commit };
  return {
    api: await writeConfig("api", name, values),
    invitation: await writeConfig("invitation", name, values),
  };
}

async function publish(name) {
  const values = required(toPublish);
  await checkAccount(name, values);
  const commit = values.DEPLOY_COMMIT;
  const { api, invitation } = await configs(name, {
    subdomain: values.CLOUDFLARE_WORKERS_SUBDOMAIN,
    databaseId: values.D1_DATABASE_ID,
    commit,
  });

  // The new tables first: a migration works with the code before it too.
  wrangler(["d1", "migrations", "apply", "DB", "--remote", "--config", api]);

  // The owner token goes up with the version that reads it.
  const folder = await mkdtemp(join(tmpdir(), "suraluna-deploy-"));
  try {
    const secrets = join(folder, "secrets.json");
    await writeFile(
      secrets,
      JSON.stringify({ ADMIN_TOKEN: values.ADMIN_TOKEN }),
      { mode: 0o600 },
    );
    wrangler([
      "deploy",
      "--config",
      api,
      "--secrets-file",
      secrets,
      "--message",
      commit,
    ]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  wrangler(["deploy", "--config", invitation, "--message", commit]);
}

async function dryRun(name) {
  environment(name);
  process.env.CLOUDFLARE_WORKERS_SUBDOMAIN ||= "example";
  build(name);
  const paths = await configs(name, {
    subdomain: process.env.CLOUDFLARE_WORKERS_SUBDOMAIN,
    databaseId:
      process.env.D1_DATABASE_ID || "11111111-1111-1111-1111-111111111111",
    commit: process.env.DEPLOY_COMMIT || "0".repeat(40),
  });
  for (const config of Object.values(paths)) {
    wrangler(["deploy", "--dry-run", "--config", config]);
  }
}

const steps = { preflight, build, publish, "dry-run": dryRun };

if (isMain(import.meta.url)) {
  const [step, name, ...rest] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(steps, step) || !name || rest.length) {
      throw new Error(
        `Usage: node scripts/deploy.mjs <${Object.keys(steps).join("|")}> <staging|production>`,
      );
    }
    if (!environment(name).online) {
      throw new Error(`${name} is not deployed anywhere.`);
    }
    await steps[step](name);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
