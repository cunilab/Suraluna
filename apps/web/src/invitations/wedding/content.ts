// What a wedding invitation holds, as the API reads and writes it.
import type { Event, WeddingContent } from "@suraluna/contract";

export type { Event, Person, WeddingContent, Zone } from "@suraluna/contract";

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
