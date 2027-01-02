// The owner's admin routes fail closed. Each case starts the platform again, so
// it runs alone here: the invitation app has no token and no admin route.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { checkJson } from "./responses.mjs";
import { startApp } from "./start-app.mjs";

test("admin fails closed with missing, short or incorrect credentials", async (t) => {
  const { pay, restart, token } = await startApp(t, { guests: false });
  const wrongToken = randomBytes(32).toString("hex");
  for (const [setting, supplied] of [
    [undefined, token],
    ["too-short", "too-short"],
    [token, null],
    [token, wrongToken],
    [token, token + "A"],
  ]) {
    await restart(setting === undefined ? {} : { ADMIN_TOKEN: setting });
    const response = await pay("ZZZZZZZZZZZZZZZZZZZZ", "test-auth", {
      bearer: supplied,
    });
    assert.deepEqual(await checkJson(response, 401), {
      error: "unauthorized",
    });
    assert.equal(response.headers.get("www-authenticate"), "Bearer");
  }
});
