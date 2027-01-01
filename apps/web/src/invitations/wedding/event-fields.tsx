import { Field } from "@/components/ui/field";
import { useErrorText, type Errors } from "@/invitations/errors";
import { useInvitationMessages } from "@/invitations/messages";
import { limits } from "@/invitations/wedding/check";
import type { Event } from "@/invitations/wedding/content";
import { fill } from "@/site/fill";

export function EventFields({
  prefix,
  event,
  errors,
  onEvent,
}: {
  prefix: "first" | "second";
  event: Event;
  errors: Errors;
  onEvent: (event: Event) => void;
}) {
  const messages = useInvitationMessages();
  const errorText = useErrorText();
  const t = messages.wedding.event;
  const field = (key: keyof Event, label: string) => ({
    name: `${prefix}.${key}`,
    label,
    value: event[key],
    error: errorText(errors[`${prefix}.${key}`]),
    onValue: (value: string) => onEvent({ ...event, [key]: value }),
  });
  return (
    <>
      <Field {...field("name", t.name)} list="event-names" />
      <datalist id="event-names">
        {messages.wedding.eventNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <Field {...field("date", t.date)} type="date" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field {...field("start", t.start)} type="time" />
        <Field
          {...field("end", t.end)}
          type="time"
          optional={messages.optional}
          hint={t.endHint}
        />
      </div>
      <Field {...field("place", t.place)} placeholder={t.placePlaceholder} />
      <Field {...field("address", t.address)} multiline />
      <Field
        {...field("map", t.map)}
        type="url"
        inputMode="url"
        optional={messages.optional}
        hint={fill(t.mapHint, { max: limits.map })}
      />
    </>
  );
}
