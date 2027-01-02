import type { ApiError } from "@suraluna/contract";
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
  error?: ApiError;
  fields?: Errors;
  suggestion?: string | null;
  code?: string;
  revision?: number;
  address?: string;
  end_date?: string | null;
  matches?: boolean;
};

// The key travels only in this header, never in an HTTP address or log.
const auth = (value: string) => ({ Authorization: `Bearer ${value}` });

export function newEditKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Throws when the request or the answer is lost. */
async function sendSave(
  method: "POST" | "PUT",
  body: SaveContent & { revision?: number },
  credential: string,
): Promise<Answer> {
  const response = await fetch("/api/invitations", {
    method,
    headers: {
      "Content-Type": "application/json",
      ...auth(credential),
    },
    body: JSON.stringify(body),
  });
  return { ...(await response.json()), status: response.status };
}

type SaveContent = { address: string; content: WeddingContent };

export function saveInvitation(
  body: SaveContent & { revision: number },
  link: PrivateLink,
): Promise<Answer> {
  return sendSave("PUT", body, link);
}

export async function firstSave(
  body: SaveContent,
  key: string,
  received: (link: PrivateLink, answer: Answer, revision: number) => void,
): Promise<Answer> {
  const answer = await sendSave("POST", body, key);
  if (answer.status !== 200 && answer.status !== 201) return answer;
  const link = `${answer.code}.${key}`;
  // The unsaved text started at the first revision. Any changes from another
  // tab after that must go through the normal conflict flow.
  const needsUpdate = answer.matches === false;
  const revision = needsUpdate ? 0 : answer.revision!;
  received(link, answer, revision);
  return needsUpdate ? saveInvitation({ ...body, revision }, link) : answer;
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
