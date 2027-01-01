// A text that one language misses, or that nobody translated, fails here. The
// guest page's messages are checked in crates/core.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const messages = new URL("../../apps/web/messages/", import.meta.url);
const read = (language, file) =>
  JSON.parse(readFileSync(new URL(`${language}/${file}`, messages), "utf8"));

/** Every text with its path, such as `save.first`. */
function texts(value, path = "") {
  if (typeof value === "string") return [[path, value]];
  return Object.entries(value).flatMap(([key, inner]) =>
    texts(inner, path ? `${path}.${key}` : key),
  );
}

const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

test("both languages have the same messages", () => {
  assert.deepEqual(readdirSync(messages).sort(), ["en", "id"]);
  const files = readdirSync(new URL("id/", messages)).sort();
  assert.deepEqual(readdirSync(new URL("en/", messages)).sort(), files);
  for (const file of files) {
    const id = new Map(texts(read("id", file)));
    const en = new Map(texts(read("en", file)));
    assert.deepEqual([...en.keys()].sort(), [...id.keys()].sort(), file);
    for (const [path, text] of id) {
      assert.ok(text.trim() && en.get(path).trim(), `${file} ${path} is empty`);
      assert.deepEqual(
        placeholders(en.get(path)),
        placeholders(text),
        `${file} ${path}`,
      );
    }
  }
});
