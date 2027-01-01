# payments

The owner confirms a payment after seeing it, which publishes or renews an
invitation and keeps a receipt.

Start with `confirm.rs`. `owner_token.rs` guards every `/api/admin` path.

May use: `invitations` (the code of an invitation), `suraluna-core`,
`suraluna-store`. Must not use `themes`.
