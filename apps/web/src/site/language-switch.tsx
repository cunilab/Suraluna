"use client";

import { usePathname } from "next/navigation";
import { otherLanguage, pathFor } from "@/site/language";
import { useLanguage } from "@/site/language-context";
import { useSiteMessages } from "@/site/messages";

/** Sent before leaving for the other language, so that typed text is kept. */
export const LANGUAGE_SWITCH = "suraluna:language-switch";

/** To the same page in the other language, with everything after `#`. */
export function LanguageSwitch() {
  const other = otherLanguage(useLanguage());
  const path = usePathname();
  const { otherLanguage: name } = useSiteMessages();

  // Read the address when the link is used: the form changes it after a save.
  function point(link: HTMLAnchorElement) {
    link.href = pathFor(window.location.pathname, other) + window.location.hash;
  }

  return (
    <a
      href={pathFor(path, other)}
      lang={other}
      hrefLang={other}
      className="inline-flex min-h-11 items-center rounded-full border border-field-line bg-card px-4 text-sm text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      onPointerDown={(event) => point(event.currentTarget)}
      onFocus={(event) => point(event.currentTarget)}
      onClick={(event) => {
        point(event.currentTarget);
        // A click with a modifier opens a new tab, and this one stays.
        const leaves = !(event.ctrlKey || event.metaKey || event.shiftKey);
        if (leaves) window.dispatchEvent(new Event(LANGUAGE_SWITCH));
      }}
    >
      {name}
    </a>
  );
}
