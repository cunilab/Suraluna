# invitations

Finding the invitation a guest asked for, by its address. The environment says
where the address stands:

- by host name, `raka-nadia.suraluna.com`: exactly one label before the base
  host, with any port. `GUEST_HOST` names that host; without it, it is
  `address::BASE_HOST` of `core`.
- by path, `<host>/raka-nadia`, while there is no domain (`GUEST_FORM` is
  `path`): exactly one segment, on any host.

`address_lookup.rs` is the only place that finds an invitation by its address.
Either way any letter case counts and only the shape of the name is checked, so
an invitation keeps a name that was reserved later.

May use: `suraluna-core` and the guests' door, `invitations::guest` of
`suraluna-store`; it never holds the database.
Must not use `themes`. Never log host names, paths or addresses.
