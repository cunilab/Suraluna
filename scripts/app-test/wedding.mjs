// Invented content of a wedding invitation.
import { randomBytes } from "node:crypto";

/** Next year, so that the countdown of the fixture is always running. */
export const weddingYear = new Date().getUTCFullYear() + 1;
export const weddingDate = `${weddingYear}-06-12`;

export function wedding(change = () => {}) {
  const content = {
    language: "id",
    groom: {
      call: "Raka",
      full: "Raka Aditya Pranata",
      parents: "Putra pertama dari Bapak Hendra & Ibu Maya",
    },
    bride: { call: "Nadia", full: "Nadia Kirana Putri", parents: "" },
    zone: "WIB",
    first: {
      name: "Akad Nikah",
      date: weddingDate,
      start: "09:00",
      end: "10:00",
      place: "Balai Kirana Wening",
      address: "Jalan Taman Kirana No. 12\nBandung",
      map: "",
    },
    second: null,
  };
  change(content);
  return content;
}

/** What a browser sends so that a first save can be repeated. */
export const attempt = () => randomBytes(16).toString("hex");
