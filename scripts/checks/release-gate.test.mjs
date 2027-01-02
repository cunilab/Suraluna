// A release goes on only from a commit on main whose staging run passed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkOnMain, checkStagingPassed } from "../release-gate.mjs";

test("only a commit on main", async (t) => {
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

  checkOnMain(first, cwd);
  checkOnMain(head, cwd);
  for (const sha of [side, "f".repeat(40)]) {
    assert.throws(() => checkOnMain(sha, cwd), /is not on main/, sha);
  }
});

test("only after a passed staging run of that commit", async (t) => {
  const sha = "a".repeat(40);
  const passed = {
    head_sha: sha,
    head_branch: "main",
    conclusion: "success",
    event: "push",
  };
  let runs = [];
  let status = 200;
  const asked = [];
  const server = createServer((request, response) => {
    asked.push([request.url, request.headers.authorization]);
    response
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify({ workflow_runs: runs }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const check = () =>
    checkStagingPassed({
      sha,
      repository: "owner/name",
      token: "a-token",
      api: `http://127.0.0.1:${server.address().port}`,
    });

  runs = [passed];
  await check();
  runs = [{ ...passed, event: "workflow_dispatch" }];
  await check();
  assert.deepEqual(asked[0], [
    `/repos/owner/name/actions/workflows/staging.yml/runs?head_sha=${sha}&branch=main&status=success`,
    "Bearer a-token",
  ]);

  for (const other of [
    [],
    [{ ...passed, conclusion: "failure" }],
    [{ ...passed, conclusion: "cancelled" }],
    [{ ...passed, head_sha: "b".repeat(40) }],
    [{ ...passed, head_branch: "side" }],
    [{ ...passed, event: "pull_request" }],
  ]) {
    runs = other;
    await assert.rejects(
      check(),
      /no staging run has passed/,
      JSON.stringify(other),
    );
  }
  runs = [passed];
  status = 403;
  await assert.rejects(check(), /did not list the staging runs \(403\)/);
});
