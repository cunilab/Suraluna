# themes

What guests see at `/`: the published invitation, its closed page, the one 404
page and the page for a failure. The pages are made in `crates/themes`; their
styles, letters and pictures are static files in `public/`.

Start with `guest_page.rs`. A draft, a deleted invitation, an unknown address
and a host name that is no invitation all get the same 404. `response.rs` gives
every answer the strict headers, never kept by a browser.

May use: `invitations`. Nothing but the entry point uses `themes`.
