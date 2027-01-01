import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** For links that look like the main button, too. */
export const buttonClass =
  "inline-flex h-12 items-center justify-center rounded-full bg-primary px-7 font-heading text-base font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

export const secondaryClass =
  "border border-primary bg-card text-primary hover:bg-card";

// Adapted from the shadcn Button.
export function Button({
  type = "button",
  variant = "default",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: "default" | "secondary" }) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        buttonClass,
        "disabled:cursor-not-allowed disabled:opacity-70",
        variant === "secondary" && secondaryClass,
        className,
      )}
      {...props}
    />
  );
}
