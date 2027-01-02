# themes

The published invitation: the page guests open, made from saved content and a
look. It shares nothing with the platform's look except the small "made with"
mark. The `themes` area is this whole crate; `apps/invitation` shows its pages
and `apps/api` shows the same page as a preview.

Start with `garden/render.rs`. The fixed texts are in `messages/`, one file per
language; everything a customer typed goes through `html.rs` before it reaches
a page.

May use: `suraluna-core`. Must not use `suraluna-store` or an app.
