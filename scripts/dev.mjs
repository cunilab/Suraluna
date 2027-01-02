// Runs both apps on the same local database: the platform at :8787 and the
// invitation app at :8788. One Ctrl+C stops both. `pnpm dev` first builds the
// website and updates the database.
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { BASE_HOST } from "../packages/contract/index.ts";

const root = new URL("../", import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
// Where `wrangler d1 migrations apply` writes for the platform.
const database = path("apps/api/.wrangler/state");
const servers = [];
let stopping = false;

function start(app, ...options) {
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
  server.on("error", () => stop(1));
  server.on("exit", (code) => stop(code ?? 1));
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

/** When one server ends, or on Ctrl+C, both end. */
async function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  // Give both the time to close after their own Ctrl+C.
  await sleep(3000, undefined, { ref: false });
  servers.forEach(kill);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

async function answers(url) {
  while (!stopping) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
      return true;
    } catch {
      await sleep(500);
    }
  }
  return false;
}

// One after the other, so that the two builds do not wait for each other.
start("api");
if (await answers("http://127.0.0.1:8787/api/health")) {
  start("invitation", "--inspector-port", "0");
  if (await answers("http://127.0.0.1:8788/")) {
    console.log("Platform: http://localhost:8787");
    console.log(`Invitations: http://<address>.${BASE_HOST}`);
  }
}
