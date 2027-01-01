import en from "../../messages/en/payments.json";
import id from "../../messages/id/payments.json";
import { useLanguage } from "@/site/language-context";

// `satisfies` fails the type check when a language misses a text.
export const paymentMessages = { id, en: en satisfies typeof id };

export const usePaymentMessages = () => paymentMessages[useLanguage()];
