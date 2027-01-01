/** Replaces each `{name}` of a message. */
export function fill(
  message: string,
  values: Record<string, string | number>,
): string {
  return message.replace(/\{(\w+)\}/g, (all, name: string) =>
    String(values[name] ?? all),
  );
}
