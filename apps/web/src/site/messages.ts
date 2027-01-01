import en from "../../messages/en/site.json";
import id from "../../messages/id/site.json";
import { useLanguage } from "@/site/language-context";

// `satisfies` fails the type check when a language misses a text.
export const siteMessages = { id, en: en satisfies typeof id };

export const useSiteMessages = () => siteMessages[useLanguage()];
