// Production takes only a published release whose commit is on `main` and was
// deployed to staging and passed there. This script always runs from `main`,
// never from the released commit.
//
//   start   hands the tag of a published release to the workflow on `main`
//   check   turns the tag into one commit, and refuses it or passes it on
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { isMain, required, userAgent } from "./environments.mjs";

const refused = (why) => new Error(`Refused: ${why}. Nothing is deployed.`);

const git = (args, cwd) => spawnSync("git", args, { cwd, encoding: "utf8" });

/** The one commit a release tag stands for. */
export function commitOfTag(tag, cwd) {
  const { status, stdout } = git(
    ["rev-parse", "--verify", "--quiet", `refs/tags/${tag}^{commit}`],
    cwd,
  );
  if (status !== 0) throw refused(`no commit has the tag ${tag}`);
  return stdout.trim();
}

export function checkOnMain(sha, cwd) {
  const { status } = git(
    ["merge-base", "--is-ancestor", sha, "refs/remotes/origin/main"],
    cwd,
  );
  if (status !== 0) throw refused(`commit ${sha} is not on main`);
}

/** One request about this repository. */
function ask(
  { repository, token, api = "https://api.github.com" },
  path,
  init = {},
) {
  return fetch(`${api}/repos/${repository}/${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": userAgent,
    },
    signal: AbortSignal.timeout(30_000),
  });
}

async function read(where, path, what) {
  const response = await ask(where, path);
  if (!response.ok) {
    throw refused(`GitHub did not give ${what} (${response.status})`);
  }
  return response.json();
}

/** A tag alone, or one with only a draft release, is not enough. */
export async function checkPublished({ tag, ...where }) {
  await read(where, `releases/tags/${tag}`, `a published release of ${tag}`);
}

/** The newest staging run of the commit decides, whatever older ones did. */
export async function checkStagingPassed({ sha, ...where }) {
  const query = new URLSearchParams({
    head_sha: sha,
    branch: "main",
    per_page: "100",
  });
  const { workflow_runs } = await read(
    where,
    `actions/workflows/staging.yml/runs?${query}`,
    "the staging runs",
  );
  // A run that was done again counts from when it was done again.
  const [newest] = workflow_runs
    .filter(
      (run) =>
        run.head_sha === sha &&
        run.head_branch === "main" &&
        ["push", "workflow_dispatch"].includes(run.event),
    )
    .sort(
      (a, b) => Date.parse(b.run_started_at) - Date.parse(a.run_started_at),
    );
  if (!newest) throw refused(`no staging run exists for commit ${sha}`);

  const { jobs } = await read(
    where,
    `actions/runs/${newest.id}/jobs?filter=latest&per_page=100`,
    "the jobs of the staging run",
  );
  // The names are the ones in `staging.yml`. A skipped job or step is no pass.
  const deploy = jobs.find((job) => job.name === "Deploy");
  const smoke = deploy?.steps?.find((step) => step.name === "Smoke test");
  const passed = [newest, deploy, smoke].every(
    (part) => part?.conclusion === "success",
  );
  if (!passed) {
    throw refused(
      `the newest staging run for commit ${sha} (run ${newest.id}) has not deployed it and passed the smoke test`,
    );
  }
}

/** Runs the workflow file of `main` for this tag. */
export async function startOnMain({ tag, ...where }) {
  const response = await ask(
    where,
    "actions/workflows/release.yml/dispatches",
    {
      method: "POST",
      body: JSON.stringify({ ref: "main", inputs: { tag } }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `GitHub did not start the deploy on main (${response.status}).`,
    );
  }
}

if (isMain(import.meta.url)) {
  const [step, ...rest] = process.argv.slice(2);
  try {
    if (!["start", "check"].includes(step) || rest.length) {
      throw new Error("Usage: node scripts/release-gate.mjs <start|check>");
    }
    // The tag is data: it comes in a variable and has the shape of a version.
    const values = required([
      "RELEASE_TAG",
      "GITHUB_REPOSITORY",
      "GITHUB_TOKEN",
    ]);
    const tag = values.RELEASE_TAG;
    const where = {
      repository: values.GITHUB_REPOSITORY,
      token: values.GITHUB_TOKEN,
      api: process.env.GITHUB_API_URL,
    };
    if (step === "start") {
      await startOnMain({ tag, ...where });
      console.log(`Started the production deploy of ${tag} on main.`);
    } else {
      await checkPublished({ tag, ...where });
      // Resolved once: everything after this takes this commit.
      const sha = commitOfTag(tag);
      checkOnMain(sha);
      await checkStagingPassed({ sha, ...where });
      appendFileSync(process.env.GITHUB_OUTPUT, `commit=${sha}\n`);
      console.log(`${tag} is ${sha}: on main and passed staging.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
