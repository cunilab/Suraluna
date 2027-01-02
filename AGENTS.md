# Suraluna

Suraluna is an app platform, and the result is the invitation. The platform (`apps/web` and `apps/api`) is where customers make, pay for and manage their invitations, under the Suraluna brand. An invitation is the published page guests open, made by `apps/invitation` from saved content and a theme, in the language its customer chose.

## Structure

- Few top-level parts, then one folder per area with a short README, then one concept per file, at most about three folder levels inside a layer. No `utils`, `helpers` or `common` files; `lib/utils.ts` with `cn` is the only exception.
- Areas: `invitations`, `payments`, `themes` (`themes/garden`). The same names in `crates/core/src`, `crates/store/src`, `apps/api/src`, `apps/invitation/src` and `apps/web/src`, only where the area has code. The `themes` area of the guest page is the crate `crates/themes`. Start with the area's README.
- Dependencies point one way: `core` has no database or web code, `store` and `themes` use `core`, and `core` knows neither. `apps/api` and `apps/invitation` may use all three crates, never each other. `apps/web` uses only `packages/contract` and the API. `themes` may use `invitations`; `invitations` and `payments` do not use `themes`. In `apps/web`, `app/` holds only routes that join area parts. `pnpm check` watches this.
- `packages/contract/index.ts` is generated from `core`. Never edit it; run `pnpm contract`. The website takes every shared value from it.
- Words that are only true for weddings stay inside the content of a wedding invitation.

## Language

- Code, files, folders, routes, ids, CSS names, tests, comments and documents are English.
- Customers see Indonesian and English. All visible text is in message files, one per language and area (`apps/web/messages`, `crates/themes/src/messages`), never in components or Rust code. Use simple words. Server errors are codes.
- The website is Indonesian at `/` and English at `/en`. The invitation's language is saved with its content. What a customer types is never translated.

## Rules

- `apps/web` is the static Next.js app. Keep `output: "export"`. `apps/api` is the platform's Worker; it serves the web export as static assets.
- `apps/invitation` is the guests' Worker. It only reads: no write, no API, no secret, no cookie, no cron. It reaches the database only through `store::invitations::guest`, which returns no draft and nothing private. It uses no Next.js file. Online it also says yes, with an empty 204, to a request that names the commit it runs, for the deploy's smoke test. The daily cleanup stays in `apps/api`.
- Read a request's method from `request.inner().method()`; workers-rs reads one it does not know as GET.
- Run `pnpm install`, then `pnpm dev` from the root; it starts the platform on `localhost:8787` and invitations on `<address>.localhost:8788`. Run `pnpm check` and `pnpm test:app` before opening a PR.
- `/create` and `/edit` are the customer's form. Run `pnpm pay <code> <transaction-number>` after checking GoPay, with `--env staging` or `--env production` for an online database. `pnpm dev` creates the local admin token in the ignored `apps/api/.dev.vars` file when it is missing.
- An invitation's address is one label before the base host; locally that host is `address::BASE_HOST` in `core`, the one place that sets it. While an environment has no domain it is instead the one segment of the path, `<invitation host>/<address>`. Only `apps/invitation/src/invitations/address_lookup.rs` finds an invitation by its address, and every shown address comes from `guestAddress` in the contract. A name Suraluna needs for itself belongs in `address::RESERVED`; it is refused only when an address is chosen or changed, never for an invitation that already has it.
- The guest page is `crates/themes/src/garden`. Escape everything a customer types, use no inline script or style, and keep the first load under 200 KB with under 5 KB of JavaScript. It uses nothing of the platform look but the "made with" mark.
- The private key stays after `#` in the edit link and only its hash is stored. Keep names, addresses, keys and page codes out of logs, and personal data out of payment rows.
- Derive the state of an invitation in `crates/core` using Jakarta calendar days. Manual GoPay confirmation publishes for three calendar months at Rp149,000. An online renewal adds to the end date, and a closed renewal starts from confirmation. Keep invitations through 30 full days after the end date or last draft change. Cron removes them and keeps their receipts.
- Use the approved assets and colour roles in `brand/`. Web builds copy the assets they use. Keep `brand/tokens.css` as the source of platform colours and serve the fonts locally.
- Keep the D1 ID a local placeholder, tests local, and noindex on. Keep secrets and private material out of this public repository.
- Staging and production are defined only in `scripts/environments.mjs`. A merge to `main` deploys staging and a published release deploys production; the README says how. Account values and secrets come from the GitHub environments. The GitHub environments are open only to `main`: production is always deployed by `main`'s own workflow file, which takes a release tag as data, never in a shell line.
- A deploy applies migrations before the new code, and going back keeps them. So every migration must also work with the version before it: add, and do not rename, drop or tighten what that version still reads or writes.
