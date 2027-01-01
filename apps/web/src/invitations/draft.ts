// Typed text is carried to the other language's page in this tab only. The
// private key is not part of it: it stays after `#`.
import type { WeddingContent } from "@/invitations/wedding/content";

export type Draft = {
  /** Empty for an invitation that was never saved. */
  code: string;
  content: WeddingContent;
  address: string;
  addressTyped: boolean;
  revision: number;
  attempt: string;
};

const KEY = "suraluna.draft";

/** False when the browser keeps nothing, so that it still warns on leaving. */
export function keepDraft(draft: Draft): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** The draft kept for this invitation, removed as it is read. */
export function takeDraft(code: string): Draft | null {
  try {
    const kept = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const draft: Draft | null = kept ? JSON.parse(kept) : null;
    return draft?.code === code ? draft : null;
  } catch {
    return null;
  }
}
