// The two languages of the website. Indonesian is at `/`, English at `/en`.

export type Language = "id" | "en";

export const otherLanguage = (language: Language): Language =>
  language === "id" ? "en" : "id";

/** The same page in the given language. */
export function pathFor(path: string, language: Language): string {
  const plain = path.replace(/^\/en(?=\/|$)/, "") || "/";
  if (language === "id") return plain;
  return plain === "/" ? "/en" : `/en${plain}`;
}
