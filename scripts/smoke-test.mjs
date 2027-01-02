// Looks at a deployed environment from outside and writes nothing:
// `node scripts/smoke-test.mjs <staging|production>`.
import { setTimeout as sleep } from "node:timers/promises";
import {
  accessHeaders,
  addresses,
  guestUrl,
  isMain,
  required,
  userAgent,
} from "./environments.mjs";

/** Access sends a visitor it does not know to its own sign-in page. */
function refusedByAccess(response) {
  const location = response.headers.get("location");
  return (
    response.status >= 300 &&
    response.status < 400 &&
    location !== null &&
    new URL(location, "http://same.host").hostname.endsWith(
      ".cloudflareaccess.com",
    )
  );
}

function expect(truth, problem) {
  if (!truth) throw new Error(problem);
}

export async function smokeTest({
  name,
  subdomain,
  access,
  commit,
  send = fetch,
}) {
  const { platform } = addresses(name, subdomain);
  // A reserved name: nobody has it, and the database is asked for it.
  const nobody = guestUrl(name, "health", subdomain);
  const guests = new URL(nobody).origin;
  const ask = (url, headers) =>
    send(url, {
      headers: { "User-Agent": userAgent, ...headers },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });

  // First, and before the token is sent anywhere: nobody else gets in.
  for (const url of [
    `${platform}/`,
    `${platform}/api/health`,
    nobody,
    `${guests}/themes/garden/style.css`,
  ]) {
    const response = await ask(url);
    expect(
      refusedByAccess(response),
      `Not refused by Access without the token: ${url} answered ${response.status}.`,
    );
  }

  const home = await ask(`${platform}/`, access);
  expect(
    home.status === 200 &&
      home.headers.get("content-type")?.startsWith("text/html"),
    `The platform does not answer: ${home.status}.`,
  );

  const health = await ask(`${platform}/api/health`, access);
  expect(
    health.status === 200,
    `The API or its database does not answer: ${health.status}.`,
  );
  const state = await health.json();
  expect(state.database === true, "The API does not reach its database.");
  expect(
    state.commit === commit,
    `The live commit is ${state.commit}, not ${commit}.`,
  );

  const unknown = await ask(nobody, access);
  expect(
    unknown.status === 404 &&
      unknown.headers.get("x-frame-options") === "DENY" &&
      unknown.headers.get("content-type")?.startsWith("text/html"),
    `The invitation app gives ${unknown.status}, not its 404, for an unknown name.`,
  );

  // The guests' Worker says yes only to the commit it runs.
  const running = await ask(`${guests}/`, {
    ...access,
    "X-Expected-Commit": commit,
  });
  expect(running.status === 204, `The invitation app does not run ${commit}.`);
}

if (isMain(import.meta.url)) {
  const [name] = process.argv.slice(2);
  try {
    const values = required([
      "CLOUDFLARE_WORKERS_SUBDOMAIN",
      "CF_ACCESS_CLIENT_ID",
      "CF_ACCESS_CLIENT_SECRET",
      "DEPLOY_COMMIT",
    ]);
    const check = () =>
      smokeTest({
        name,
        subdomain: values.CLOUDFLARE_WORKERS_SUBDOMAIN,
        access: accessHeaders(values),
        commit: values.DEPLOY_COMMIT,
      });
    // A new version takes a moment to be everywhere.
    for (let attempt = 1; ; attempt++) {
      try {
        await check();
        break;
      } catch (error) {
        if (attempt === 12) throw error;
        await sleep(10_000);
      }
    }
    console.log(`${name}: the smoke test passed.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
