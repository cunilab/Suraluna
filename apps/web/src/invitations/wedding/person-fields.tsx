import { Field } from "@/components/ui/field";
import { Section } from "@/components/ui/section";
import { useErrorText, type Errors } from "@/invitations/errors";
import { useInvitationMessages } from "@/invitations/messages";
import type { Person } from "@/invitations/wedding/content";

export function PersonFields({
  role,
  person,
  errors,
  onPerson,
}: {
  role: "groom" | "bride";
  person: Person;
  errors: Errors;
  onPerson: (person: Person) => void;
}) {
  const t = useInvitationMessages();
  const errorText = useErrorText();
  const { title, parentsHint } = t.wedding[role];
  const labels = t.wedding.person;
  const field = (part: keyof Person) => ({
    name: `${role}.${part}`,
    label: labels[part],
    value: person[part],
    error: errorText(errors[`${role}.${part}`]),
    onValue: (value: string) => onPerson({ ...person, [part]: value }),
  });
  return (
    <Section title={title}>
      <Field {...field("call")} autoCapitalize="words" autoComplete="off" />
      <Field {...field("full")} autoCapitalize="words" autoComplete="off" />
      <Field {...field("parents")} optional={t.optional} hint={parentsHint} />
    </Section>
  );
}
