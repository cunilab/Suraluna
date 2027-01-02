// The owner's commands. `init` makes the local owner token; `pay` confirms a
// payment in the local database, or with `--env` in an online one.
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { parseEnv } from "node:util";
import {
  accessHeaders,
  addresses,
  environment,
  guestUrl,
  isMain,
  required,
  userAgent,
} from "./environments.mjs";

const usage =
  "Usage: pnpm pay [--env staging|production] <code> <transaction-number>";
const localVars = "apps/api/.dev.vars";
const root = new URL("../", import.meta.url);

async function initialize() {
  try {
    await writeFile(
      new URL(localVars, root),
      `ADMIN_TOKEN=${randomBytes(32).toString("hex")}\n`,
      {
        flag: "wx",
        mode: 0o600,
      },
    );
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
}

/** One typed line, or nothing when the input ends first. */
function askLine(question) {
  const line = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((done) => {
    line.once("close", () => done(""));
    line.question(question, (answer) => {
      done(answer.trim());
      line.close();
    });
  });
}

/** The values of the git-ignored file of this environment. */
async function settings(name, read) {
  const online = environment(name).online;
  const file = online ? `.env.${name}` : localVars;
  const contents = await read(new URL(file, root), "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    throw new Error(
      online ? `Make ${file} first, see the README.` : "Run pnpm dev first.",
    );
  });
  const names = online
    ? [
        "CLOUDFLARE_WORKERS_SUBDOMAIN",
        "ADMIN_TOKEN",
        "CF_ACCESS_CLIENT_ID",
        "CF_ACCESS_CLIENT_SECRET",
      ]
    : ["ADMIN_TOKEN"];
  try {
    return required(names, parseEnv(contents));
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
}

export async function pay(
  args,
  { read = readFile, ask = askLine, send = fetch, print = console.log } = {},
) {
  let name = "local";
  if (args[0] === "--env") [, name, ...args] = args;
  if (args.length !== 2) throw new Error(usage);
  const [code, transaction_number] = args;
  const { online } = environment(name);
  const values = await settings(name, read);
  const subdomain = values.CLOUDFLARE_WORKERS_SUBDOMAIN;
  const { platform } = addresses(name, subdomain);

  print(`This changes the ${name.toUpperCase()} database, at ${platform}.`);
  if (
    name === "production" &&
    (await ask('Type "production" to go on: ')) !== "production"
  ) {
    throw new Error("Not confirmed. Nothing changed.");
  }

  const response = await send(
    `${platform}/api/admin/invitations/${encodeURIComponent(code)}/payments`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${values.ADMIN_TOKEN}`,
        "Content-Type": "application/json",
        "User-Agent": userAgent,
        ...(online && accessHeaders(values)),
      },
      body: JSON.stringify({ transaction_number }),
      // The token never follows a redirect.
      redirect: "manual",
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const hint =
      online && (!result || response.status === 403)
        ? ` Check the Access service token in .env.${name}.`
        : "";
    throw new Error(
      `Request failed (${response.status} ${result?.error ?? "without an answer of the platform"}).${hint}`,
    );
  }
  print(result.end_date);
  // A removed invitation keeps its receipt but no longer has an address.
  if (result.address) print(guestUrl(name, result.address, subdomain));
}

if (isMain(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === "init" && args.length === 0) {
      await initialize();
    } else if (command === "pay") {
      await pay(args);
    } else {
      throw new Error(usage);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
