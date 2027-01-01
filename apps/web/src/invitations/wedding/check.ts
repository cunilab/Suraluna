// The checks the browser can make before it sends an invitation. The Worker
// checks everything again (crates/core) and has the last word.
import { isAddress } from "../address.ts";
import type { ErrorCode, Errors } from "../errors.ts";
import type { WeddingContent } from "./content.ts";

export const limits = {
  call: 30,
  full: 60,
  word: 24,
  parents: 120,
  name: 40,
  place: 60,
  location: 200,
  map: 500,
};

const count = (text: string) => [...text].length;

export function check(content: WeddingContent, address: string): Errors {
  const errors: Errors = {};
  function fail(field: string, code: ErrorCode, max?: number) {
    errors[field] ??= max === undefined ? { code } : { code, max };
  }
  function text(field: string, value: string, max: number, optional = false) {
    const trimmed = value.trim();
    if (!trimmed && !optional) fail(field, "required");
    else if (count(trimmed) > max) fail(field, "too_long", max);
  }

  for (const key of ["groom", "bride"] as const) {
    const person = content[key];
    for (const part of ["call", "full"] as const) {
      text(`${key}.${part}`, person[part], limits[part]);
      if (person[part].split(/\s+/).some((word) => count(word) > limits.word)) {
        fail(`${key}.${part}`, "word_too_long", limits.word);
      }
    }
    text(`${key}.parents`, person.parents, limits.parents, true);
  }

  for (const key of ["first", "second"] as const) {
    const event = content[key];
    if (!event) continue;
    text(`${key}.name`, event.name, limits.name);
    text(`${key}.place`, event.place, limits.place);
    text(`${key}.address`, event.address, limits.location);
    text(`${key}.map`, event.map, limits.map, true);
    if (!event.date) fail(`${key}.date`, "required");
    if (!event.start) fail(`${key}.start`, "required");
    // An end before the start is on the next day.
    if (event.end && event.end === event.start) {
      fail(`${key}.end`, "end_equals_start");
    }
  }

  if (!isAddress(address)) fail("address", "address_format");
  return errors;
}
