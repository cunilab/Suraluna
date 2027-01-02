<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/logo/suraluna-wide-colour-for-dark.svg">
  <img src="brand/logo/suraluna-wide-colour-for-light.svg" alt="Suraluna" width="320">
</picture>

Suraluna is an app platform, and the result is the invitation. The **platform**
is where customers make, pay for and manage their invitations. An
**invitation** is the published page that guests open, with its own theme and
language and nothing of the platform's look but a small "made with" mark.

**Make a beautiful page for someone in a few minutes, and send it as a link.**

The name joins _surat_ (letter) and _luna_ (moon): the rabbit in the moon delivers your letter.

Suraluna is in preparation.

| Folder or file                                                                 | What it is                                                 |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| [`brand/guide.html`](brand/guide.html)                                         | One-page brand guide. Download it and open it in a browser |
| [`brand/logo`](brand/logo)                                                     | Logo and app icon, SVG and PNG                             |
| [`brand/moods`](brand/moods)                                                   | The rabbit in six moods, for light and dark                |
| [`brand/icons`](brand/icons)                                                   | Twelve icons                                               |
| [`brand/motion`](brand/motion)                                                 | Opening movement                                           |
| [`brand/colours.md`](brand/colours.md), [`brand/tokens.css`](brand/tokens.css) | Colours for light and dark                                 |
| [`brand/writing.md`](brand/writing.md)                                         | Writing style and example texts                            |

## Run locally

Install Node.js 24 or 26, pnpm 12, and Rust through rustup. Rust uses the
pinned toolchain and WebAssembly target in `rust-toolchain.toml`. On Windows,
C++ Build Tools with the Windows SDK are needed for the Rust build.

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts two apps on one local database:

| App        | Address                           | Who it is for    |
| ---------- | --------------------------------- | ---------------- |
| platform   | http://localhost:8787             | customers, owner |
| invitation | http://`<address>`.localhost:8788 | guests           |

Only one `pnpm dev` runs at a time. It is refused at once when port 8787 or
8788 is taken, and it holds port 8786 so that two started together cannot both
go on.

http://localhost:8787/api/health shows the local D1 status. The first run
fetches the Worker build tools. One Ctrl+C stops both. If an app is not ready after ten
minutes, or a server ends, both stop and the last line says which. Restart to rebuild the
static pages or apply new migrations. Browsers find `*.localhost` themselves; a
tool that does not can send the name in the `Host` header.

Run `pnpm check` for formatting, linting, types, structure, messages, the
contract, what the browser checks by itself and Rust tests. Run `pnpm test:app`
to build both Workers and test them together on an isolated local database.

If your local database already applied an earlier version of migration
`0003` on this branch, recreate that local database before running
`pnpm dev`. A database from step 2 can still be upgraded in place.

