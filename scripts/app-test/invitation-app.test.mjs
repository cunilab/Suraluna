// The invitation app in both address forms, the local one by host name and the
// online one by path: what shows an invitation, that everything else is one 404,
// that it only reads, and that the platform shows none.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  BASE_HOST,
  RESERVED_ADDRESSES,
} from "../../packages/contract/index.ts";
import { smokeTest } from "../smoke-test.mjs";
import { daysAfter } from "./days.mjs";
import { checkHeaders, checkHtml, checkJson, navigate } from "./responses.mjs";
import {
  sample,
  startApp,
  startGuestsInFront,
  startInvitationFiles,
} from "./start-app.mjs";
import { editKey, wedding } from "./wedding.mjs";

const guestFiles = new URL("../../apps/invitation/public/", import.meta.url);

/** Everything of an answer, without the headers that differ every time. */
async function whole(response) {
  const headers = Object.fromEntries(response.headers);
  delete headers.date;
  delete headers["cf-ray"];
  // Whether the asset server had its file at hand already.
  delete headers["cf-cache-status"];
  return { status: response.status, headers, body: await response.text() };
}

/** Every table with its rows, and how the tables are made. */
async function everything(db) {
  const all = async (sql) => (await db.prepare(sql).all()).results;
  // Names that start with `_cf_` are D1's own, and closed to us.
  const schema = await all(
    `SELECT type, name, sql FROM sqlite_schema
     WHERE substr(name, 1, 4) <> '_cf_' ORDER BY name`,
  );
  const rows = {};
  for (const { type, name } of schema) {
    if (type === "table") rows[name] = await all(`SELECT * FROM "${name}"`);
  }
  return { schema, rows };
}

/** What only one form has: how it is opened, and what else must show nothing. */
const forms = {
  "by host name": {
    environment: "local",
    opens: [
      [`raka-nadia.${BASE_HOST}`],
      ["raka-nadia.localhost"],
      ["raka-nadia.localhost:9999"],
      ["RAKA-Nadia.LocalHost:8788"],
    ],
    nothing: [
      // The base host alone, deeper names and other hosts.
      BASE_HOST,
      "localhost",
      "a.raka-nadia.localhost",
      "raka-nadia.a.localhost",
      "raka-nadia.example.com",
      "raka-nadia.localhost.example.com",
      "raka-nadia.localhost.",
      "raka-nadialocalhost",
      "127.0.0.1:8788",
      "[::1]:8788",
      // Reserved and badly formed names.
      "www.localhost",
      "api.localhost",
      "ab.localhost",
      "-raka.localhost",
      "raka--nadia.localhost",
      "raka_nadia.localhost",
      // Drafts and deleted invitations.
      "still-draft.localhost",
      "already-gone.localhost",
    ].map((host) => [host]),
    // After an invitation's own link there is nothing else.
    after: [
      "/raka-nadia",
      "/api",
      "/api/health",
      "/api/invitations",
      "/api/invitations/preview",
      "//",
      "/index.html",
      "/404",
      "/create",
    ],
  },
  "by path": {
    environment: "staging",
    opens: [
      ["", "/raka-nadia"],
      ["", "/Raka-Nadia"],
      ["", "/raka-nadia?from=chat"],
    ],
    nothing: [
      "/",
      "//",
      "//raka-nadia",
      "/raka-nadia/",
      "/raka-nadia/more",
      "/a/raka-nadia",
      // Reserved and badly formed names.
      "/www",
      "/api",
      "/ab",
      "/-raka",
      "/raka--nadia",
      "/raka_nadia",
      "/raka%2Dnadia",
      "/raka-nadia.html",
      // Drafts and deleted invitations.
      "/still-draft",
      "/already-gone",
    ]
      .map((path) => ["", path])
      // A host name names nobody here.
      .concat([["raka-nadia.localhost", "/"]]),
    after: [
      "/raka-nadia",
      "/api/health",
      "/api/invitations",
      "/api/invitations/preview",
      "//",
      "/index.html",
      "/404",
    ],
  },
};

for (const [form, how] of Object.entries(forms)) {
  test(`the invitation app, ${form}`, (t) => invitationApp(t, how));
}

