# invitations

Finding the invitation a guest asked for, by the host name:
`raka-nadia.suraluna.com` is the invitation with the address `raka-nadia`.

`address_lookup.rs` is the only place that finds an invitation by its address.
Exactly one label before the base host (`address::BASE_HOST` in `core`) counts,
in any letter case and with any port.

May use: `suraluna-core` and the reading `by_address` of `suraluna-store`.
Must not use `themes`. Never log host names or addresses.
