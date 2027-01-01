import en from "../../messages/en/invitations.json";
import id from "../../messages/id/invitations.json";
import { useLanguage } from "@/site/language-context";

// `satisfies` fails the type check when a language misses a text.
export const invitationMessages = { id, en: en satisfies typeof id };

export const useInvitationMessages = () => invitationMessages[useLanguage()];
