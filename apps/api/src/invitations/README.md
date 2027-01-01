# invitations

Saving and reading an invitation with its private edit link, finding one by its
address, and removing those whose time is over. There is no login: whoever holds
the link may change the invitation.

Start with `open.rs` (who may open one), then `create.rs` and `update.rs`.
`address_lookup.rs` is the only place that finds an invitation by its address,
so a subdomain can replace the path later.

May use: `suraluna-core`, `suraluna-store`. Must not use `payments` or `themes`.
Never log names, addresses, keys or codes.
