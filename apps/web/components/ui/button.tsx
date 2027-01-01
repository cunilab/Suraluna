import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Adapted from the shadcn Button's default variant.
export function Button({
  type = "button",
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        "inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 font-heading text-sm font-bold text-primary-foreground enabled:hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-80",
        className,
      )}
      {...props}
    />
  );
}
