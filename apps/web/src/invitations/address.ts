// The address guests open. The Worker checks it again and has the last word.

export const ADDRESS_MAX = 50;

const shape = /^(?=.{3,50}$)[a-z0-9]+(-[a-z0-9]+)*$/;

export const isAddress = (address: string) => shape.test(address);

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
