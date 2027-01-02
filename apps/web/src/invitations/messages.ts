import type { ErrorCode } from "@suraluna/contract";
import en from "../../messages/en/invitations.json";
import id from "../../messages/id/invitations.json";
import { useLanguage } from "@/site/language-context";

// `satisfies` fails the type check when a field code of `core` has no text, or
// when a language misses a text.
export const invitationMessages = {
  id: id satisfies { errors: Record<ErrorCode, string> },
  en: en satisfies typeof id,
};

export const useInvitationMessages = () => invitationMessages[useLanguage()];
