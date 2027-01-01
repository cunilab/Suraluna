import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "w-full min-h-12 rounded-xl border border-field-line bg-card px-3.5 py-2.5 text-base text-foreground read-only:border-border read-only:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-invalid:border-2 aria-invalid:border-error";

export const fieldId = (name: string) => name.replaceAll(".", "-");

type Props = {
  /** The field path the server uses, such as `first.date`. */
  name: string;
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  /** What to say beside the label of a field that may stay empty. */
  optional?: string;
  multiline?: boolean;
} & Omit<ComponentProps<"input">, "name" | "value">;

export function Field({
  name,
  label,
  value,
  onValue,
  error,
  hint,
  optional,
  multiline,
  className,
  ...input
}: Props) {
  const id = fieldId(name);
  const described = cn(hint && `${id}-hint`, error && `${id}-error`);
  const common = {
    id,
    name,
    value,
    className: cn(inputClass, className),
    required: !optional,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described || undefined,
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-heading font-bold">
        {label}
        {optional && (
          <span className="font-sans font-normal text-muted-foreground">
            {" "}
            {optional}
          </span>
        )}
      </label>
      {multiline ? (
        <textarea
          {...common}
          rows={3}
          onChange={(event) => onValue(event.target.value)}
        />
      ) : (
        <input
          {...input}
          {...common}
          onChange={(event) => onValue(event.target.value)}
        />
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex gap-1.5 text-sm text-error">
      <span aria-hidden="true">⚠</span>
      {message}
    </p>
  );
}
