"use client";

// The form of an invitation, with what the payments area shows inside it.
import { Editor, type PaymentParts } from "@/invitations/editor";
import { ClosingNotice } from "@/payments/closing-notice";
import { NotOpen } from "@/payments/not-open";
import { PaymentCode } from "@/payments/payment-code";
import { PriceSection } from "@/payments/price-section";

const payment: PaymentParts = {
  closing: (endDate, days, beforeDay) => (
    <ClosingNotice endDate={endDate} days={days} beforeDay={beforeDay} />
  ),
  price: (warning) => <PriceSection>{warning}</PriceSection>,
  notOpen: <NotOpen />,
  code: (code) => <PaymentCode code={code} />,
};

export function InvitationEditor({ mode }: { mode: "new" | "edit" }) {
  return <Editor mode={mode} payment={payment} />;
}
