// `pnpm dev` refuses to start beside whatever already has one of its ports.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { test } from "node:test";
import { another, claimTurn, refusal, takenPorts } from "../dev-ports.mjs";
import { invitation, platform } from "../dev-ready.mjs";

/** A port held at `host`, or null where the machine has no such address. */
async function hold(t, host) {
  const server = createServer((socket) => socket.destroy());
  const held = await new Promise((done) => {
    server.once("error", () => done(false));
    server.listen({ port: 0, host }, () => done(true));
  });
  if (!held) return null;
  t.after(() => server.close());
  return server.address().port;
}

/** A port nothing listens on. */
async function free() {
  const server = createServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

test("a taken port is named with its app, whichever address holds it", async (t) => {
  const idle = await free();
  // A wildcard holder too: a trial `listen` on 127.0.0.1 would miss it.
  for (const host of ["127.0.0.1", "0.0.0.0", "::1", "::"]) {
    const port = await hold(t, host);
    if (port === null) continue;
    for (const app of [platform, invitation]) {
      const apps = [
        { ...app, port },
        { ...platform, port: idle },
      ];
      assert.equal(
        await takenPorts(apps),
        `Port ${port}, for ${app.name}, is already in use.`,
        host,
      );
    }
  }
  assert.equal(await takenPorts([{ ...platform, port: idle }]), "");
});

test("only one `pnpm dev` takes its turn, also before any app listens", async () => {
  const turn = await free();
  const apps = [{ ...platform, port: await free() }];
  assert.equal(await refusal(apps, turn), "");
  assert.equal(await claimTurn(turn), true);
  assert.equal(await claimTurn(turn), false);
  assert.equal(await refusal(apps, turn), another);
  assert.match(another, /apps\/api\) on port 8787 [^]*apps\/invitation\) on/);
});

test("the ports are checked before `pnpm dev` does anything else", () => {
  const { scripts } = JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  );
  assert.match(scripts.dev, /^node scripts\/dev-check\.mjs && /);
});
