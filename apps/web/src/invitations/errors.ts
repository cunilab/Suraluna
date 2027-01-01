import {
  invitationMessages,
  useInvitationMessages,
} from "@/invitations/messages";
import { fill } from "@/site/fill";

export type ErrorCode = keyof typeof invitationMessages.id.errors;
export type FieldError = { code: ErrorCode; max?: number };
/** Keyed by field, such as `first.date` or `address`. */
export type Errors = Record<string, FieldError>;

/** The words for an error code, in the language of the website. */
export function useErrorText() {
  const t = useInvitationMessages();
  return (error?: FieldError) =>
    error && fill(t.errors[error.code] ?? t.broken, { max: error.max ?? "" });
}
