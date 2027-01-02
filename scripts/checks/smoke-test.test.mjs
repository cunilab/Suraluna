// The smoke test fails when an address is open, and then sends no token. That
// it passes on the real Workers is in the app tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { smokeTest } from "../smoke-test.mjs";

const signIn = "https://team.cloudflareaccess.com/cdn-cgi/access/login/host";

test("every address must be refused by Access first", async () => {
  for (const [open, answer] of [
    ["/", new Response("home")],
    ["/api/health", Response.json({ database: true })],
    ["/health", new Response("not found", { status: 404 })],
    ["/themes/garden/style.css", new Response("body {}")],
    // A refusal that is not Access's sign-in does not count.
    ["/", new Response(null, { status: 403 })],
    [
      "/",
      new Response(null, {
        status: 302,
        headers: { location: "https://cloudflareaccess.com.example.com/" },
      }),
    ],
  ]) {
    const sent = [];
    await assert.rejects(
      smokeTest({
        name: "staging",
        subdomain: "example",
        access: { "CF-Access-Client-Secret": "secret" },
        commit: "a".repeat(40),
        send: async (url, init) => {
          sent.push(init.headers);
          return new URL(url).pathname === open
            ? answer.clone()
            : new Response(null, {
                status: 302,
                headers: { location: signIn },
              });
        },
      }),
      /Not refused by Access without the token/,
      `${open} answering ${answer.status}`,
    );
    assert.ok(sent.every((headers) => !headers["CF-Access-Client-Secret"]));
  }
});
