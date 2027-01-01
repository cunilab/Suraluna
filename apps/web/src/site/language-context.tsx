"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Language } from "@/site/language";

const LanguageContext = createContext<Language>("id");

export function LanguageProvider({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export const useLanguage = () => useContext(LanguageContext);
