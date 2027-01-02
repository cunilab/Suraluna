// `pnpm dev` takes a broken server for what it is, and does not wait forever.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { invitation, platform, waitUntilReady } from "../dev-ready.mjs";

/** A local server that answers with what `answer` says now. */
async function serve(t, answer) {
  const server = createServer((_, response) => {
    const [status, headers] = answer();
    response.writeHead(status, headers).end();
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  return server.address().port;
}

const strict = { "X-Frame-Options": "DENY" };

test("only a healthy answer counts as ready", async (t) => {
  for (const [app, answer, ready] of [
    [platform, [200], true],
    [platform, [503], false],
    [platform, [500], false],
    [platform, [404, strict], false],
    [invitation, [404, strict], true],
    [invitation, [404], false],
    [invitation, [503, strict], false],
    [invitation, [200], false],
  ]) {
    const port = await serve(t, () => answer);
    assert.equal(
      await waitUntilReady({ ...app, port }, 300),
      ready,
      `${app.name} answering ${answer[0]}`,
    );
  }
});

test("waiting ends at the limit, and goes on while a server starts", async (t) => {
  // Nothing listens on port 1.
  const started = Date.now();
  assert.equal(await waitUntilReady({ ...platform, port: 1 }, 700), false);
  assert.ok(Date.now() - started < 5000);

  let requests = 0;
  const port = await serve(t, () => [requests++ < 2 ? 503 : 200]);
  assert.equal(await waitUntilReady({ ...platform, port }, 10_000), true);
});

test("nobody is asked before the server started here listens", async (t) => {
  let asked = 0;
  const port = await serve(t, () => [(asked++, 200)]);
  const app = { ...platform, port };
  const never = () => false;
  assert.equal(await waitUntilReady(app, 700, never, never), false);
  assert.equal(asked, 0);
  let looks = 0;
  const later = () => ++looks > 1;
  assert.equal(await waitUntilReady(app, 10_000, never, later), true);
});

test("an answer that comes after a stop counts for nothing", async (t) => {
  let stopped = false;
  const port = await serve(t, () => {
    stopped = true;
    return [200];
  });
  const app = { ...platform, port };
  assert.equal(await waitUntilReady(app, 10_000, () => stopped), false);
});
