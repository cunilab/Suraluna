"use client";

import Link from "next/link";
import { pathFor } from "@/site/language";
import { useLanguage } from "@/site/language-context";
import { LanguageSwitch } from "@/site/language-switch";
import { useSiteMessages } from "@/site/messages";

export function Header() {
  const language = useLanguage();
  const t = useSiteMessages();
  return (
    <header className="flex items-center justify-between gap-3 border-b border-border py-7 sm:py-9">
      <Link href={pathFor("/", language)} prefetch={false}>
        <picture>
          <source
            media="(prefers-color-scheme: dark)"
            srcSet="/brand/suraluna-wide-colour-for-dark.svg"
          />
          <img
            src="/brand/suraluna-wide-colour-for-light.svg"
            alt={t.home.label}
            width="152"
            height="35"
          />
        </picture>
      </Link>
      <LanguageSwitch />
    </header>
  );
}
