"use client";

import type { ReactNode } from "react";
import { Section } from "@/components/ui/section";
import { usePaymentMessages } from "@/payments/messages";

export function PriceSection({ children }: { children: ReactNode }) {
  const t = usePaymentMessages();
  return (
    <Section title={t.title}>
      <p>
        <strong className="font-heading">{t.price}</strong>
        {t.offer}
      </p>
      {children}
    </Section>
  );
}
