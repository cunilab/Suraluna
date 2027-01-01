"use client";

import { Notice } from "@/components/ui/notice";
import { usePaymentMessages } from "@/payments/messages";
import { dayAfterClosing, jakartaToday, offerEnd } from "@/payments/offer";
import { fill } from "@/site/fill";
import { useLanguage } from "@/site/language-context";
import { longDate } from "@/site/long-date";

/** Warns when the page would close before one of the days it is about. */
export function ClosingNotice({
  endDate,
  days,
  beforeDay,
}: {
  /** Set once the invitation is online. */
  endDate: string | null;
  days: string[];
  /** Ends the sentence, with `{date}` for the day that would be missed. */
  beforeDay: string;
}) {
  const language = useLanguage();
  const t = usePaymentMessages().closing;
  const end = endDate ?? offerEnd(jakartaToday());
  const late = dayAfterClosing(days, end);
  if (!late) return null;
  return (
    <Notice tone="warning">
      <p>
        {endDate ? t.published : t.draft}{" "}
        <strong>{fill(t.closes, { date: longDate(end, language) })}</strong>
        {fill(beforeDay, { date: longDate(late, language) })}
      </p>
    </Notice>
  );
}
