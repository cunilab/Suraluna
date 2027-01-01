// The checks the browser can make before it sends a page. The Worker checks
// everything again (crates/core) and has the last word.

export type Person = { call: string; full: string; parents: string };
export type Event = {
  name: string;
  date: string;
  start: string;
  end: string;
  place: string;
  address: string;
  map: string;
};
export type Content = {
  groom: Person;
  bride: Person;
  zone: "WIB" | "WITA" | "WIT";
  first: Event;
  second: Event | null;
};
/** Messages keyed by field, such as `first.date` or `address`. */
export type Errors = Record<string, string>;

export const emptyEvent: Event = {
  name: "",
  date: "",
  start: "",
  end: "",
  place: "",
  address: "",
  map: "",
};

export const emptyContent: Content = {
  groom: { call: "", full: "", parents: "" },
  bride: { call: "", full: "", parents: "" },
  zone: "WIB",
  first: emptyEvent,
  second: null,
};

export const limits = {
  call: 30,
  full: 60,
  word: 24,
  parents: 120,
  name: 40,
  place: 60,
  location: 200,
  map: 500,
  address: 50,
};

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

/** A page address made from any text, for example "André & Zoë". */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}'’`]/gu, "")
    .replace(/[æðđıłøœßþ]/g, (letter) => otherLetters[letter])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, limits.address)
    .replace(/-+$/, "");
}

export function suggestAddress(groom: string, bride: string): string {
  return slug(`${groom} ${bride}`);
}

const required = "Isi bagian ini.";
const count = (text: string) => [...text].length;

export function check(content: Content, address: string): Errors {
  const errors: Errors = {};
  function text(field: string, value: string, max: number, optional = false) {
    const trimmed = value.trim();
    if (!trimmed && !optional) errors[field] = required;
    else if (count(trimmed) > max)
      errors[field] = `Paling banyak ${max} karakter.`;
  }

  for (const key of ["groom", "bride"] as const) {
    const person = content[key];
    for (const part of ["call", "full"] as const) {
      text(`${key}.${part}`, person[part], limits[part]);
      if (person[part].split(/\s+/).some((word) => count(word) > limits.word)) {
        errors[`${key}.${part}`] ??=
          `Satu kata paling panjang ${limits.word} karakter.`;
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
    if (!event.date) errors[`${key}.date`] = required;
    if (!event.start) errors[`${key}.start`] = required;
    if (event.end && event.start && event.end <= event.start) {
      errors[`${key}.end`] =
        "Jam selesai harus setelah jam mulai, atau kosongkan.";
    }
  }

  if (!/^(?=.{3,50}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(address)) {
    errors.address =
      "Pakai 3 sampai 50 huruf kecil, angka, atau tanda hubung. Awali dan akhiri dengan huruf atau angka.";
  }
  return errors;
}

/** Today in Jakarta as YYYY-MM-DD, the day the page's rules count in. */
export function jakartaToday(now = Date.now()): string {
  return new Date(now + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Three calendar months later, on the last day of a shorter month. */
export function offerEnd(start: string): string {
  const [year, month, day] = start.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + 3, 0)).getUTCDate();
  return new Date(Date.UTC(year, month + 2, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}

/** The first wedding day that falls after the page would close. */
export function dayAfterClosing(content: Content, end: string): string | null {
  const days = [content.first.date, content.second?.date ?? ""];
  return days.filter((day) => day > end).sort()[0] ?? null;
}

export function longDate(day: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}
