# invitations

Saving and reading an invitation with its private edit link, and removing those
whose time is over. There is no login: whoever holds the link may change the
invitation.

Start with `open.rs` (who may open one), then `create.rs` and `update.rs`.
Guests are answered by `apps/invitation`, which finds an invitation by its
address.

May use: `suraluna-core`, `suraluna-store`. Must not use `payments` or `themes`.
Never log names, addresses, keys or codes.
