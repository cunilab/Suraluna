// `pnpm pay` says which database it changes, asks before production and passes
// Access with the values of the environment's git-ignored file.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pay } from "../admin.mjs";

const token = "t".repeat(32);
const file = [
  "CLOUDFLARE_WORKERS_SUBDOMAIN=example",
  `ADMIN_TOKEN=${token}`,
  "CF_ACCESS_CLIENT_ID=an-id",
  "CF_ACCESS_CLIENT_SECRET=a-secret",
].join("\n");
const paid = { end_date: "2027-04-01", address: "raka-nadia" };

/** Runs the command with a file, a typed answer and a server of its own. */
async function run(args, { typed = "", answer, contents = file } = {}) {
  const seen = { files: [], lines: [], sent: [], questions: 0 };
  const done = pay(args, {
    read: async (url) => {
      seen.files.push(url.pathname.split("/").slice(-1)[0]);
      if (contents === null) {
        throw Object.assign(new Error(), { code: "ENOENT" });
      }
      return contents;
    },
    ask: async () => (seen.questions++, typed),
    send: async (url, init) => {
      seen.sent.push({ url, ...init });
      return answer ?? Response.json(paid);
    },
    print: (line) => seen.lines.push(line),
  });
  seen.error = await done.then(
    () => undefined,
    (error) => error.message,
  );
  return seen;
}

test("local needs no Access and no confirmation", async () => {
  const seen = await run(["CODE", "tx-1"]);
  assert.equal(seen.error, undefined);
  assert.deepEqual(seen.files, [".dev.vars"]);
  assert.equal(seen.questions, 0);
  assert.equal(
    seen.sent[0].url,
    "http://127.0.0.1:8787/api/admin/invitations/CODE/payments",
  );
  assert.equal(seen.sent[0].headers["CF-Access-Client-Id"], undefined);
  assert.deepEqual(seen.lines, [
    "This changes the LOCAL database, at http://127.0.0.1:8787.",
    "2027-04-01",
    "http://raka-nadia.localhost:8788",
  ]);
});

test("staging passes Access and prints its guest address", async () => {
  const seen = await run(["--env", "staging", "CODE", "tx-1"]);
  assert.equal(seen.error, undefined);
  assert.deepEqual(seen.files, [".env.staging"]);
  assert.equal(seen.questions, 0);
  const [{ url, headers, redirect, body }] = seen.sent;
  assert.equal(
    url,
    "https://suraluna-staging.example.workers.dev/api/admin/invitations/CODE/payments",
  );
  assert.equal(headers.Authorization, `Bearer ${token}`);
  assert.equal(headers["CF-Access-Client-Id"], "an-id");
  assert.equal(headers["CF-Access-Client-Secret"], "a-secret");
  assert.equal(redirect, "manual");
  assert.equal(body, '{"transaction_number":"tx-1"}');
  assert.match(seen.lines[0], /^This changes the STAGING database/);
  assert.equal(
    seen.lines[2],
    "https://suraluna-invitation-staging.example.workers.dev/raka-nadia",
  );
});

test("production sends nothing without its typed name", async () => {
  const args = ["--env", "production", "CODE", "tx-1"];
  for (const typed of ["", "y", "yes", "PRODUCTION", "staging"]) {
    const seen = await run(args, { typed });
    assert.match(seen.error, /Nothing changed/, typed);
    assert.deepEqual(seen.sent, [], typed);
    assert.match(seen.lines[0], /^This changes the PRODUCTION database/);
  }
  const seen = await run(args, { typed: "production" });
  assert.equal(seen.error, undefined);
  assert.equal(seen.questions, 1);
  assert.equal(seen.sent.length, 1);
});

test("says what is wrong without showing a value", async () => {
  const staging = ["--env", "staging", "CODE", "tx-1"];
  const none = await run(staging, { contents: null });
  assert.equal(none.error, "Make .env.staging first, see the README.");

  const partly = await run(staging, { contents: `ADMIN_TOKEN=${token}` });
  assert.match(
    partly.error,
    /^\.env\.staging: Missing or badly formed: CLOUDFLARE_WORKERS_SUBDOMAIN, CF_ACCESS_CLIENT_ID, CF_ACCESS_CLIENT_SECRET\.$/,
  );

  const refused = await run(staging, {
    answer: new Response(null, { status: 302 }),
  });
  assert.match(refused.error, /302 [^]*Access service token in \.env\.staging/);
  assert.ok(!refused.error.includes("a-secret"));

  for (const args of [
    [],
    ["CODE"],
    ["--env", "staging", "CODE"],
    ["--env", "nowhere", "CODE", "tx"],
  ]) {
    const seen = await run(args);
    assert.match(seen.error, /Usage|Unknown environment/, args.join(" "));
    assert.deepEqual(seen.sent, []);
  }
});
