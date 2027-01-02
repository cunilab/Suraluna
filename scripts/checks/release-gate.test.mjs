// A release goes on only if it is published, its tag's commit is on `main`, and
// the newest staging run of that commit deployed it and passed.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { required } from "../environments.mjs";
import {
  checkOnMain,
  checkPublished,
  checkStagingPassed,
  commitOfTag,
  startOnMain,
} from "../release-gate.mjs";

/** A repository with `main` and a side branch, removed when `t` ends. */
async function repository(t) {
  const cwd = await mkdtemp(join(tmpdir(), "suraluna-gate-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
  const commit = (message) => {
    git("commit", "--allow-empty", "--no-gpg-sign", "-m", message);
    return git("rev-parse", "HEAD");
  };
  git("init", "--initial-branch=main");
  const first = commit("first");
  const head = commit("second");
  git("update-ref", "refs/remotes/origin/main", head);
  git("switch", "-c", "side");
  const side = commit("side");
  return { cwd, git, first, head, side };
}

/** GitHub as far as the gate asks it, with what each test puts in. */
async function fakeGitHub(t) {
  const state = { release: 200, runs: [], jobs: {}, asked: [] };
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    const { pathname } = new URL(request.url, "http://github");
    state.asked.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      body,
    });
    const [, runId] = pathname.match(/\/runs\/(\d+)\/jobs$/) ?? [];
    const [status, answer] = pathname.includes("/releases/tags/")
      ? [state.release, {}]
      : pathname.endsWith("/staging.yml/runs")
        ? [200, { workflow_runs: state.runs }]
        : runId
          ? [200, { jobs: state.jobs[runId] ?? [] }]
          : [state.dispatch ?? 200, {}];
    response
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify(answer));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  state.where = {
    repository: "owner/name",
    token: "a-token",
    api: `http://127.0.0.1:${server.address().port}`,
  };
  return state;
}

const run = (sha, id, day, conclusion = "success", other = {}) => ({
  id,
  head_sha: sha,
  head_branch: "main",
  event: "push",
  conclusion,
  run_started_at: `2027-01-0${day}T00:00:00Z`,
  ...other,
});
const deployJob = (conclusion, smoke = conclusion) => [
  { name: "check / Check (ubuntu-24.04)", conclusion: "success", steps: [] },
  {
    name: "Deploy",
    conclusion,
    steps: [{ name: "Smoke test", conclusion: smoke }],
  },
];

test("a tag stands for one commit, which must be on main", async (t) => {
  const { cwd, git, first, head, side } = await repository(t);
  git("tag", "v1.0.0", first);
  git("tag", "--annotate", "--no-sign", "-m", "two", "v2.0.0", head);
  git("tag", "v3.0.0", side);

  assert.equal(commitOfTag("v1.0.0", cwd), first);
  // The commit, not the tag's own object.
  assert.equal(commitOfTag("v2.0.0", cwd), head);
  // A branch of that name is not a tag.
  git("branch", "v4.0.0", head);
  assert.throws(() => commitOfTag("v4.0.0", cwd), /no commit has the tag/);

  checkOnMain(first, cwd);
  checkOnMain(head, cwd);
  for (const sha of [side, "f".repeat(40)]) {
    assert.throws(() => checkOnMain(sha, cwd), /is not on main/, sha);
  }
});

test("only a version is a tag", () => {
  for (const tag of ["v1", "v1.2.0", "v2.0.0-rc.1", "v1.0.0+build_2"]) {
    required(["RELEASE_TAG"], { RELEASE_TAG: tag });
  }
  for (const tag of [
    "",
    "main",
    "1.2.0",
    "vnext",
    "v1/../../x",
    "v1;curl example.com",
    "v1$(id)",
    "v1`id`",
    'v1"',
    "v1 2",
    "v1\n::error::x",
    `v1${"0".repeat(100)}`,
  ]) {
    assert.throws(
      () => required(["RELEASE_TAG"], { RELEASE_TAG: tag }),
      /^Error: Missing or badly formed: RELEASE_TAG\.$/,
      JSON.stringify(tag),
    );
  }
});

test("only a published release", async (t) => {
  const github = await fakeGitHub(t);
  await checkPublished({ tag: "v1.0.0", ...github.where });
  assert.equal(github.asked[0].url, "/repos/owner/name/releases/tags/v1.0.0");
  assert.equal(github.asked[0].authorization, "Bearer a-token");
  github.release = 404;
  await assert.rejects(
    checkPublished({ tag: "v1.0.0", ...github.where }),
    /a published release of v1\.0\.0 \(404\)\. Nothing is deployed/,
  );
});

