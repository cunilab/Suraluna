# invitations

What a customer makes and manages: what can be typed, where guests find it and
how long it lives.

Start with `lifecycle.rs` (draft, online, closed, deleted), then
`wedding/content.rs` (what a wedding invitation holds and its rules). Words that
are only true for weddings stay inside `wedding/`; another kind of invitation
would be a folder beside it.

May use: nothing else in this crate. Must not use `payments` or `themes`.
Errors are codes (`field_error.rs`); the website turns them into text.
