// Runs both apps on the same local database: the platform at :8787 and the
// invitation app at :8788. One Ctrl+C stops both. `pnpm dev` first builds the
// website and updates the database.
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { BASE_HOST } from "../packages/contract/index.ts";
import { invitation, platform, waitUntilReady } from "./dev-ready.mjs";

const root = new URL("../", import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
// Where `wrangler d1 migrations apply` writes for the platform.
const database = path("apps/api/.wrangler/state");
// How long each app may take. A first build compiles everything.
const seconds = Number(process.env.DEV_READY_SECONDS || 600);
const servers = [];
let stopping = false;
let failure = "";

function start(app, { name }, ...options) {
  const server = spawn(
    process.execPath,
    [
      path("node_modules/wrangler/bin/wrangler.js"),
      "dev",
      "--local",
      "--log-level",
      "warn",
      "--persist-to",
      database,
      ...options,
    ],
    {
      cwd: path(`apps/${app}/`),
      // Without a terminal to read keys from, Ctrl+C reaches every process.
      stdio: ["ignore", "inherit", "inherit"],
      // Wrangler's local trace store cannot be shared: it locks the other
      // server out. It would also keep guest host names.
      env: { ...process.env, X_LOCAL_OBSERVABILITY: "false" },
    },
  );
  server.on("error", () => fail(`Could not start ${name}.`));
  server.on("exit", () => fail(`The server of ${name} stopped.`));
  servers.push(server);
}

function kill(server) {
  if (server.exitCode !== null || server.signalCode !== null) return;
  if (process.platform === "win32") {
    // Wrangler's own child processes must go with it.
    spawnSync("taskkill", ["/pid", `${server.pid}`, "/t", "/f"]);
  } else {
    server.kill("SIGTERM");
  }
}

/** One app failed, so both end and the command fails. */
function fail(message) {
  if (stopping) return;
  stopping = true;
  failure = message;
  process.exitCode = 1;
  servers.forEach(kill);
}

async function interrupt() {
  if (stopping) return;
  stopping = true;
  // Give both the time to close after their own Ctrl+C.
  await sleep(3000, undefined, { ref: false });
  servers.forEach(kill);
}

process.on("SIGINT", interrupt);
process.on("SIGTERM", interrupt);
// Last, below whatever the servers said.
process.on("exit", () => failure && console.error(`\npnpm dev: ${failure}`));

/** True once the app is ready; stops everything when it is not in time. */
async function ready(app) {
  if (await waitUntilReady(app, seconds * 1000, () => stopping)) return true;
  fail(`No sign that ${app.name} is ready after ${seconds} seconds.`);
  return false;
}

// One after the other, so that the two builds do not wait for each other.
start("api", platform);
if (await ready(platform)) {
  start("invitation", invitation, "--inspector-port", "0");
  if (await ready(invitation)) {
    console.log("Platform: http://localhost:8787");
    console.log(`Invitations: http://<address>.${BASE_HOST}`);
  }
}
