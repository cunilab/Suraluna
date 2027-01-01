import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Section } from "@/components/ui/section";
import { useErrorText } from "@/invitations/errors";
import { useInvitationMessages } from "@/invitations/messages";
import type { InvitationForm } from "@/invitations/use-invitation";
import { fill } from "@/site/fill";
import { useOrigin } from "@/site/use-origin";

export function AddressSection({ invitation }: { invitation: InvitationForm }) {
  const t = useInvitationMessages().address;
  const errorText = useErrorText();
  const host = useOrigin().replace(/^https?:\/\//, "");
  const { address, endDate, suggestion } = invitation;
  const url = `${host}/${address || t.example}`;
  return (
    <Section title={t.title}>
      <Field
        name="address"
        label={t.label}
        value={address}
        onValue={invitation.changeAddress}
        onBlur={invitation.settleAddress}
        error={errorText(invitation.errors.address)}
        readOnly={endDate !== null}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        hint={
          <span className="[overflow-wrap:anywhere]">
            {fill(t.guestsOpen, { url })} {endDate ? t.fixed : t.changeable}
          </span>
        }
      />
      {suggestion && (
        <Button
          variant="secondary"
          className="h-auto min-h-12 py-2 [overflow-wrap:anywhere]"
          onClick={invitation.takeSuggestion}
        >
          {fill(t.use, { address: suggestion })}
        </Button>
      )}
    </Section>
  );
}
