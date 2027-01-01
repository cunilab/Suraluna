import type { Errors } from "@/invitations/errors";
import type { WeddingContent } from "@/invitations/wedding/content";

/** The invitation code and key after `#` in a private link. */
export type PrivateLink = string;

export const codeOf = (link: PrivateLink) => link.split(".")[0];

export type StoredInvitation = {
  code: string;
  address: string;
  revision: number;
  content: WeddingContent;
  state: "draft" | "online";
  end_date: string | null;
};

export type Answer = {
  status: number;
  error?: string;
  fields?: Errors;
  suggestion?: string | null;
  code?: string;
  key?: string;
  revision?: number;
  address?: string;
};

// The key travels only in this header, never in an address or a log.
const auth = (link: PrivateLink) => ({ Authorization: `Bearer ${link}` });

export function newAttempt(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Throws when the request or the answer is lost. */
export async function saveInvitation(
  body: object,
  link: PrivateLink | null,
): Promise<Answer> {
  const response = await fetch("/api/invitations", {
    method: link ? "PUT" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(link && auth(link)),
    },
    body: JSON.stringify(body),
  });
  return { ...(await response.json()), status: response.status };
}

export async function readInvitation(
  link: PrivateLink,
): Promise<{ status: number; invitation: StoredInvitation }> {
  const response = await fetch("/api/invitations", { headers: auth(link) });
  return { status: response.status, invitation: await response.json() };
}

export async function readPreview(link: PrivateLink): Promise<string> {
  const response = await fetch("/api/invitations/preview", {
    headers: auth(link),
  });
  if (!response.ok) throw new Error("No preview");
  return response.text();
}
