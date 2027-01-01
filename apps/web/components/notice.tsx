import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  warning: "border-warning text-warning",
  error: "border-error text-error",
  success: "border-success text-success",
};

/** A message with an icon and words, never colour alone. */
export function Notice({
  tone,
  className,
  children,
}: {
  tone: keyof typeof tones;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-2xl border-2 bg-card p-4 text-left",
        tones[tone],
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="mt-0.5 shrink-0"
      >
        {tone === "success" ? (
          <path d="M20 6 9 17l-5-5" />
        ) : (
          <>
            <path d="M12 3 2 20h20L12 3Z" />
            <path d="M12 10v4m0 3h.01" />
          </>
        )}
      </svg>
      <div className="min-w-0 flex-1 space-y-3 [overflow-wrap:anywhere]">
        {children}
      </div>
    </div>
  );
}
