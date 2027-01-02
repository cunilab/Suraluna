"use client";

import { ACCESS_MONTHS, KEEP_DAYS, PRICE_IDR } from "@suraluna/contract";
import type { ReactNode } from "react";
import { Section } from "@/components/ui/section";
import { usePaymentMessages } from "@/payments/messages";
import { fill } from "@/site/fill";
import { useLanguage } from "@/site/language-context";

export function PriceSection({ children }: { children: ReactNode }) {
  const t = usePaymentMessages();
  const locale = useLanguage() === "id" ? "id-ID" : "en-US";
  const price = new Intl.NumberFormat(locale).format(PRICE_IDR);
  return (
    <Section title={t.title}>
      <p>
        <strong className="font-heading">{fill(t.price, { price })}</strong>
        {fill(t.offer, { months: ACCESS_MONTHS, days: KEEP_DAYS })}
      </p>
      {children}
    </Section>
  );
}
