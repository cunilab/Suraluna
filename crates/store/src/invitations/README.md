# invitations

The invitations table: one row per invitation, with its address, content, hash
of the edit key and dates. Deleting the row removes all of it.

Start with `record.rs`, then `create.rs` and `update.rs`. `guest.rs` is the one
door of the invitation app: it returns only what guests may see. D1 has no open
transactions, so a write that depends on a read is a batch with conditions in
its statements.

May use: `suraluna-core`. Must not use `payments`.
