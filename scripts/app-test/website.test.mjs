// The website in both languages, and what the switch between them carries.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkHeaders } from "./responses.mjs";
import { startApp } from "./start-app.mjs";

test("website", async (t) => {
  const app = await startApp(t, { migrate: false, guests: false });
  const { at } = app;

  await t.test("serves every page in Indonesian and in English", async () => {
    for (const [path, lang, title, other, text] of [
      ["/", "id", "Suraluna", "/en", /href="\/create"[^>]*>Buat undangan</],
      [
        "/en",
        "en",
        "Suraluna",
        "/",
        /href="\/en\/create"[^>]*>Create an invitation</,
      ],
      [
        "/create",
        "id",
        "Buat undangan – Suraluna",
        "/en/create",
        /Nama panggilan[^]*Bahasa undangan|Bahasa undangan[^]*Nama panggilan/,
      ],
      [
        "/en/create",
        "en",
        "Create an invitation – Suraluna",
        "/create",
        /Invitation language[^]*Nickname/,
      ],
      ["/edit", "id", "Ubah undangan – Suraluna", "/en/edit", /Memuat halaman/],
      [
        "/en/edit",
        "en",
        "Edit your invitation – Suraluna",
        "/edit",
        /Loading the page/,
      ],
    ]) {
      const response = await fetch(at(path));
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/);
      checkHeaders(response);
      const html = await response.text();
      assert.match(html, new RegExp(`<html lang="${lang}"`), path);
      assert.ok(html.includes(`<title>${title}</title>`), path);
      assert.match(
        html,
        lang === "id"
          ? /name="description" content="Buat halaman undangan/
          : /name="description" content="Make a wedding invitation/,
        path,
      );
      assert.match(html, text, path);
      const otherLang = lang === "id" ? "en" : "id";
      assert.match(
        html,
        new RegExp(`<a href="${other}" lang="${otherLang}"`),
        path,
      );
    }
    const slashed = await fetch(at("/en/"), { redirect: "manual" });
    assert.equal(slashed.headers.get("location"), "/en");
  });
});
