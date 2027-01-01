import { InvitationEditor } from "@/app/_parts/invitation-editor";
import { invitationMessages } from "@/invitations/messages";

export const metadata = { title: invitationMessages.en.createTitle };

export default function Create() {
  return <InvitationEditor mode="new" />;
}
