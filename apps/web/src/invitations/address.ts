// The address guests open. The Worker checks it again and has the last word.

import {
  ADDRESS_MAX,
  ADDRESS_MIN,
  RESERVED_ADDRESSES,
  guestAddress,
} from "@suraluna/contract";
import type { Errors } from "./errors.ts";

/**
 * The address guests open, as this build of the website writes it. A build for
 * an online environment gets its setting from `scripts/deploy.mjs`.
 */
export const guestAddressOf = (address: string) =>
  guestAddress(
    address,
    process.env.NEXT_PUBLIC_GUEST_HOST,
    process.env.NEXT_PUBLIC_GUEST_FORM,
  );

const shape = new RegExp(
  `^(?=.{${ADDRESS_MIN},${ADDRESS_MAX}}$)[a-z0-9]+(-[a-z0-9]+)*$`,
);

export const isAddress = (address: string) => shape.test(address);

/** A saved invitation keeps its address, also one that is reserved by now. */
export const isReserved = (address: string, saved = "") =>
  address !== saved &&
  (RESERVED_ADDRESSES as readonly string[]).includes(address);

/** What is wrong with an address: its shape first, then whether it is free. */
export function addressProblem(address: string, saved = "") {
  if (!isAddress(address)) return "address_format" as const;
  if (isReserved(address, saved)) return "address_reserved" as const;
}

/** What the form shows: a reserved name is said without waiting for a save. */
export function shownErrors(
  errors: Errors,
  address: string,
  saved: string,
): Errors {
  return addressProblem(address, saved) === "address_reserved"
    ? { ...errors, address: { code: "address_reserved" } }
    : errors;
}

/** The errors once the address is another one: the old one's is gone. */
export function withoutAddressError(errors: Errors): Errors {
  const others = { ...errors };
  delete others.address;
  return others;
}

const otherLetters: Record<string, string> = {
  æ: "ae",
  ð: "d",
  đ: "d",
  ı: "i",
  ł: "l",
  ø: "o",
  œ: "oe",
  ß: "ss",
  þ: "th",
};

/** An address made from any text, for example "André & Zoë". */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}'’`]/gu, "")
    .replace(/[æðđıłøœßþ]/g, (letter) => otherLetters[letter])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, ADDRESS_MAX)
    .replace(/-+$/, "");
}
