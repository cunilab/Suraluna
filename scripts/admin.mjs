import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";

const varsFile = new URL("../apps/api/.dev.vars", import.meta.url);
const [command, ...args] = process.argv.slice(2);

async function initialize() {
  try {
    await writeFile(
      varsFile,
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

async function submit(path, body) {
  const contents = await readFile(varsFile, "utf8").catch((error) => {
    if (error.code === "ENOENT") throw new Error("Run pnpm dev first.");
    throw error;
  });
  const { ADMIN_TOKEN: token } = parseEnv(contents);
  if (!token)
    throw new Error("ADMIN_TOKEN is missing from apps/api/.dev.vars.");

  const response = await fetch(`http://127.0.0.1:8787/api/admin/pages${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    redirect: "error",
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(`Request failed (${response.status} ${result.error}).`);
  }
  return result;
}

try {
  if (command === "init" && args.length === 0) {
    await initialize();
  } else if (command === "draft" && args.length === 0) {
    const { code } = await submit("", {});
    console.log(code);
  } else if (command === "pay" && args.length === 2) {
    const [code, transaction_number] = args;
    const { end_date } = await submit(`/${encodeURIComponent(code)}/payments`, {
      transaction_number,
    });
    console.log(end_date);
  } else {
    throw new Error(
      "Usage: pnpm draft or pnpm pay <code> <transaction-number>",
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
