import { InvitationEditor } from "@/app/_parts/invitation-editor";
import { invitationMessages } from "@/invitations/messages";

export const metadata = { title: invitationMessages.id.editTitle };

export default function Edit() {
  return <InvitationEditor mode="edit" />;
}