test("the newest staging run of the commit decides", async (t) => {
  const github = await fakeGitHub(t);
  const sha = "a".repeat(40);
  const check = () => checkStagingPassed({ sha, ...github.where });
  const state = (runs, jobs) => Object.assign(github, { runs, jobs });

  state([run(sha, 1, 1)], { 1: deployJob("success") });
  await check();
  assert.deepEqual(
    github.asked.map(({ url }) => url),
    [
      `/repos/owner/name/actions/workflows/staging.yml/runs?head_sha=${sha}&branch=main&per_page=100`,
      "/repos/owner/name/actions/runs/1/jobs?filter=latest&per_page=100",
    ],
  );

  // An older failure does not count against a newer pass, in any order.
  state(
    [run(sha, 2, 2, "success", { event: "workflow_dispatch" }), run(sha, 1, 1)],
    { 1: deployJob("failure"), 2: deployJob("success") },
  );
  await check();
  state([...github.runs].reverse(), github.jobs);
  await check();

  // A later run that failed, was stopped or is still going.
  for (const later of ["failure", "cancelled", "timed_out", null]) {
    state([run(sha, 1, 1), run(sha, 2, 2, later)], {
      1: deployJob("success"),
      2: deployJob(later),
    });
    await assert.rejects(check(), /\(run 2\) has not deployed it/, `${later}`);
  }
  // An older run done again later is the newest.
  state([run(sha, 2, 2), run(sha, 1, 3, "failure")], {
    1: deployJob("failure"),
    2: deployJob("success"),
  });
  await assert.rejects(check(), /\(run 1\)/);

  // A run that passed without deploying or without its smoke test.
  for (const [what, jobs] of [
    ["deploy skipped", deployJob("skipped")],
    ["smoke test skipped", deployJob("success", "skipped")],
    ["smoke test failed", deployJob("success", "failure")],
    ["no smoke test", [{ name: "Deploy", conclusion: "success", steps: [] }]],
    ["no deploy job", deployJob("success").slice(0, 1)],
  ]) {
    state([run(sha, 1, 1)], { 1: jobs });
    await assert.rejects(check(), /has not deployed it and passed/, what);
  }

  // Runs of another commit, branch or event are no staging run of this one.
  for (const other of [
    [],
    [run("b".repeat(40), 1, 1)],
    [run(sha, 1, 1, "success", { head_branch: "side" })],
    [run(sha, 1, 1, "success", { event: "pull_request" })],
  ]) {
    state(other, { 1: deployJob("success") });
    await assert.rejects(check(), /no staging run exists/);
  }
});

test("a published release hands its tag to main", async (t) => {
  const github = await fakeGitHub(t);
  await startOnMain({ tag: "v1.0.0", ...github.where });
  const [{ method, url, body }] = github.asked;
  assert.equal(method, "POST");
  assert.equal(
    url,
    "/repos/owner/name/actions/workflows/release.yml/dispatches",
  );
  assert.deepEqual(JSON.parse(body), {
    ref: "main",
    inputs: { tag: "v1.0.0" },
  });
  github.dispatch = 403;
  await assert.rejects(
    startOnMain({ tag: "v1.0.0", ...github.where }),
    /did not start the deploy on main \(403\)/,
  );
});

test("the gate passes on the one commit of the tag", async (t) => {
  const { cwd, git, first, side } = await repository(t);
  git("tag", "v1.0.0", first);
  git("tag", "v2.0.0", side);
  const github = await fakeGitHub(t);
  const output = join(cwd, "output");
  const gate = async (tag, sha) => {
    github.runs = [run(sha, 1, 1)];
    github.jobs = { 1: deployJob("success") };
    await writeFile(output, "");
    await promisify(execFile)(
      process.execPath,
      [fileURLToPath(new URL("../release-gate.mjs", import.meta.url)), "check"],
      {
        cwd,
        env: {
          ...process.env,
          RELEASE_TAG: tag,
          GITHUB_REPOSITORY: "owner/name",
          GITHUB_TOKEN: "a-token",
          GITHUB_API_URL: github.where.api,
          GITHUB_OUTPUT: output,
        },
      },
    );
  };
  await gate("v1.0.0", first);
  assert.equal(await readFile(output, "utf8"), `commit=${first}\n`);
  await assert.rejects(gate("v2.0.0", side), /is not on main/);
  assert.equal(await readFile(output, "utf8"), "");
});
