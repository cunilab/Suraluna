import { KEEP_DAYS } from "@suraluna/contract";
import { CopyLink } from "@/components/ui/copy-link";
import { Notice } from "@/components/ui/notice";
import { guestAddressOf } from "@/invitations/address";
import { codeOf, type PrivateLink } from "@/invitations/api";
import type { PaymentParts } from "@/invitations/editor";
import { useInvitationMessages } from "@/invitations/messages";
import { fill } from "@/site/fill";
import { pathFor } from "@/site/language";
import { useLanguage } from "@/site/language-context";
import { longDate } from "@/site/long-date";
import { useSiteMessages } from "@/site/messages";
import { useOrigin } from "@/site/use-origin";

/** What the customer must keep, and where their invitation stands. */
export function SavedPanel({
  link,
  address,
  endDate,
  payment,
}: {
  link: PrivateLink;
  address: string;
  /** Set once the invitation is online. */
  endDate: string | null;
  payment: PaymentParts;
}) {
  const language = useLanguage();
  const t = useInvitationMessages().saved;
  const { copy } = useSiteMessages();
  const origin = useOrigin();
  // Guest addresses use the protocol of this website.
  const protocol = origin.startsWith("https:") ? "https:" : "http:";
  return (
    <div className="space-y-4">
      <Notice tone="warning">
        <p className="font-heading text-lg font-bold">{t.keepTitle}</p>
        <p className="text-foreground">{t.keepText}</p>
        <CopyLink
          label={t.privateLabel}
          link={`${origin}${pathFor("/edit", language)}#${link}`}
          button={t.copyPrivate}
          texts={copy}
        />
      </Notice>
      <div className="space-y-2 rounded-3xl border border-border bg-card p-5 [overflow-wrap:anywhere]">
        {endDate ? (
          <>
            <p>
              <strong className="font-heading">
                {fill(t.publishedUntil, {
                  date: longDate(endDate, language),
                })}
              </strong>{" "}
              {t.share}
            </p>
            <CopyLink
              label={t.guestLabel}
              link={`${protocol}//${guestAddressOf(address)}`}
              button={t.copyGuest}
              texts={copy}
            />
          </>
        ) : (
          <>
            <p>
              <strong className="font-heading">{payment.notOpen}</strong>{" "}
              {fill(t.draft, { days: KEEP_DAYS })}
            </p>
            <p>
              {t.laterAddress} <strong>{guestAddressOf(address)}</strong>
            </p>
          </>
        )}
        {payment.code(codeOf(link))}
      </div>
    </div>
  );
}
