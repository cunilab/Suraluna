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

Open http://127.0.0.1:8787 for the homepage or
http://127.0.0.1:8787/api/health for the local D1 status. The first run fetches
the Worker build tools. Stop with Ctrl+C. Restart to rebuild the static pages
or apply new migrations.

Run `pnpm check` for formatting, linting, types, structure, messages and Rust
tests. Run
`pnpm test:app` to build and test the real Worker with an isolated local
database.

If your local database already applied an earlier version of migration
`0003` on this branch, recreate that local database before running
`pnpm dev`. A database from step 2 can still be upgraded in place.

The dev command runs Wrangler at warning level to keep request paths out of
its terminal output. Wrangler's debug tools can still show guest addresses
and the invitation codes in admin paths, so use invented data locally. The
privacy test checks every message captured by the Wrangler test harness.
Before going online, disable [Cloudflare invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)
with `observability.logs.invocation_logs = false` and keep request URLs and
authorization headers out of any access logs, traces and log exports.

## How the code is laid out

Few top-level parts, then one folder per area with a short README, then one
concept per file. An area has the same name in every layer.

| Area          | What belongs to it                               |
| ------------- | ------------------------------------------------ |
| `invitations` | content, address, life of a page, edit key, form |
| `payments`    | offer, confirming a payment, receipts            |
| `themes`      | the guest page and its looks, now `garden`       |

| Layer                                  | What it is                                   |
| -------------------------------------- | -------------------------------------------- |
| [`crates/core/src`](crates/core/src)   | Rules, without a database or web code        |
| [`crates/store/src`](crates/store/src) | D1 queries; migrations are beside it         |
| [`apps/api/src`](apps/api/src)         | The only Worker: the API and the guest pages |
| [`apps/web/src`](apps/web/src)         | The platform's website; it uses only the API |

## Invitations

A customer opens `/create`, types the facts of the wedding, chooses the language
of the invitation and saves. They get a private link (`/edit#…`) and a page
code. The link is the only way to change the invitation, because there is no
login. The browser makes the key and the database keeps only its hash. If the
first save's answer is lost, retrying recovers the same link. Any changes to
the saved text go through the usual revision check. Guests open `/<address>`, a
page the Worker makes from the
[`garden`](crates/core/src/themes/garden) theme. A draft, a deleted invitation
and an unknown address all give the same 404, and a closed one gives 410.

The website is Indonesian at `/` and English at `/en`. Its texts are in
[`apps/web/messages`](apps/web/messages); the guest page's are in
[`crates/core/src/themes/messages`](crates/core/src/themes/messages). What a
customer types is never translated.

With `pnpm dev` running, save an invitation at http://127.0.0.1:8787/create, then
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

## Rights

The Suraluna name, logo, rabbit and drawings are not free to reuse. All rights reserved.
The fonts Quicksand, Figtree and Cormorant Garamond are used under the SIL Open
Font License 1.1. The licence texts are in [`brand/fonts`](brand/fonts) and, for
Cormorant Garamond, in
[`crates/core/src/themes/garden`](crates/core/src/themes/garden/OFL-cormorant-garamond.txt).
