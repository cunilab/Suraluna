// What every answer of the Worker must look like.
import assert from "node:assert/strict";
import { get } from "node:http";

export function checkHeaders(response) {
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /frame-ancestors 'none'/,
  );
  assert.equal(
    response.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
}

export async function checkJson(response, status) {
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  assert.match(
    response.headers.get("content-type") ?? "",
    /^application\/json\b/,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  checkHeaders(response);
  return body;
}

/** A page made by the Worker for a guest, with its strict policy. */
export async function checkHtml(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  checkHeaders(response);
  const policy = response.headers.get("content-security-policy");
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /script-src 'self';/);
  assert.doesNotMatch(policy, /unsafe/);
  const html = await response.text();
  // The policy above would block these, so the page must not depend on them.
  assert.doesNotMatch(html, /<style|<[^>]+\sstyle=|<[^>]+\son\w+=/i);
  const countdown =
    /<script src="\/themes\/garden\/countdown\.js" defer><\/script>/g;
  assert.equal(
    (html.match(/<script/g) ?? []).length,
    (html.match(countdown) ?? []).length,
  );
  return html;
}

/** A browser navigation. `fetch` cannot send this header. */
export function navigate(url) {
  return new Promise((done, fail) => {
    get(
      url,
      { headers: { Accept: "text/html", "Sec-Fetch-Mode": "navigate" } },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (body += chunk));
        response.on("end", () =>
          done({
            status: response.statusCode,
            body,
            headers: response.headers,
          }),
        );
      },
    ).on("error", fail);
  });
}
