// The whole form, from the language to the save button.
import type { ReactNode } from "react";
import { AddressSection } from "@/invitations/address-section";
import { LanguageSection } from "@/invitations/language-section";
import { SaveBar } from "@/invitations/save-bar";
import type { InvitationForm } from "@/invitations/use-invitation";
import { WeddingFields } from "@/invitations/wedding/wedding-fields";

export function FormFields({
  invitation,
  children,
}: {
  invitation: InvitationForm;
  /** The price, between the address and the save button. */
  children: ReactNode;
}) {
  const { content, change, errors } = invitation;
  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        void invitation.save();
      }}
    >
      <LanguageSection
        value={content.language}
        onValue={(language) => change({ ...content, language })}
      />
      <WeddingFields content={content} errors={errors} onContent={change} />
      <AddressSection invitation={invitation} />
      {children}
      <SaveBar invitation={invitation} />
    </form>
  );
}
