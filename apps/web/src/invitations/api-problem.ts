// What the form says when the API refuses. Every code of the API is here, and
// one this build does not know gets the general message.
import type { ApiError } from "@suraluna/contract";
import type { invitationMessages } from "@/invitations/messages";

type Messages = typeof invitationMessages.id;

const apiText: Record<ApiError, (t: Messages) => string> = {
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

export function apiProblem(code: string | undefined, t: Messages): string {
  return code && Object.hasOwn(apiText, code)
    ? apiText[code as ApiError](t)
    : t.broken;
}
