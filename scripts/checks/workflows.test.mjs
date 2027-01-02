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
    assert.doesNotMatch(text, /: write\b/, name);
  }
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
  assert.match(workflows["release.yml"], /needs: gate\n/);
  assert.match(workflows["release.yml"], /node scripts\/release-gate\.mjs\n/);
  assert.match(workflows["staging.yml"], /needs: check\n/);
});
