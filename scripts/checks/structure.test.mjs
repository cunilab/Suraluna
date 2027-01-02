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
  // It may do what is listed here and nothing else. Everything it takes from
  // the Workers library and the database crate, in plain `use` statements:
  const imports = {
    worker: [
      "Context",
      "Date",
      "Env",
      "Error",
      "Headers",
      "Request",
      "Response",
      "Result",
      "console_error",
      "event",
    ],
    suraluna_store: [
      "invitations::guest::Guests",
      "invitations::guest::Published",
    ],
  };
  // The only lines that touch the bindings: the address setting of the
  // environment is read, and the rest goes behind the guests' door.
  const bindings = [
    "invitations/address_lookup.rs: pub fn of(env: &Env) -> Self {",
    "invitations/address_lookup.rs: let text = |name| env.var(name).ok().map(|value| value.to_string());",
    "lib.rs: async fn fetch(request: Request, env: Env, _: Context) -> Result<Response> {",
    "lib.rs: let setting = Setting::of(&env);",
    'lib.rs: let commit = env.var("COMMIT").ok().map(|value| value.to_string());',
    "lib.rs: let guests = Guests::new(env);",
  ];
  const source = join(root, "apps/invitation/src");
  const touched = [];
  for (const path of files(source).filter((path) => path.endsWith(".rs"))) {
    const name = relative(source, path).split(sep).join("/");
    let code = readFileSync(path, "utf8").replace(/\/\/.*$/gm, "");
    for (const [crate, allowed] of Object.entries(imports)) {
      const statement = new RegExp(`\\buse ${crate}::([^;]+);`, "g");
      for (const [, tree] of code.matchAll(statement)) {
        const [, prefix = "", list = tree] =
          tree.match(/^([\w:]*)\{([^]*)\}$/) ?? [];
        for (const item of list.split(",").map((item) => item.trim())) {
          if (!item) continue;
          assert.ok(
            allowed.includes(prefix + item),
            `${name} may not use ${crate}::${prefix + item}`,
          );
        }
      }
      code = code.replace(statement, "");
      assert.doesNotMatch(
        code,
        new RegExp(`\\b${crate}\\b`),
        `${name} names ${crate} outside a \`use\``,
      );
    }
    for (const line of code.split("\n")) {
      if (/\b(Env|env)\b/.test(line)) touched.push(`${name}: ${line.trim()}`);
    }
  }
  assert.deepEqual(
    touched,
    bindings,
    "only the guests' door gets the bindings; the Worker reads nothing but vars",
  );

  // No answer of its own sets a cookie; the app tests look at the answers.
  assert.deepEqual(offenders("apps/invitation/src", [/set-cookie/i]), []);

  // No other library, and no other binding than one database and the files.
  const manifest = read("apps/invitation/Cargo.toml");
  assert.deepEqual(
    [...manifest.matchAll(/^\[([^\]]+)\]/gm)]
      .map((match) => match[1])
      .filter((section) => section.includes("dependencies")),
    ["dependencies"],
  );
  assert.deepEqual(
    [
      ...manifest
        .split(/^\[dependencies\]$/m)[1]
        .split(/^\[/m)[0]
        .matchAll(/^([\w-]+)/gm),
    ].map((match) => match[1]),
    [
      "chrono",
      "serde_json",
      "suraluna-core",
      "suraluna-store",
      "suraluna-themes",
      "worker",
    ],
  );
  const config = JSON.parse(read("apps/invitation/wrangler.json"));
  assert.deepEqual(Object.keys(config).sort(), [
    "$schema",
    "assets",
    "build",
    "compatibility_date",
    "d1_databases",
    "dev",
    "main",
    "name",
    "preview_urls",
    "send_metrics",
    "workers_dev",
  ]);
  assert.deepEqual(config.assets, { directory: "public" });
  assert.deepEqual(
    config.d1_databases.map((database) => Object.keys(database)),
    [["binding", "database_name", "database_id"]],
  );
});

test("the guests' door only reads", () => {
  // The database is behind this one file, so what it has is listed here.
  let code = read("crates/store/src/invitations/guest.rs");
  code = code.replace(/\/\/.*$/gm, "");
  // Its public names, and what could give its type more of them.
  assert.deepEqual(
    code
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /\b(pub|impl|mod|macro_rules)\b/.test(line)),
    [
      "pub struct Published {",
      "pub content: Option<String>,",
      "pub end_date: NaiveDate,",
      "pub struct Guests(Env);",
      "impl Guests {",
      "pub fn new(env: Env) -> Self {",
      "pub async fn published(&self, address: &str, today: NaiveDate) -> Result<Option<Published>> {",
    ],
  );
  // Nothing else of this or another crate comes in.
  const uses = /\buse\s[^;]+;/g;
  assert.deepEqual(code.match(uses), [
    "use crate::bindings::{date, string};",
    "use chrono::NaiveDate;",
    "use serde::Deserialize;",
    "use suraluna_core::invitations::lifecycle::deletion_cutoff;",
    "use worker::{Env, Error, Result};",
  ]);
  assert.doesNotMatch(code.replace(uses, ""), /\b(crate|super|suraluna_\w+)::/);
  // One statement, a SELECT, and the database gets that one only.
  const [statement, ...others] = [...code.matchAll(/"([^"]*)"/g)].map((match) =>
    match[1].trim(),
  );
  assert.match(statement, /^SELECT\b[^;]*$/);
  assert.deepEqual(others, ["Invalid calendar date", "DB"]);
  assert.deepEqual(code.match(/\b(d1|prepare|exec|batch|dump)\([^)]*\)/g), [
    'd1("DB")',
    "prepare(PUBLISHED)",
  ]);
});
