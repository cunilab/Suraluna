// The checks the browser can make before it sends an invitation. The Worker
// checks everything again (crates/core) and has the last word.
import { LIMITS, type ErrorCode } from "@suraluna/contract";
import { isAddress, isReserved } from "../address.ts";
import type { Errors } from "../errors.ts";
import type { WeddingContent } from "./content.ts";

const count = (text: string) => [...text].length;

/** `saved` is the address the saved invitation already has. */
export function check(
  content: WeddingContent,
  address: string,
  saved = "",
): Errors {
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
      text(`${key}.${part}`, person[part], LIMITS.person[part]);
      const { word } = LIMITS.person;
      if (person[part].split(/\s+/).some((typed) => count(typed) > word)) {
        fail(`${key}.${part}`, "word_too_long", word);
      }
    }
    text(`${key}.parents`, person.parents, LIMITS.person.parents, true);
  }

  for (const key of ["first", "second"] as const) {
    const event = content[key];
    if (!event) continue;
    text(`${key}.name`, event.name, LIMITS.event.name);
    text(`${key}.place`, event.place, LIMITS.event.place);
    text(`${key}.address`, event.address, LIMITS.event.address);
    text(`${key}.map`, event.map, LIMITS.event.map, true);
    if (!event.date) fail(`${key}.date`, "required");
    if (!event.start) fail(`${key}.start`, "required");
    // An end before the start is on the next day.
    if (event.end && event.end === event.start) {
      fail(`${key}.end`, "end_equals_start");
    }
  }

  if (!isAddress(address)) fail("address", "address_format");
  else if (isReserved(address, saved)) fail("address", "address_reserved");
  return errors;
}
