import { ADDRESS_MAX, ADDRESS_MIN, type FieldError } from "@suraluna/contract";
import { useInvitationMessages } from "@/invitations/messages";
import { fill } from "@/site/fill";

export type { FieldError };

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
