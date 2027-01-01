import type { Content, Errors } from "@/invitations/wedding/rules";

/** The page code and key after `#` in a private link. */
export type PrivateLink = string;

export type StoredPage = {
  code: string;
  address: string;
  revision: number;
  content: Content;
  state: "draft" | "online";
  end_date: string | null;
};

export type Answer = {
  status: number;
  error?: string;
  fields?: Errors;
  message?: string;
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
export async function savePage(
  body: object,
  link: PrivateLink | null,
): Promise<Answer> {
  const response = await fetch("/api/page", {
    method: link ? "PUT" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(link && auth(link)),
    },
    body: JSON.stringify(body),
  });
  return { ...(await response.json()), status: response.status };
}

export async function readPage(
  link: PrivateLink,
): Promise<{ status: number; page: StoredPage }> {
  const response = await fetch("/api/page", { headers: auth(link) });
  return { status: response.status, page: await response.json() };
}

export async function readPreview(link: PrivateLink): Promise<string> {
  const response = await fetch("/api/page/preview", { headers: auth(link) });
  if (!response.ok) throw new Error("No preview");
  return response.text();
}
