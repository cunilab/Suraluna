"use client";

// The page around the form: what is said before, above and instead of it.
import type { ReactNode } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { FormFields } from "@/invitations/form-fields";
import { useInvitationMessages } from "@/invitations/messages";
import { Preview } from "@/invitations/preview";
import { SavedPanel } from "@/invitations/saved-panel";
import { useInvitation } from "@/invitations/use-invitation";
import { Header } from "@/site/header";
import { pathFor } from "@/site/language";
import { useLanguage } from "@/site/language-context";

/** What the payments area shows inside this page. The route puts it there. */
export type PaymentParts = {
  /** Warns when the page would close before one of these days. */
  closing: (
    endDate: string | null,
    days: string[],
    beforeDay: string,
  ) => ReactNode;
  /** The price section of the form, with that warning. */
  price: (warning: ReactNode) => ReactNode;
  /** Said while the invitation is a draft. */
  notOpen: ReactNode;
  /** What the owner needs to confirm a payment. */
  code: (code: string) => ReactNode;
};

export function Editor({
  mode,
  payment,
}: {
  mode: "new" | "edit";
  payment: PaymentParts;
}) {
  const language = useLanguage();
  const t = useInvitationMessages();
  const invitation = useInvitation(mode);
  const { load, link, content, endDate } = invitation;
  const warning = payment.closing(
    endDate,
    [content.first.date, content.second?.date ?? ""],
    t.wedding.beforeDay,
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 sm:px-6">
      <Header />
      <main className="space-y-6 py-8">
        <h1 className="text-center font-heading text-3xl font-bold sm:text-4xl">
          {link
            ? t.heading.saved
            : mode === "new"
              ? t.heading.create
              : t.heading.edit}
        </h1>
        <noscript>
          <p className="text-center">{t.noScript}</p>
        </noscript>

        {load === "loading" && (
          <p role="status" className="text-center">
            {t.loading}
          </p>
        )}
        {load !== "loading" && load !== "ready" && (
          <div className="space-y-4 text-center">
            <Notice tone="error">
              <p>{t.unavailable[load]}</p>
            </Notice>
            {load === "failed" ? (
              <Button onClick={() => window.location.reload()}>
                {t.retry}
              </Button>
            ) : (
              <a href={pathFor("/create", language)} className={buttonClass}>
                {t.createNew}
              </a>
            )}
          </div>
        )}

        {load === "ready" && (
          <>
            {link && (
              <>
                {invitation.saved && (
                  <Notice tone="success">
                    <p>{invitation.saved}</p>
                  </Notice>
                )}
                <SavedPanel
                  link={link}
                  address={invitation.savedAddress}
                  endDate={endDate}
                  payment={payment}
                />
                {warning}
                <Preview link={link} revision={invitation.revision} />
                <h2 className="pt-4 text-center font-heading text-2xl font-bold">
                  {t.changeContent}
                </h2>
              </>
            )}
            <FormFields invitation={invitation}>
              {payment.price(warning)}
            </FormFields>
          </>
        )}
      </main>
    </div>
  );
}
