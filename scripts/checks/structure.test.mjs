// Areas keep their names in every layer, explain themselves, and depend one
// way. Crates and apps are separate packages; inside one, this test watches.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const areas = ["invitations", "payments", "themes"];
const layers = [
  "crates/core/src",
  "crates/store/src",
  "apps/api/src",
  "apps/web/src",
];
/** The areas that an area must not use. */
const closed = {
  invitations: ["payments", "themes"],
  payments: ["themes"],
  themes: [],
};

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

/** Code of one folder that mentions one of these patterns. */
function offenders(folder, patterns) {
  const directory = join(root, folder);
  if (!existsSync(directory)) return [];
  return files(directory)
    .filter((path) => /\.(rs|ts|tsx)$/.test(path))
    .filter((path) => {
      const code = readFileSync(path, "utf8");
      return patterns.some((pattern) => pattern.test(code));
    })
    .map((path) => relative(root, path));
}

test("every area folder has code and a short README", () => {
  for (const layer of layers) {
    for (const area of areas) {
      const directory = join(root, layer, area);
      if (!existsSync(directory)) continue;
      const names = files(directory);
      assert.ok(
        names.some((name) => /\.(rs|ts|tsx)$/.test(name)),
        `${layer}/${area} has no code`,
      );
      const readme = readFileSync(join(directory, "README.md"), "utf8");
      const lines = readme.trimEnd().split("\n").length;
      assert.ok(lines <= 30, `${layer}/${area}/README.md: ${lines} lines`);
    }
  }
});

test("Rust areas depend one way", () => {
  for (const layer of layers.filter((layer) => !layer.includes("web"))) {
    for (const [area, others] of Object.entries(closed)) {
      for (const other of others) {
        const from = "(?:crate|suraluna_core|suraluna_store)::";
        assert.deepEqual(
          offenders(`${layer}/${area}`, [
            new RegExp(`${from}${other}\\b`),
            new RegExp(`${from}\\{[^;]*\\b${other}::`),
          ]),
          [],
          `${layer}/${area} uses ${other}`,
        );
      }
    }
  }
});

test("the website's areas do not use each other, only `app` joins them", () => {
  const src = "apps/web/src";
  const uses = (folder) => new RegExp(`from "(?:@/|(?:\\.\\./)+)${folder}/`);
  const rules = {
    invitations: ["payments", "themes", "app"],
    payments: ["invitations", "themes", "app"],
    themes: ["payments", "app"],
    site: [...areas, "app"],
    components: [...areas, "app", "site"],
  };
  for (const [folder, others] of Object.entries(rules)) {
    for (const other of others) {
      assert.deepEqual(
        offenders(`${src}/${folder}`, [uses(other)]),
        [],
        `${folder} uses ${other}`,
      );
    }
  }
});

test("the website talks to the rest only through the API", () => {
  assert.deepEqual(
    offenders("apps/web/src", [/from "[./]*\/(crates|api|scripts)\//]),
    [],
  );
});
