// Local, staging and production: the one place that says how they differ. An
// online environment's config is made from each app's local `wrangler.json`
// and what is here. What belongs to one Cloudflare account, and every secret,
// comes from environment variables and is never written here.
import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { BASE_HOST, guestAddress } from "../packages/contract/index.ts";

// On workers.dev a Worker's name is the first label of its host name, and no
// wildcard name exists: guests open `<invitation host>/<address>`.
const online = (suffix) => ({
  online: true,
  workers: {
    api: `suraluna${suffix}`,
    invitation: `suraluna-invitation${suffix}`,
  },
  database: `suraluna${suffix}`,
  guestForm: "path",
});

export const environments = {
  // The apps' `wrangler.json` as they are: guests open `<address>.<BASE_HOST>`.
  local: { online: false, guestForm: "host" },
  staging: online("-staging"),
  production: online(""),
};

export function environment(name) {
  if (!Object.hasOwn(environments, name)) {
    throw new Error(
      `Unknown environment: use ${Object.keys(environments).join(", ")}.`,
    );
  }
  return environments[name];
}

function onlineEnvironment(name) {
  const found = environment(name);
  if (!found.online) throw new Error(`${name} is not deployed anywhere.`);
  return found;
}

/** Where the platform is reached, and how guest addresses are written. */
export function addresses(name, subdomain) {
  const { online: isOnline, workers, guestForm } = environment(name);
  if (!isOnline) {
    return {
      platform: "http://127.0.0.1:8787",
      guestProtocol: "http:",
      guestHost: BASE_HOST,
      guestForm,
    };
  }
  const host = (worker) => `${worker}.${subdomain}.workers.dev`;
  return {
    platform: `https://${host(workers.api)}`,
    guestProtocol: "https:",
    guestHost: host(workers.invitation),
    guestForm,
  };
}

/** The address guests open. */
export function guestUrl(name, address, subdomain) {
  const { guestProtocol, guestHost, guestForm } = addresses(name, subdomain);
  return `${guestProtocol}//${guestAddress(address, guestHost, guestForm)}`;
}

/** The config of `api` or `invitation` online, made from its local one. */
export function workerConfig(
  app,
  name,
  local,
  { subdomain, databaseId, commit },
) {
  const { workers, database, guestForm } = onlineEnvironment(name);
  const { guestHost } = addresses(name, subdomain);
  const { build, dev, d1_databases, ...kept } = local;
  const platform = app === "api";
  return {
    ...kept,
    name: workers[app],
    workers_dev: true,
    preview_urls: false,
    // An address names a couple. The guests' Worker keeps no log at all,
    // because the path of a request holds the address; the platform keeps its
    // own lines, never one for each request.
    observability: {
      enabled: platform,
      logs: { enabled: platform, invocation_logs: false },
    },
    // Both say which commit they run, so that the smoke test can tell.
    vars: platform
      ? { COMMIT: commit }
      : { COMMIT: commit, GUEST_FORM: guestForm, GUEST_HOST: guestHost },
    d1_databases: d1_databases.map((binding) => ({
      ...binding,
      database_name: database,
      database_id: databaseId,
    })),
  };
}

/** Writes the config beside the local one, so that its paths stay true. */
export async function writeConfig(app, name, values) {
  const folder = new URL(`../apps/${app}/`, import.meta.url);
  const local = JSON.parse(
    await readFile(new URL("wrangler.json", folder), "utf8"),
  );
  const path = new URL(`wrangler.${name}.json`, folder);
  const config = workerConfig(app, name, local, values);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
  return fileURLToPath(path);
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const shapes = {
  CLOUDFLARE_ACCOUNT_ID: /^[0-9a-f]{32}$/,
  CLOUDFLARE_API_TOKEN: /^\S+$/,
  // It ends up in host names that get secrets, so nothing but one label.
  CLOUDFLARE_WORKERS_SUBDOMAIN: /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/,
  // The zero ID is the local placeholder.
  D1_DATABASE_ID: { test: (id) => uuid.test(id) && !/^[0-]+$/.test(id) },
  // What the platform itself accepts.
  ADMIN_TOKEN: /^[!-~]{32,256}$/,
  CF_ACCESS_CLIENT_ID: /^\S+$/,
  CF_ACCESS_CLIENT_SECRET: /^\S+$/,
  // Not `GITHUB_SHA`: on a release that is the commit of `main`, not the tag's.
  DEPLOY_COMMIT: /^[0-9a-f]{40}$/,
  // A version tag, such as `v1.2.0`. Nothing a shell or a log reads as more.
  RELEASE_TAG: /^v\d[0-9A-Za-z._+-]{0,98}$/,
  GITHUB_REPOSITORY: /^[\w.-]+\/[\w.-]+$/,
  GITHUB_TOKEN: /^\S+$/,
};

/** These values, or an error that names every bad one and never shows one. */
export function required(names, source = process.env) {
  const bad = names.filter((name) => !shapes[name].test(source[name] ?? ""));
  if (bad.length) {
    throw new Error(`Missing or badly formed: ${bad.join(", ")}.`);
  }
  return Object.fromEntries(names.map((name) => [name, source[name]]));
}

// workers.dev turns away some clients that do not say who they are.
export const userAgent = "suraluna-scripts";

/** What lets a request pass Cloudflare Access without a person. */
export const accessHeaders = (values) => ({
  "CF-Access-Client-Id": values.CF_ACCESS_CLIENT_ID,
  "CF-Access-Client-Secret": values.CF_ACCESS_CLIENT_SECRET,
});

/** True when this script was started itself, not imported. */
export function isMain(moduleUrl) {
  const real = (path) => realpathSync.native(path);
  return (
    Boolean(process.argv[1]) &&
    real(process.argv[1]) === real(fileURLToPath(moduleUrl))
  );
}
