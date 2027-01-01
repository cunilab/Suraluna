import { InvitationEditor } from "@/app/_parts/invitation-editor";
import { invitationMessages } from "@/invitations/messages";

export const metadata = { title: invitationMessages.id.createTitle };

export default function Create() {
  return <InvitationEditor mode="new" />;
}
