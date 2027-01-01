import type { Language } from "@/site/language";

/** A `YYYY-MM-DD` day with its weekday, as the language writes it. */
export function longDate(day: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}
