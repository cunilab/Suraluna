// When each local app is ready for `pnpm dev`, and waiting for that with a
// limit. An answer alone is not enough: a broken server answers too.
import { request } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { BASE_HOST } from "../packages/contract/index.ts";

/** The platform is ready when it reaches its database. */
export const platform = {
  name: "the platform (apps/api)",
  port: 8787,
  host: "localhost:8787",
  path: "/api/health",
  isReady: ({ status }) => status === 200,
};

/** The invitation app is ready when it gives its own 404 on the base host. */
export const invitation = {
  name: "the invitation app (apps/invitation)",
  port: 8788,
  host: BASE_HOST,
  path: "/",
  isReady: ({ status, headers }) =>
    status === 404 && headers["x-frame-options"] === "DENY",
};

/** The answer on this machine to `path` for `host`, or null while there is none. */
function ask({ port, host, path }) {
  return new Promise((done) => {
    const sent = request(
      { host: "127.0.0.1", port, path, headers: { Host: host } },
      (response) => {
        response.resume();
        done({ status: response.statusCode, headers: response.headers });
      },
    );
    sent.setTimeout(2000, () => sent.destroy());
    sent.on("error", () => done(null));
    sent.on("close", () => done(null));
    sent.end();
  });
}

/** False after `limit` milliseconds, or as soon as `stopped` says so. */
export async function waitUntilReady(app, limit, stopped = () => false) {
  const end = Date.now() + limit;
  while (!stopped() && Date.now() < end) {
    const answer = await ask(app);
    if (answer && app.isReady(answer)) return true;
    await sleep(500);
  }
  return false;
}
