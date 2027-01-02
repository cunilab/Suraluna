// Areas keep their names in every layer, explain themselves, and depend one
// way. Crates and apps depend one way too, and the invitation app only reads.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const areas = ["invitations", "payments", "themes"];
const layers = [
  "crates/core/src",
  "crates/store/src",
  "apps/api/src",
  "apps/invitation/src",
  "apps/web/src",
];
/** Folders that are one thing as a whole, and explain themselves too. */
const wholes = ["crates/themes/src", "packages/contract"];
/** The parts of the repository, and which of the crates each one may use. */
const parts = {
  "crates/core": [],
  "crates/store": ["crates/core"],
  "crates/themes": ["crates/core"],
  "apps/api": ["crates/core", "crates/store", "crates/themes"],
  "apps/invitation": ["crates/core", "crates/store", "crates/themes"],
};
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

const read = (path) => readFileSync(join(root, path), "utf8");

function checkReadme(folder) {
  const lines = read(`${folder}/README.md`).trimEnd().split("\n").length;
  assert.ok(lines <= 30, `${folder}/README.md: ${lines} lines`);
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
      checkReadme(`${layer}/${area}`);
    }
  }
  wholes.forEach(checkReadme);
});

test("Rust areas depend one way", () => {
  for (const layer of layers.filter((layer) => !layer.includes("web"))) {
    for (const [area, others] of Object.entries(closed)) {
      for (const other of others) {
        const from = "(?:crate|suraluna_core|suraluna_store)::";
        const whole = other === "themes" ? [/\bsuraluna_themes\b/] : [];
        assert.deepEqual(
          offenders(`${layer}/${area}`, [
            new RegExp(`${from}${other}\\b`),
            new RegExp(`${from}\\{[^;]*\\b${other}::`),
            ...whole,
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

test("crates and apps depend one way", () => {
  const members = read("Cargo.toml").match(/members = \[([^\]]*)\]/)[1];
  assert.deepEqual(
    [...members.matchAll(/"([^"]+)"/g)].map((match) => match[1]).sort(),
    Object.keys(parts).sort(),
    "a new member needs its place in `parts`",
  );
  for (const [part, allowed] of Object.entries(parts)) {
    const manifest = read(`${part}/Cargo.toml`).replace(/^name = .*$/m, "");
    const used = [
      ...[...manifest.matchAll(/\bsuraluna-(\w+)/g)].map(
        (match) => `${match[1]}`,
      ),
      ...[...manifest.matchAll(/\bpath\s*=\s*"([^"]+)"/g)].map((match) =>
        relative(root, resolve(root, part, match[1]))
          .split(sep)
          .join("/")
          .replace(/^crates\//, ""),
      ),
    ];
    for (const name of used) {
      assert.ok(
        allowed.includes(`crates/${name}`),
        `${part} must not use ${name}`,
      );
    }
    // Code of another part cannot come in as a file either.
    assert.deepEqual(
      offenders(`${part}/src`, [
        /#\[path\b/,
        /include\w*!\(\s*"[^"]*\b(apps|crates)\//,
      ]),
      [],
    );
  }
});

test("the website uses only the contract and the API", () => {
  const web = join(root, "apps/web");
  const src = join(web, "src");
  for (const path of files(src).filter((path) => /\.tsx?$/.test(path))) {
    const code = readFileSync(path, "utf8");
    for (const [, from] of code.matchAll(
      /(?:from|import\()\s*["']([^"']+)["']/g,
    )) {
      const where = `${relative(root, path)} imports ${from}`;
      if (from.startsWith("@suraluna/")) {
        assert.equal(from, "@suraluna/contract", where);
      } else if (from.startsWith(".")) {
        const target = resolve(dirname(path), from);
        assert.ok(target.startsWith(web + sep), where);
      }
    }
  }
  const { dependencies, devDependencies } = JSON.parse(
    read("apps/web/package.json"),
  );
  assert.deepEqual(
    Object.keys({ ...dependencies, ...devDependencies }).filter((name) =>
      name.startsWith("@suraluna/"),
    ),
    ["@suraluna/contract"],
  );
  assert.doesNotMatch(read("packages/contract/index.ts"), /^import /m);
});

test("the invitation app only reads", () => {
  // Of the database crate it may name only these, in one plain `use`.
  const reading =
    /^suraluna_store::invitations::(Invitation|by_address|\{(\s*(Invitation|by_address),?)+\s*\});$/;
  const source = join(root, "apps/invitation/src");
  for (const path of files(source).filter((path) => path.endsWith(".rs"))) {
    const code = readFileSync(path, "utf8");
    for (const [use] of code.matchAll(/suraluna_store\b[^;]*;/g)) {
      assert.match(use, reading, `${relative(root, path)} may only read`);
    }
  }
  // No statements, secrets or cookies of its own.
  assert.deepEqual(
    offenders("apps/invitation/src", [
      /\b(prepare|exec|batch)\b/,
      /\bsecret\b/,
      /ADMIN_TOKEN/,
      /set-cookie/i,
    ]),
    [],
  );
  const config = JSON.parse(read("apps/invitation/wrangler.json"));
  for (const setting of ["triggers", "vars", "secrets"]) {
    assert.equal(config[setting], undefined, setting);
  }
  assert.equal(config.d1_databases[0].migrations_dir, undefined);
});
