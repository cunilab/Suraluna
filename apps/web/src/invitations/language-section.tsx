import { RadioPills } from "@/components/ui/radio-pills";
import { Section } from "@/components/ui/section";
import { useInvitationMessages } from "@/invitations/messages";
import type { Language } from "@/site/language";

/** The language of what guests read, whatever the language of this website. */
export function LanguageSection({
  value,
  onValue,
}: {
  value: Language;
  onValue: (language: Language) => void;
}) {
  const t = useInvitationMessages().language;
  return (
    <Section title={t.legend}>
      <p className="text-muted-foreground">{t.hint}</p>
      <RadioPills
        legend={t.legend}
        legendHidden
        name="language"
        value={value}
        options={[
          { value: "id", label: t.id },
          { value: "en", label: t.en },
        ]}
        onValue={onValue}
      />
    </Section>
  );
}
