import { useState } from "react";

/** Copying can be refused, so the text stays visible to copy by hand. */
export function useCopy() {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }
  return { result, copy };
}
