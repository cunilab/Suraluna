// What the workflows promise: actions pinned by commit, secrets only where a
// pull request never comes, and no deploy stopped halfway.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const folder = new URL("../../.github/workflows/", import.meta.url);
const workflows = Object.fromEntries(
  readdirSync(folder).map((name) => [
    name,
    readFileSync(new URL(name, folder), "utf8").replace(/\r\n/g, "\n"),
  ]),
);

test("every action is pinned by commit", () => {
  for (const [name, text] of Object.entries(workflows)) {
    for (const [, used] of text.matchAll(/^\s*(?:- )?uses: (\S+)/gm)) {
      assert.match(used, /^(\.\/|[\w.-]+\/[\w./-]+@[0-9a-f]{40}$)/, name);
    }
    assert.doesNotMatch(text, /pull_request_target|secrets: inherit/, name);
    assert.match(text, /^permissions:\n  contents: read\n/m, name);
  }
});

/** One job of a workflow, as written. */
function job(name, id) {
  const [, body] =
    workflows[name].match(new RegExp(`\n  ${id}:\n((?:    .*\n|\n)*)`)) ?? [];
  assert.ok(body, `${name}: no job ${id}`);
  return body;
}

test("nothing may write, but the job that hands a release to main", () => {
  for (const [name, text] of Object.entries(workflows)) {
    assert.deepEqual(
      [...text.matchAll(/^ *([\w-]+: write)\b/gm)].map((match) => match[1]),
      name === "release.yml" ? ["actions: write"] : [],
      name,
    );
  }
  const start = job("release.yml", "start");
  assert.match(start, /if: github\.event_name == 'release'\n/);
  assert.match(start, /actions: write\n/);
  assert.match(start, /ref: main\n/);
  assert.doesNotMatch(start, /secrets\.|environment:/);
  assert.match(start, /node scripts\/release-gate\.mjs start\n/);
});

test("only the file on main deploys production, and only one commit", () => {
  const gate = job("release.yml", "gate");
  const deploy = job("release.yml", "deploy");
  assert.match(
    gate,
    /if: github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'\n/,
  );
  // The gate is the one of main: its checkout names no commit or tag.
  assert.doesNotMatch(gate, /\bref:/);
  assert.match(gate, /fetch-depth: 0\n/);
  assert.match(gate, /node scripts\/release-gate\.mjs check\n/);
  assert.match(gate, /commit: \$\{\{ steps\.gate\.outputs\.commit \}\}\n/);
  // The release event never reaches a deploy: it needs the gate.
  assert.match(deploy, /needs: gate\n/);
  assert.doesNotMatch(deploy, /\bif:/);
  const commit = "\\$\\{\\{ needs\\.gate\\.outputs\\.commit \\}\\}\\n";
  assert.match(deploy, new RegExp(`ref: ${commit}`));
  assert.match(deploy, new RegExp(`DEPLOY_COMMIT: ${commit}`));
  assert.doesNotMatch(deploy, /github\.sha|inputs\.|github\.event/);
});

test("a tag and other values never stand in a shell line", () => {
  for (const [name, text] of Object.entries(workflows)) {
    for (const [line, command] of text.matchAll(/^\s*(?:- )?run: (.*)$/gm)) {
      assert.doesNotMatch(command, /\$|^[|>]/, `${name}: ${line.trim()}`);
    }
    for (const [line] of text.matchAll(/^.*(tag_name|inputs\.tag).*$/gm)) {
      assert.match(line, /^ +RELEASE_TAG: \$\{\{ [\w.]+ \}\}$/, name);
    }
  }
});

test("the gate finds the staging job and its smoke test by their names", () => {
  const deploy = job("staging.yml", "deploy");
  assert.match(deploy, /^    name: Deploy\n/);
  assert.match(
    deploy,
    /- name: Smoke test\n(        .*\n|          .*\n)*        run: node scripts\/smoke-test\.mjs staging\n/,
  );
  // Neither may pass without having run.
  assert.doesNotMatch(deploy, /\bif:|continue-on-error/);
});

test("secrets are only where pull requests never come", () => {
  for (const [name, text] of Object.entries(workflows)) {
    if (/secrets\.|environment:/.test(text)) {
      assert.ok(["staging.yml", "release.yml"].includes(name), name);
      assert.doesNotMatch(text, /pull_request/, name);
    }
  }
});

test("each deploy has its environment, runs alone and in order", () => {
  for (const [name, environment] of [
    ["staging.yml", "staging"],
    ["release.yml", "production"],
  ]) {
    const text = workflows[name];
    assert.match(text, new RegExp(`environment: ${environment}\\n`));
    assert.match(
      text,
      new RegExp(
        `concurrency:\\n  group: deploy-${environment}\\n  cancel-in-progress: false\\n  queue: max\\n`,
      ),
    );
    const steps = [...text.matchAll(/node scripts\/([\w-]+\.mjs.*)$/gm)].map(
      (match) => match[1],
    );
    assert.deepEqual(
      steps.filter((step) => !step.startsWith("release-gate")),
      [
        `deploy.mjs preflight ${environment}`,
        `deploy.mjs build ${environment}`,
        `deploy.mjs publish ${environment}`,
        `smoke-test.mjs ${environment}`,
      ],
    );
  }
  assert.match(workflows["staging.yml"], /needs: check\n/);
  assert.match(
    workflows["staging.yml"],
    /DEPLOY_COMMIT: \$\{\{ github\.sha \}\}\n/,
  );
});
