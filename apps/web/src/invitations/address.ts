// The address guests open. The Worker checks it again and has the last word.

import {
  ADDRESS_MAX,
  ADDRESS_MIN,
  BASE_HOST,
  RESERVED_ADDRESSES,
} from "@suraluna/contract";

/** The host name guests open. */
export const guestHost = (address: string) => `${address}.${BASE_HOST}`;

const shape = new RegExp(
  `^(?=.{${ADDRESS_MIN},${ADDRESS_MAX}}$)[a-z0-9]+(-[a-z0-9]+)*$`,
);

export const isAddress = (address: string) => shape.test(address);

/** A saved invitation keeps its address, also one that is reserved by now. */
export const isReserved = (address: string, saved = "") =>
  address !== saved &&
  (RESERVED_ADDRESSES as readonly string[]).includes(address);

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
