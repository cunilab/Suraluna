// Refuses a release unless its commit is on `main` and the staging workflow
// passed for that exact commit.
import { spawnSync } from "node:child_process";
import { isMain, required, userAgent } from "./environments.mjs";

export function checkOnMain(sha, cwd) {
  const { status } = spawnSync(
    "git",
    ["merge-base", "--is-ancestor", sha, "refs/remotes/origin/main"],
    { cwd, stdio: "inherit" },
  );
  if (status !== 0) {
    throw new Error(
      `Refused: commit ${sha} is not on main. Nothing is deployed.`,
    );
  }
}

export async function checkStagingPassed({
  sha,
  repository,
  token,
  api = "https://api.github.com",
}) {
  const runs = new URL(
    `${api}/repos/${repository}/actions/workflows/staging.yml/runs`,
  );
  runs.search = new URLSearchParams({
    head_sha: sha,
    branch: "main",
    status: "success",
  });
  const response = await fetch(runs, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": userAgent,
    },
  });
  if (!response.ok) {
    throw new Error(
      `Refused: GitHub did not list the staging runs (${response.status}).`,
    );
  }
  const { workflow_runs } = await response.json();
  const passed = workflow_runs.some(
    (run) =>
      run.head_sha === sha &&
      run.head_branch === "main" &&
      run.conclusion === "success" &&
      ["push", "workflow_dispatch"].includes(run.event),
  );
  if (!passed) {
    throw new Error(
      `Refused: no staging run has passed for commit ${sha}. Nothing is deployed.`,
    );
  }
}

if (isMain(import.meta.url)) {
  try {
    const values = required([
      "GITHUB_SHA",
      "GITHUB_REPOSITORY",
      "GITHUB_TOKEN",
    ]);
    checkOnMain(values.GITHUB_SHA);
    await checkStagingPassed({
      sha: values.GITHUB_SHA,
      repository: values.GITHUB_REPOSITORY,
      token: values.GITHUB_TOKEN,
      api: process.env.GITHUB_API_URL,
    });
    console.log(`${values.GITHUB_SHA} is on main and passed staging.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
