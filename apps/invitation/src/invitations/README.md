# invitations

Finding the invitation a guest asked for, by the host name:
`raka-nadia.suraluna.com` is the invitation with the address `raka-nadia`.

`address_lookup.rs` is the only place that finds an invitation by its address.
Exactly one label before the base host (`address::BASE_HOST` in `core`) counts,
in any letter case and with any port. Only the shape of the name is checked, so
an invitation keeps a name that was reserved later.

May use: `suraluna-core` and the guests' door, `invitations::guest` of
`suraluna-store`; it never holds the database.
Must not use `themes`. Never log host names or addresses.
