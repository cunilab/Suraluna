// What a wedding invitation holds, as the API reads and writes it.
import type { Language } from "../../site/language.ts";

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

export type Zone = "WIB" | "WITA" | "WIT";

export type WeddingContent = {
  /** What guests read: chosen apart from the language of the website. */
  language: Language;
  groom: Person;
  bride: Person;
  zone: Zone;
  first: Event;
  second: Event | null;
};

export const emptyEvent: Event = {
  name: "",
  date: "",
  start: "",
  end: "",
  place: "",
  address: "",
  map: "",
};

export const emptyContent: WeddingContent = {
  language: "id",
  groom: { call: "", full: "", parents: "" },
  bride: { call: "", full: "", parents: "" },
  zone: "WIB",
  first: emptyEvent,
  second: null,
};
