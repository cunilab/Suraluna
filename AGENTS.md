# Suraluna

Suraluna is an app platform, and the result is the invitation. The platform (`apps/web` and the API) is where customers make, pay for and manage their invitations, under the Suraluna brand. An invitation is the published page guests open, made by the Worker from saved content and a theme, in the language its customer chose.

## Structure

- Few top-level parts, then one folder per area with a short README, then one concept per file, at most about three folder levels inside a layer. No `utils`, `helpers` or `common` files; `lib/utils.ts` with `cn` is the only exception.
- Areas: `invitations`, `payments`, `themes` (`themes/garden`). The same names in `crates/core/src`, `crates/store/src`, `apps/api/src` and `apps/web/src`, only where the area has code. Start with the area's README.
- Dependencies point one way: `core` has no database or web code, `store` uses `core`, `api` uses both, `web` talks only to the API. `themes` may use `invitations`; `invitations` and `payments` do not use `themes`. In `apps/web`, `app/` holds only routes that join area parts. `pnpm check` watches this.
- Words that are only true for weddings stay inside the content of a wedding invitation.

## Language

- Code, files, folders, routes, ids, CSS names, tests, comments and documents are English.
- Customers see Indonesian and English. All visible text is in message files, one per language and area (`apps/web/messages`, `crates/core/src/themes/messages`), never in components or Rust code. Use simple words. Server errors are codes.
- The website is Indonesian at `/` and English at `/en`. The invitation's language is saved with its content. What a customer types is never translated.

## Rules

- `apps/web` is the static Next.js app. Keep `output: "export"`. `apps/api` is the only Worker; it serves the web export as static assets.
- Run `pnpm install`, then `pnpm dev` from the root. Run `pnpm check` and `pnpm test:app` before opening a PR.
- `/create` and `/edit` are the customer's form. Run `pnpm pay <code> <transaction-number>` after checking GoPay. `pnpm dev` creates the local admin token in the ignored `apps/api/.dev.vars` file when it is missing.
- Only `apps/api/src/invitations/address_lookup.rs` finds an invitation by its address, so that a subdomain can replace the path later.
- The guest page is `crates/core/src/themes/garden`. Escape everything a customer types, use no inline script or style, and keep the first load under 200 KB with under 5 KB of JavaScript. It uses nothing of the platform look but the "made with" mark.
- The private key stays after `#` in the edit link and only its hash is stored. Keep names, addresses, keys and page codes out of logs, and personal data out of payment rows.
- Derive the state of an invitation in `crates/core` using Jakarta calendar days. Manual GoPay confirmation publishes for three calendar months at Rp149,000. An online renewal adds to the end date, and a closed renewal starts from confirmation. Keep invitations through 30 full days after the end date or last draft change. Cron removes them and keeps their receipts.
- Use the approved assets and colour roles in `brand/`. Web builds copy the assets they use. Keep `brand/tokens.css` as the source of platform colours and serve the fonts locally.
- Keep the D1 ID a local placeholder, tests local, and noindex on. Keep secrets and private material out of this public repository.
