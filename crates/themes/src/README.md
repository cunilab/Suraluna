# themes

The published invitation: the page guests open, made from saved content and a
look. It shares nothing with the platform's look except the small "made with"
mark.

Start with `garden/render.rs`. The fixed texts are in `messages/`, one file per
language; everything a customer typed goes through `html.rs` before it reaches
a page.

May use: `invitations`. Nothing else may use `themes`, except the parts of the
API and the website that show a guest page or its preview.
