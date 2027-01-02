// The fields that only a wedding invitation has.
import { ZONES } from "@suraluna/contract";
import { Button } from "@/components/ui/button";
import { RadioPills } from "@/components/ui/radio-pills";
import { Section } from "@/components/ui/section";
import type { Errors } from "@/invitations/errors";
import { useInvitationMessages } from "@/invitations/messages";
import { emptyEvent, type WeddingContent } from "@/invitations/wedding/content";
import { EventFields } from "@/invitations/wedding/event-fields";
import { PersonFields } from "@/invitations/wedding/person-fields";

export function WeddingFields({
  content,
  errors,
  onContent,
}: {
  content: WeddingContent;
  errors: Errors;
  onContent: (content: WeddingContent) => void;
}) {
  const t = useInvitationMessages().wedding;
  const { first, second } = content;
  return (
    <>
      {(["groom", "bride"] as const).map((role) => (
        <PersonFields
          key={role}
          role={role}
          person={content[role]}
          errors={errors}
          onPerson={(person) => onContent({ ...content, [role]: person })}
        />
      ))}

      <Section title={t.firstEvent}>
        <p className="text-muted-foreground">{t.firstEventNote}</p>
        <EventFields
          prefix="first"
          event={first}
          errors={errors}
          onEvent={(next) => onContent({ ...content, first: next })}
        />
        <RadioPills
          legend={t.zone}
          name="zone"
          value={content.zone}
          options={ZONES.map((zone) => ({
            value: zone,
            label: zone,
          }))}
          onValue={(zone) => onContent({ ...content, zone })}
        />
      </Section>

      {second ? (
        <Section title={t.secondEvent}>
          <Button
            variant="secondary"
            onClick={() => {
              const { place, address, map } = first;
              onContent({
                ...content,
                second: { ...second, place, address, map },
              });
            }}
          >
            {t.samePlace}
          </Button>
          <EventFields
            prefix="second"
            event={second}
            errors={errors}
            onEvent={(next) => onContent({ ...content, second: next })}
          />
          <Button
            variant="secondary"
            onClick={() => onContent({ ...content, second: null })}
          >
            {t.removeSecondEvent}
          </Button>
        </Section>
      ) : (
        <div className="text-center">
          <Button
            variant="secondary"
            onClick={() => onContent({ ...content, second: emptyEvent })}
          >
            {t.addSecondEvent}
          </Button>
        </div>
      )}
    </>
  );
}
