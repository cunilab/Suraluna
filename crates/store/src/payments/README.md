# payments

The payments table: one receipt per transaction number, kept after the
invitation is removed. It holds no personal data, only the invitation code.

Start with `confirm.rs`. A trigger updates the invitation in the same
transaction as the insert.

May use: `suraluna-core` and the invitations table in SQL. The `invitations`
module does not use this one.
