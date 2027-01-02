// The language switch and what the browser keeps for it.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clearDraft,
  keepDraft,
  readDraft,
} from "../../apps/web/src/invitations/draft.ts";
import { pathFor } from "../../apps/web/src/site/language.ts";

test("the switch leads to the same page", () => {
  for (const [id, en] of [
    ["/", "/en"],
    ["/create", "/en/create"],
    ["/edit", "/en/edit"],
  ]) {
    assert.equal(pathFor(id, "en"), en);
    assert.equal(pathFor(en, "id"), id);
    assert.equal(pathFor(en, "en"), en);
    assert.equal(pathFor(id, "id"), id);
  }
  // Only the language prefix is a prefix.
  assert.equal(pathFor("/enam", "id"), "/enam");
});

test("typed text stays available after a failed load until it is restored", () => {
  const store = new Map();
  globalThis.sessionStorage = {
    setItem: (key, value) => store.set(key, value),
    getItem: (key) => store.get(key) ?? null,
    removeItem: (key) => store.delete(key),
  };
  const draft = { code: "A", address: "raka-nadia", revision: 2 };
  assert.ok(keepDraft(draft));
  assert.deepEqual(readDraft("A"), draft);
  assert.equal(readDraft("B"), null);
  clearDraft("B");
  assert.deepEqual(readDraft("A"), draft);
  clearDraft("A");
  assert.equal(readDraft("A"), null);
  globalThis.sessionStorage = undefined;
  // Without storage the browser must still warn before leaving.
  assert.equal(keepDraft(draft), false);
});
