// Builds both Workers, one after the other, or only the one named: `api` or
// `invitation`.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const version = "0.10.0";
const toolRoot = fileURLToPath(
  new URL("../.tools/worker-build/", import.meta.url),
);
const binary = fileURLToPath(
  new URL(
    `bin/worker-build${process.platform === "win32" ? ".exe" : ""}`,
    new URL("../.tools/worker-build/", import.meta.url),
  ),
);
const names = process.argv.slice(2);

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (
  spawnSync(binary, ["--version"], { encoding: "utf8" }).stdout?.trim() !==
  version
) {
  run("cargo", [
    "install",
    "worker-build",
    "--version",
    version,
    "--locked",
    "--jobs",
    "4",
    "--root",
    toolRoot,
  ]);
}
for (const name of names.length ? names : ["api", "invitation"]) {
  const app = fileURLToPath(new URL(`../apps/${name}/`, import.meta.url));
  run(binary, ["--release", ".", "--locked"], app);
}
