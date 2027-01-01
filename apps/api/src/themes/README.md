# themes

The published invitation: `/<address>` for guests, and the same page as a
preview for its customer. The pages themselves are made in `suraluna-core`.

Start with `guest_page.rs`. A draft, a deleted invitation and an unknown address
all get the website's one 404 page.

May use: `invitations`. Nothing but the router and the entry point uses
`themes`.
