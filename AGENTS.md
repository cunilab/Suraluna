# Suraluna

- `apps/web` is the static Next.js app. Keep `output: "export"` and use simple Indonesian.
- `apps/api` is the only Worker. Route API requests to Rust and serve the web export as static assets.
- `crates/core` holds pure Rust rules. `crates/store` holds D1 queries and migrations.
- Run `pnpm install`, then `pnpm dev` from the root. Run `pnpm check` and `pnpm test:app` before opening a PR.
- `/buat` and `/ubah` are the couple's form. Run `pnpm pay <code> <transaction-number>` after checking GoPay. `pnpm dev` creates the local admin token in the ignored `apps/api/.dev.vars` file when it is missing.
- The guest page is `crates/core/templates/taman`, filled by `crates/core`. Escape everything a couple types, use no inline script or style, and keep the first load under 200 KB with under 5 KB of JavaScript.
- The private key stays after `#` in the edit link and only its hash is stored. Keep names, addresses, keys and page codes out of logs, and personal data out of payment rows.
- Derive page state in `crates/core` using Jakarta calendar days. Manual GoPay confirmation publishes for three calendar months at Rp149,000. An online renewal adds to the end date, and a closed renewal starts from confirmation. Keep pages through 30 full days after the end date or last draft change. Cron removes pages and keeps their receipts.
- Use the approved assets and colour roles in `brand/`. Web builds copy the assets they use. Keep `brand/tokens.css` as the source of colours and serve the fonts locally.
- Keep the D1 ID a local placeholder, tests local, and noindex on. Keep secrets and private material out of this public repository.
