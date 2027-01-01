# invitations

The form at `/create` and `/edit`: typing an invitation, saving it, keeping its
private link and seeing the preview.

Start with `editor.tsx` (the page), then `use-invitation.ts` (what the form
holds and saves). Fields that only a wedding has are in `wedding/`. Texts are in
`messages/*/invitations.json`.

May use: `site`, `components/ui`, and the API. Must not use `payments`: the
route in `app/` puts the price and the payment notes into this page.
