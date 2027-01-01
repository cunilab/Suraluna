import { useId, type ReactNode } from "react";

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="space-y-4 rounded-3xl border border-border bg-card p-5 sm:p-7"
    >
      <h2 id={id} className="font-heading text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
