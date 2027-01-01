import type { ReactNode } from "react";
import type { Language } from "@/site/language";
import { LanguageProvider } from "@/site/language-context";

/** The HTML around every page of one language. */
export function Document({
  language,
  children,
}: {
  language: Language;
  children: ReactNode;
}) {
  return (
    <html lang={language}>
      <body className="bg-background font-sans text-foreground antialiased">
        <LanguageProvider language={language}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