async function invitationApp(t, { environment, opens, nothing, after }) {
  const app = await startApp(t, { environment });
  const { at, visit, guest, guestHost, draft, pay, db, row, setEnd } = app;
  const { server, create, save, today, token, api } = app;
  // A case without a host is a path on the guests' host.
  const open = ([host, path]) => visit(host || guestHost, path);

  const online = await draft("raka-nadia");
  await (await pay(online.code, "host-1")).text();
  await draft("still-draft");
  const deleted = await draft("already-gone");
  await (await pay(deleted.code, "host-2")).text();
  await setEnd(deleted.code, daysAfter(today, -31));

  const unknown = await whole(await guest("nobody-here"));

  await t.test("shows an invitation at its address", async () => {
    for (const request of opens) {
      const html = await checkHtml(await open(request), 200);
      assert.match(
        html,
        /<title>Undangan Pernikahan Raka &amp; Nadia/,
        request.join(" "),
      );
    }
    // Chat apps add a query to a shared link.
    await checkHtml(await guest("raka-nadia", "/?from=chat"), 200);
    const head = await guest("raka-nadia", "/", { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("cache-control"), "no-store");
    assert.equal(await head.text(), "");
  });

  await t.test("has its own small 404", async () => {
    assert.equal(unknown.status, 404);
    assert.match(unknown.headers["content-type"], /^text\/html\b/);
    const html = await checkHtml(await guest("nobody-here"), 404);
    assert.match(html, /<h1>Halaman tidak ditemukan\.<\/h1>/);
    assert.match(html, /<p lang="en">Page not found\.<\/p>/);
    assert.doesNotMatch(html, /_next|beranda/, "no look of the platform");
  });

  await t.test("gives one 404 to every request without a page", async () => {
    for (const request of nothing) {
      const response = await open(request);
      assert.deepEqual(await whole(response), unknown, request.join(" "));
    }
  });

  await t.test("lets an invitation keep a name reserved later", async () => {
    // Saved before the name was reserved.
    const reservedLater = async (before, word) => {
      const saved = await draft(before);
      await db
        .prepare("UPDATE invitations SET address = ? WHERE code = ?")
        .bind(word, saved.code)
        .run();
      return saved;
    };
    const refused = async (response, code) => {
      const { fields } = await checkJson(response, 422);
      assert.equal(fields.address.code, code);
    };

    const published = await reservedLater("was-free-once", "docs");
    await (await pay(published.code, "host-3")).text();
    await checkHtml(await guest("docs"), 200);
    await checkJson(await save(published.link, 0, "docs"), 200);
    await refused(await save(published.link, 1, "docs-two"), "address_fixed");

    const unpublished = await reservedLater("was-free-too", "blog");
    await checkJson(await save(unpublished.link, 0, "blog"), 200);
    await refused(await save(unpublished.link, 1, "admin"), "address_reserved");
    await (await pay(unpublished.code, "host-4")).text();
    await checkHtml(await guest("blog"), 200);

    // A name given up, or never held, is chosen like any other.
    const moved = await reservedLater("was-free-also", "shop");
    await checkJson(await save(moved.link, 0, "moved-away"), 200);
    await refused(await save(moved.link, 1, "shop"), "address_reserved");
    await refused(await create("api"), "address_reserved");
  });

  await t.test("gives the one 404 for a reserved name nobody has", async () => {
    for (const word of RESERVED_ADDRESSES) {
      if (word === "docs" || word === "blog") continue;
      assert.deepEqual(await whole(await guest(word)), unknown, word);
    }
  });

  await t.test("loads only what guests may see", async () => {
    // A row that reached the app would fail: its date cannot be read.
    const hidden = await draft("hidden-draft");
    await db
      .prepare("UPDATE invitations SET last_changed_on = ? WHERE code = ?")
      .bind("unreadable", hidden.code)
      .run();
    assert.deepEqual(await whole(await guest("hidden-draft")), unknown);

    // The last day online, the first closed, the last kept and the first gone.
    const border = await draft("border-days");
    await (await pay(border.code, "host-5")).text();
    for (const [daysAgo, status] of [
      [0, 200],
      [1, 410],
      [30, 410],
      [31, 404],
    ]) {
      await setEnd(border.code, daysAfter(today, -daysAgo));
      const response = await guest("border-days");
      assert.equal(response.status, status, `ended ${daysAgo} days ago`);
      await response.text();
    }
  });

  await t.test("changes nothing when guests look", async () => {
    const closed = await draft("closed-page");
    await (await pay(closed.code, "host-6")).text();
    await setEnd(closed.code, daysAfter(today, -1));
    const before = await everything(db);
    assert.ok(before.rows.invitations.length && before.rows.payments.length);
    for (const [address, status] of [
      ["raka-nadia", 200],
      ["closed-page", 410],
      ["still-draft", 404],
      ["nobody-here", 404],
    ]) {
      for (const method of ["GET", "HEAD"]) {
        const response = await guest(address, "/", { method });
        assert.equal(response.status, status, `${method} ${address}`);
        checkHeaders(response);
        await response.text();
      }
    }
    await checkHtml(await guest("closed-page"), 410);
    assert.deepEqual(await everything(db), before);
  });

  await t.test("takes a method for what it says, not for GET", async () => {
    // workers-rs reads a method it does not know as GET.
    const methods = ["PROPFIND", "MKCOL"];
    for (const method of methods) {
      const shown = await guest("raka-nadia", "/", { method });
      assert.equal(shown.status, 405, method);
      assert.equal(shown.headers.get("allow"), "GET, HEAD");
      await shown.text();

      const admin = `/api/admin/invitations/${online.code}/payments`;
      for (const [path, bearer] of [
        ["/api/health", undefined],
        ["/api/invitations", online.link],
        ["/api/invitations/preview", online.link],
        [admin, token],
      ]) {
        const response = await fetch(at(path), {
          method,
          headers: bearer && { Authorization: `Bearer ${bearer}` },
        });
        assert.equal(response.status, 405, `${method} ${path}`);
        assert.deepEqual(await response.json(), {
          error: "method_not_allowed",
        });
      }
    }
  });

  await t.test("has no other path and no API", async () => {
    for (const path of [
      ...after,
      `/api/admin/invitations/${online.code}/payments`,
    ]) {
      const response = await guest("raka-nadia", path, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.deepEqual(await whole(response), unknown, path);
    }
  });

  await t.test("says yes to the commit it runs, and nothing else", async () => {
    const asking = (commit) => ({ headers: { "X-Expected-Commit": commit } });
    const ask = (address, commit, init) =>
      guest(address, "/", { ...asking(commit), ...init });
    // Only an online environment has a commit to say yes to.
    if (environment === "local") {
      const response = await ask("nobody-here", sample.commit);
      assert.deepEqual(await whole(response), unknown);
    } else {
      const yes = await ask("nobody-here", sample.commit);
      assert.equal(yes.status, 204);
      checkHeaders(yes);
      assert.equal(await yes.text(), "");
      const posted = await ask("nobody-here", sample.commit, {
        method: "POST",
      });
      assert.equal(posted.status, 405);
      await posted.text();
    }
    for (const commit of ["f".repeat(40), sample.commit.slice(0, 39), ""]) {
      const response = await ask("nobody-here", commit);
      assert.deepEqual(await whole(response), unknown, commit);
      await checkHtml(await ask("raka-nadia", commit), 200);
    }
  });

  await t.test("answers only GET and HEAD, and writes nothing", async () => {
    const before = await everything(db);
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      for (const path of [
        "/",
        "/api/invitations",
        `/api/admin/invitations/${online.code}/payments`,
      ]) {
        const response = await guest("raka-nadia", path, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: method === "OPTIONS" ? undefined : '{"transaction_number":"x"}',
        });
        assert.equal(response.status, 405, `${method} ${path}`);
        assert.equal(response.headers.get("allow"), "GET, HEAD");
        assert.equal(response.headers.get("cache-control"), "no-store");
        checkHeaders(response);
        await response.text();
      }
    }
    assert.deepEqual(await everything(db), before);
  });

  await t.test("fails safely and keeps names out of the logs", async () => {
    const broken = await draft("broken-content");
    await (await pay(broken.code, "host-broken")).text();
    const { content } = await row(broken.code);
    const put = (value) =>
      db
        .prepare("UPDATE invitations SET content = ? WHERE code = ?")
        .bind(value, broken.code)
        .run();
    await put("not JSON with Raka");
    server.clearLogs();
    const html = await checkHtml(await guest("broken-content"), 503);
    assert.match(html, /terjadi kesalahan[^]*<p lang="en">Sorry/);
    await put(content);
    const logs = server.getLogs().map((entry) => entry.message);
    assert.match(logs.join("\n"), /Request failed \(\w+\)/);
    for (const value of ["broken-content", "Raka", guestHost, broken.code]) {
      assert.ok(!logs.join("\n").includes(value), `logged: ${value}`);
    }
  });

  await t.test("is the only one that shows invitations", async () => {
    // The platform answers an online invitation's old path like any unknown one.
    const missing = await whole(await fetch(at("/nobody-here")));
    assert.equal(missing.status, 404);
    assert.match(missing.body, /Kembali ke beranda/);
    assert.equal(missing.headers["cache-control"], "no-store");
    for (const path of ["/raka-nadia", "/raka-nadia/", "/still-draft"]) {
      const response = await fetch(at(path), { redirect: "manual" });
      assert.deepEqual(await whole(response), missing, path);
    }
    const browser = await navigate(at("/raka-nadia"));
    assert.equal(browser.status, 404);
    assert.equal(browser.body, missing.body);
    const posted = await fetch(at("/raka-nadia"), { method: "POST" });
    assert.equal(posted.status, 404);
    await posted.text();
  });

  if (environment !== "staging") return;
  await t.test("passes the smoke test behind Access", async () => {
    const { check, asked } = behindAccess(app);
    const before = await everything(db);
    await check(sample.commit);
    await assert.rejects(check("f".repeat(40)), /live commit is 0123456789/);
    assert.deepEqual(await everything(db), before, "it writes nothing");
    assert.deepEqual([...new Set(asked)], ["GET"]);
  });
}

