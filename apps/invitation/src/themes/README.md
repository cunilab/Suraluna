# themes

What guests see at an invitation's address: the invitation, its closed page, the one 404
page and the page for a failure. The pages are made in `crates/themes`; their
styles, letters and pictures are static files in `public/`.

Start with `guest_page.rs`. A draft, a deleted invitation, an unknown address
and a request that names no invitation all get the same 404. `response.rs` gives
every answer the strict headers, never kept by a browser. The one other answer
is an empty 204 to the deploy's smoke test, when it names the commit that runs.

May use: `invitations`. Nothing but the entry point uses `themes`.
