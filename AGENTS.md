# Suraluna

- `apps/web` is the static Next.js app. Keep `output: "export"` and use simple Indonesian.
- `apps/api` is the only Worker. Route API requests to Rust and serve the web export as static assets.
- `crates/core` holds pure Rust rules. `crates/store` holds D1 queries and migrations.
- Run `pnpm install`, then `pnpm dev` from the root. Run `pnpm check` and `pnpm test:app` before opening a PR.
- Use the approved assets and colour roles in `brand/`. Web builds copy the assets they use. Keep `brand/tokens.css` as the source of colours and serve the fonts locally.
- Keep the D1 ID a local placeholder, tests local, and noindex on. Keep secrets and private material out of this public repository.
