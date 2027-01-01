// Typed text is carried to the other language's page in this tab only. The
// edit link stays after `#`. An unanswered first save carries its pending key.
import type { WeddingContent } from "@/invitations/wedding/content";

export type Draft = {
  /** Empty for an invitation that was never saved. */
  code: string;
  content: WeddingContent;
  address: string;
  addressTyped: boolean;
  revision: number;
  pendingKey?: string;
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

/** Read the draft without consuming it. Loading the invitation can fail. */
export function readDraft(code: string): Draft | null {
  try {
    const kept = sessionStorage.getItem(KEY);
    const draft: Draft | null = kept ? JSON.parse(kept) : null;
    return draft?.code === code ? draft : null;
  } catch {
    return null;
  }
}

export function clearDraft(code: string) {
  try {
    if (readDraft(code)) sessionStorage.removeItem(KEY);
  } catch {
    // The text is already back in the form.
  }
}
