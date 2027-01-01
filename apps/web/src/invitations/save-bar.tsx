import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useInvitationMessages } from "@/invitations/messages";
import type { InvitationForm } from "@/invitations/use-invitation";

/** What happened to the last save, and the button for the next one. */
export function SaveBar({ invitation }: { invitation: InvitationForm }) {
  const t = useInvitationMessages();
  const { conflict, problem, saved, saving, link } = invitation;
  return (
    <div className="space-y-3 text-center">
      {conflict && (
        <Notice tone="error">
          <p>{t.conflict.text}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={saving}
              onClick={invitation.loadLatest}
            >
              {t.conflict.useLatest}
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={invitation.overwrite}
            >
              {t.conflict.overwrite}
            </Button>
          </div>
          <p className="text-sm text-foreground">{t.conflict.note}</p>
        </Notice>
      )}
      {problem && (
        <Notice tone="error">
          <p>{problem}</p>
        </Notice>
      )}
      {saved && (
        <Notice tone="success">
          <p>{saved}</p>
        </Notice>
      )}
      <Button type="submit" disabled={saving} className="w-full sm:w-auto">
        {saving ? t.save.busy : link ? t.save.changes : t.save.first}
      </Button>
    </div>
  );
}
