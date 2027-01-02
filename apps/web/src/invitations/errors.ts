import {
  ADDRESS_MAX,
  ADDRESS_MIN,
  type ApiError,
  type ErrorCode,
  type FieldError,
} from "@suraluna/contract";
import {
  invitationMessages,
  useInvitationMessages,
} from "@/invitations/messages";
import { fill } from "@/site/fill";

export type { FieldError };

type Messages = typeof invitationMessages.id;

/** What the form says when the API refuses. Every code of the API is here. */
export const apiText: Record<ApiError, (t: Messages) => string> = {
  address_taken: (t) => t.errors.address_taken,
  body_too_large: (t) => t.broken,
  conflict: (t) => t.conflict.text,
  invalid: (t) => t.checkMarked,
  invalid_edit_key: (t) => t.broken,
  invalid_json: (t) => t.broken,
  invalid_transaction_number: (t) => t.broken,
  invitation_closed: (t) => t.unavailable.closed,
  invitation_incomplete: (t) => t.broken,
  method_not_allowed: (t) => t.broken,
  not_found: (t) => t.unavailable.unknown,
  transaction_already_used: (t) => t.broken,
  unauthorized: (t) => t.broken,
  unavailable: (t) => t.broken,
  unsupported_media_type: (t) => t.broken,
};
/** Keyed by field, such as `first.date` or `address`. */
export type Errors = Record<string, FieldError>;

/** The words for an error code, in the language of the website. */
export function useErrorText() {
  const t = useInvitationMessages();
  return (error?: FieldError) =>
    error &&
    fill(t.errors[error.code] ?? t.broken, {
      min: ADDRESS_MIN,
      max: error.code === "address_format" ? ADDRESS_MAX : (error.max ?? ""),
    });
}
