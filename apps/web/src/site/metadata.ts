import type { Metadata } from "next";
import type { Language } from "@/site/language";
import { siteMessages } from "@/site/messages";

export function siteMetadata(language: Language): Metadata {
  const { title, description } = siteMessages[language];
  return { title, description, icons: "/brand/favicon.svg" };
}
