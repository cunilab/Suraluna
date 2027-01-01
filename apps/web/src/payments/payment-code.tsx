"use client";

import { usePaymentMessages } from "@/payments/messages";

/** What the owner asks for, to find the invitation that was paid. */
export function PaymentCode({ code }: { code: string }) {
  const t = usePaymentMessages();
  return (
    <p className="text-sm text-muted-foreground">
      {t.code} <strong className="font-mono text-foreground">{code}</strong>
    </p>
  );
}
