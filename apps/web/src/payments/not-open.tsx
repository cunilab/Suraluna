"use client";

import { usePaymentMessages } from "@/payments/messages";

export function NotOpen() {
  return usePaymentMessages().notOpen;
}