/** The smoke test of staging against the Workers of `app`, behind an Access. */
function behindAccess({ visit, guestHost, api }) {
  const access = { "CF-Access-Client-Id": "a robot" };
  const asked = [];
  // Without Access's headers nobody gets in.
  const send = (url, init) => {
    if (!init.headers["CF-Access-Client-Id"]) {
      const signIn = "https://team.cloudflareaccess.com/cdn-cgi/access/login";
      return new Response(null, {
        status: 302,
        headers: { location: signIn },
      });
    }
    const { host, pathname } = new URL(url);
    asked.push(init.method ?? "GET");
    const { headers } = init;
    return host === guestHost
      ? visit(host, pathname, { headers })
      : api(pathname, { headers });
  };
  const check = (commit) =>
    smokeTest({
      name: "staging",
      subdomain: sample.subdomain,
      access,
      commit,
      send,
    });
  return { check, asked };
}

test("the smoke test sees an old invitation app", async (t) => {
  // The platform was sent up, the guests' Worker is still the one before.
  const app = await startApp(t, {
    environment: "staging",
    invitationCommit: "f".repeat(40),
  });
  await assert.rejects(
    behindAccess(app).check(sample.commit),
    /^Error: The invitation app does not run 0123456789/,
  );
});

test("static files and addresses by path, as online", async (t) => {
  const { token, platform, guests } = await startGuestsInFront(t);
  const ask = (path, link, body) =>
    platform.fetch(`http://platform.example${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${link}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const body = { address: "raka-nadia", content: wedding() };
  const saved = await ask("/api/invitations", editKey(), body);
  const { code } = await checkJson(saved, 201);
  await checkJson(
    await ask(`/api/admin/invitations/${code}/payments`, token, {
      transaction_number: "front-1",
    }),
    200,
  );

  const html = await checkHtml(await guests("/raka-nadia"), 200);
  // Every file the page names loads from the same host.
  const files = [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.ok(files.includes("/themes/garden/style.css"), files.join());
  for (const path of files) {
    const response = await guests(path);
    assert.equal(response.status, 200, path);
    await response.arrayBuffer();
  }
  // A browser's own visit reaches the Worker too, not only the files.
  const visited = await guests("/raka-nadia", {
    headers: { Accept: "text/html", "Sec-Fetch-Mode": "navigate" },
  });
  await checkHtml(visited, 200);
  await checkHtml(await guests("/nobody-here"), 404);
  await checkHtml(await guests("/"), 404);
  const head = await guests("/raka-nadia", { method: "HEAD" });
  assert.equal(head.status, 200);
  const posted = await guests("/raka-nadia", { method: "POST" });
  assert.equal(posted.status, 405);
  await posted.text();
});

test("the theme's files", async (t) => {
  const file = await startInvitationFiles(t);
  const app = await startApp(t, { migrate: false, guests: false });
  const paths = (
    await readdir(guestFiles, { recursive: true, withFileTypes: true })
  )
    .filter((entry) => entry.isFile() && entry.name !== "_headers")
    .map(
      (entry) =>
        `${entry.parentPath}/${entry.name}`
          .replaceAll("\\", "/")
          .split("/apps/invitation/public")[1],
    );
  assert.ok(paths.includes("/themes/garden/style.css"), paths.join());

  for (const path of paths) {
    const response = await file(path);
    assert.equal(response.status, 200, path);
    checkHeaders(response);
    assert.doesNotMatch(
      response.headers.get("content-security-policy"),
      /unsafe/,
    );
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.deepEqual(bytes, await readFile(new URL(`.${path}`, guestFiles)));
    // The preview loads the same files from the platform.
    const preview = await fetch(app.at(path));
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), bytes, path);
  }

  const posted = await file("/themes/garden/style.css", { method: "POST" });
  assert.equal(posted.status, 405);
  await posted.text();
  for (const path of ["/_headers", "/themes/garden", "/nothing.css"]) {
    const response = await file(path);
    assert.equal(response.status, 404, path);
    await response.text();
  }
});