`pnpm dev` runs Wrangler at warning level to keep request paths out of
its terminal output. Wrangler's debug tools can still show guest addresses
and the invitation codes in admin paths, so use invented data locally. The
privacy test checks every message captured by the Wrangler test harness.
Guest host names are as private as paths. See [Cloudflare, later](#cloudflare-later).

## How the code is laid out

Few top-level parts, then one folder per area with a short README, then one
concept per file. An area has the same name in every layer.

| Area          | What belongs to it                               |
| ------------- | ------------------------------------------------ |
| `invitations` | content, address, life of a page, edit key, form |
| `payments`    | offer, confirming a payment, receipts            |
| `themes`      | the guest page and its looks, now `garden`       |

| Part                                         | What it is                                         |
| -------------------------------------------- | -------------------------------------------------- |
| [`crates/core/src`](crates/core/src)         | Rules, without a database or web code              |
| [`crates/store/src`](crates/store/src)       | D1 queries; migrations are beside it               |
| [`crates/themes/src`](crates/themes/src)     | The guest page: its looks and fixed texts          |
| [`packages/contract`](packages/contract)     | TypeScript made from `core`, for the website       |
| [`apps/api/src`](apps/api/src)               | Platform Worker: API, cleanup, preview, website    |
| [`apps/invitation/src`](apps/invitation/src) | Invitation Worker: shows guests a page, reads only |
| [`apps/web/src`](apps/web/src)               | The platform's website                             |

`themes` and `store` use `core`, which uses neither. The two apps may use all
three crates and never each other. The website uses only the contract and the
API. `pnpm check` watches all of this, and that the invitation app only reads.

After changing a rule in `core` that the website needs (a limit, a code, the
price, the base host), run `pnpm contract` and commit
`packages/contract/index.ts`.

## Invitations

A customer opens `/create`, types the facts of the wedding, chooses the language
of the invitation and saves. They get a private link (`/edit#…`) and a page
code. The link is the only way to change the invitation, because there is no
login. The browser makes the key and the database keeps only its hash. If the
first save's answer is lost, retrying recovers the same link. Any changes to
the saved text go through the usual revision check. Guests open the invitation at its
own host name, such as `raka-nadia.localhost:8788`: a page the invitation app
makes from the [`garden`](crates/themes/src/garden) theme. A draft, a deleted
invitation, a name nobody has and any other host name or path give the same 404;
a closed invitation gives 410. The platform shows no invitation. Reserved names
cannot be chosen; an invitation that had one before it was reserved keeps it.

The website is Indonesian at `/` and English at `/en`. Its texts are in
[`apps/web/messages`](apps/web/messages); the guest page's are in
[`crates/themes/src/messages`](crates/themes/src/messages). What a
customer types is never translated.

With `pnpm dev` running, save an invitation at http://localhost:8787/create, then
confirm a payment from a second terminal:

```sh
pnpm pay <code> <transaction-number>
```

Confirm only after you see the Rp149,000 payment in GoPay. GoPay shows both a
transaction number and an Order ID. Always use the transaction number. The
command prints the end date and the page address. A new confirmation requires
an invitation with saved content, an address and a private link. Retrying a transaction number
for the same invitation returns its original end date regardless of letter case.

The dev command creates `apps/api/.dev.vars` with a random `ADMIN_TOKEN` when the
file is missing. The command reads the token from that file. Direct admin
requests need the token as an `Authorization: Bearer` header. Use a random token
of 32 to 256 visible ASCII characters.

Confirmation publishes the draft for three calendar months. The page stays
online through its entire end date in Jakarta time. Renewing an online page
adds three months to its end date. Renewing a closed page starts three months
from the confirmation date. After 30 full days following the end date or last
draft change, the invitation is due for removal. When deployed, daily cleanup
runs at midnight in Jakarta and keeps payment receipts. Wrangler runs cleanup
locally only when you trigger it manually.

## Cloudflare, later

Nothing is deployed yet and no production route is configured. Going online
needs the domain's DNS fully at Cloudflare
([full setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/)),
because a partial setup gets
[no free wildcard certificate](https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/#limitations).
Then, from Cloudflare's documents:

1. **Base host.** Set `BASE_HOST` in `crates/core/src/invitations/address.rs` to
   `suraluna.com`, run `pnpm contract` and build both apps.
2. **One database.** Create one D1 database and put its ID in both
   `wrangler.json` files. Only the platform applies migrations and has the
   `ADMIN_TOKEN` secret and the daily cron.
3. **Platform.** Attach `suraluna.com` to the platform Worker as a
   [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
4. **Invitations.** Custom Domains take no wildcard. Add a proxied
   [wildcard DNS record](https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/)
   `*` and the [route](https://developers.cloudflare.com/workers/configuration/routing/routes/)
   `*.suraluna.com/*` on the invitation Worker.
5. **`www` and our other names.** The wildcard route takes `www` too, even when
   `www` is a Custom Domain. Redirect it to `suraluna.com` with a
   [redirect rule](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-www-to-root/)
   and give `www` a
   [proxied DNS record](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/create-dashboard/),
   which the redirect needs. Check that it answers with the redirect. Any other
   proxied name of our own needs a
   [more specific route](https://developers.cloudflare.com/workers/configuration/routing/routes/#matching-behavior),
   or the invitation app answers it: with its 404, or with the invitation that
   kept the name from before it was reserved.
6. **Certificate.** Universal SSL covers `suraluna.com` and
   [one level](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/)
   of names below it, which is all invitations need.
7. **Logs.** Disable [invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)
   (`observability.logs.invocation_logs = false`) for both Workers, and keep
   request URLs, host names and authorization headers out of access logs, traces
   and log exports.

## Rights

The Suraluna name, logo, rabbit and drawings are not free to reuse. All rights reserved.
The fonts Quicksand, Figtree and Cormorant Garamond are used under the SIL Open
Font License 1.1. The licence texts are in [`brand/fonts`](brand/fonts) and, for
Cormorant Garamond, in
[`crates/themes/src/garden`](crates/themes/src/garden/OFL-cormorant-garamond.txt).
