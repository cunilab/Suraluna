// What guests see: safe, light and in the customer's language.
import assert from "node:assert/strict";
import { test } from "node:test";
import { daysAfter } from "./days.mjs";
import { checkHtml, checkJson } from "./responses.mjs";
import { startApp, startInvitationFiles } from "./start-app.mjs";
import { wedding, weddingYear } from "./wedding.mjs";

test("themes", async (t) => {
  const app = await startApp(t);
  const { create, save, read, preview, guest, draft, pay } = app;
  const { db, row, setEnd, today } = app;

  await t.test("shows HTML and script in any field as plain text", async () => {
    const attack = `"><script>a()</script>`;
    const content = wedding((c) => {
      for (const person of [c.groom, c.bride]) {
        person.call = person.full = person.parents = attack;
      }
      c.first.name = c.first.place = c.first.address = attack;
      c.second = { ...c.first, place: `${attack}'`, date: "2027-06-13" };
    });
    const page = await draft("attack", content);
    await checkJson(await pay(page.code, "attack-1"), 200);
    for (const html of [
      await checkHtml(await guest("attack"), 200),
      await checkHtml(await preview(page.link), 200),
    ]) {
      assert.ok(!html.includes("<script>"));
      assert.ok(!html.includes(`"><script`));
      assert.ok(html.includes("&quot;&gt;&lt;script&gt;a()&lt;/script&gt;"));
      assert.match(html, /<title>[^<]*&lt;/);
      assert.match(html, /name="description" content="[^"<>]*&lt;/);
    }
    for (const field of ["date", "start", "end", "map"]) {
      const result = await checkJson(
        await create(
          "attack-2",
          wedding((c) => (c.first[field] = attack)),
        ),
        422,
      );
      assert.deepEqual(Object.keys(result.fields), [`first.${field}`]);
    }
    for (const address of [attack, "a/b", "a%2f", "../buat"]) {
      const result = await checkJson(await create(address), 422);
      assert.deepEqual(Object.keys(result.fields), ["address"]);
    }
    const zone = wedding((c) => (c.zone = attack));
    assert.deepEqual(await checkJson(await create("attack-3", zone), 400), {
      error: "invalid_json",
    });
  });

  await t.test("accepts only https links to Google Maps", async () => {
    for (const map of [
      "http://maps.app.goo.gl/x",
      "javascript:alert(1)",
      "https://example.com/maps",
      "https://www.google.com/url?q=https://example.com",
      "https://maps.google.com@example.com/",
    ]) {
      const result = await checkJson(
        await create(
          "bad-map",
          wedding((c) => (c.first.map = map)),
        ),
        422,
      );
      assert.deepEqual(Object.keys(result.fields), ["first.map"], map);
    }
    const map = "https://maps.app.goo.gl/AbC123?g_st=iw&utm=1";
    const page = await draft(
      "good-map",
      wedding((c) => (c.first.map = map)),
    );
    const html = await checkHtml(await preview(page.link), 200);
    assert.ok(html.includes(`href="${map.replace("&", "&amp;")}"`));
  });

  await t.test("keeps the guest page light", async () => {
    const page = await draft("lightweight");
    await checkJson(await pay(page.code, "light-1"), 200);
    const file = await startInvitationFiles(t);
    const size = async (path) => {
      const response = await file(path);
      assert.equal(response.status, 200, path);
      return (await response.arrayBuffer()).byteLength;
    };
    const html = await checkHtml(await guest("lightweight"), 200);
    const css = await (await file("/themes/garden/fonts.css")).text();
    const linked = [...html.matchAll(/(?:href|src)="(\/[^"#]+)"/g)].map(
      (match) => match[1],
    );
    const fonts = [...css.matchAll(/url\("([^"]+)"\)/g)].map(
      (match) => match[1],
    );
    let total = Buffer.byteLength(html);
    let script = 0;
    let extra = 0;
    for (const path of new Set(linked)) {
      const bytes = await size(path);
      total += bytes;
      if (path.endsWith(".js")) script += bytes;
    }
    for (const path of fonts) {
      // The second set loads only for letters such as ł or ő.
      if (path.includes("latin-ext")) extra += await size(path);
      else total += await size(path);
    }
    t.diagnostic(
      `guest page: ${total} bytes, ${total + extra} with every letter set, ${script} bytes of JavaScript`,
    );
    assert.ok(script <= 5 * 1024, `${script} bytes of JavaScript`);
    assert.ok(total + extra <= 200 * 1024, `${total + extra} bytes`);
  });

  await t.test(
    "shows an invitation in the language it is saved with",
    async () => {
      const english = wedding((c) => (c.language = "en"));
      const page = await draft("two-languages", english);
      const loaded = await checkJson(await read(page.link), 200);
      assert.equal(loaded.content.language, "en");
      await checkJson(await pay(page.code, "language-1"), 200);
      for (const html of [
        await checkHtml(await guest("two-languages"), 200),
        await checkHtml(await preview(page.link), 200),
      ]) {
        for (const text of [
          '<html lang="en">',
          '<meta property="og:locale" content="en_US">',
          "<title>The Wedding of Raka &amp; Nadia</title>",
          `12 June ${weddingYear}.`,
          "Open invitation",
          "09:00 – 10:00 WIB",
          "<small>days</small>",
          "Open map",
          "Made with Suraluna",
          // What the customer typed is never translated.
          "Akad Nikah",
          "Putra pertama dari Bapak Hendra &amp; Ibu Maya",
        ]) {
          assert.ok(html.includes(text), text);
        }
        for (const text of ["Buka undangan", "Mempelai", "Dibuat dengan"]) {
          assert.ok(!html.includes(text), text);
        }
      }

      await checkJson(await save(page.link, 0, "two-languages"), 200);
      const indonesian = await checkHtml(await guest("two-languages"), 200);
      assert.match(indonesian, /<html lang="id">[^]*Buka undangan/);
      assert.match(indonesian, /09\.00 – 10\.00 WIB/);

      await checkJson(await save(page.link, 1, "two-languages", english), 200);
      await setEnd(page.code, daysAfter(today, -2));
      const closed = await checkHtml(await guest("two-languages"), 410);
      assert.match(closed, /<html lang="en">/);
      assert.match(
        closed,
        /This page is now closed\. Thank you for stopping by\./,
      );
      assert.ok(!closed.includes("Raka"));
    },
  );

  await t.test(
    "reads content saved without a language as Indonesian",
    async () => {
      const page = await draft("before-languages");
      const { content } = await row(page.code);
      const { language, ...older } = JSON.parse(content);
      assert.equal(language, "id");
      await db
        .prepare("UPDATE invitations SET content = ? WHERE code = ?")
        .bind(JSON.stringify(older), page.code)
        .run();
      const loaded = await checkJson(await read(page.link), 200);
      assert.equal(loaded.content.language, "id");
      assert.match(
        await checkHtml(await preview(page.link), 200),
        /<html lang="id">/,
      );
    },
  );

  await t.test("accepts an event that ends after midnight", async () => {
    const late = wedding((c) => {
      c.first.start = "19:00";
      c.first.end = "00:30";
    });
    const page = await draft("until-late", late);
    await checkJson(await pay(page.code, "late-1"), 200);
    assert.match(
      await checkHtml(await guest("until-late"), 200),
      /19\.00 – 00\.30 WIB/,
    );
    const same = wedding((c) => (c.first.end = c.first.start));
    const refused = await checkJson(await create("no-length", same), 422);
    assert.deepEqual(refused.fields, {
      "first.end": { code: "end_equals_start" },
    });
  });

  await t.test("shows the right numbers in the preview countdown", async () => {
    const date = daysAfter(today, 40);
    const page = await draft(
      "counting",
      wedding((c) => (c.first.date = date)),
    );
    const html = await checkHtml(await preview(page.link), 200);
    const [days, hours, minutes, seconds] = [
      ...html.matchAll(/<p><b>(\d+)<\/b>/g),
    ].map((match) => Number(match[1]));
    const shown = days * 86_400 + hours * 3600 + minutes * 60 + seconds;
    const left = (Date.parse(`${date}T09:00:00+07:00`) - Date.now()) / 1000;
    assert.ok(Math.abs(shown - left) < 30, `${shown} shown, ${left} left`);
  });
});
