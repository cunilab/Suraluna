<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/logo/suraluna-wide-colour-for-dark.svg">
  <img src="brand/logo/suraluna-wide-colour-for-light.svg" alt="Suraluna" width="320">
</picture>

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

Run `pnpm check` for formatting, linting, types and Rust tests. Run
`pnpm test:app` to build and test the real Worker with an isolated local
database.

## Wedding pages

The couple opens `/buat`, types the facts of the wedding and saves. They get a
private link (`/ubah#…`) and a page code. The link is the only way to change the
page, because there is no login; the database keeps only a hash of its key.
Guests open `/<address>`, a page the Worker makes from
[`crates/core/templates/taman`](crates/core/templates/taman). A draft, a deleted
page and an unknown address all give the same 404, and a closed page gives 410.

With `pnpm dev` running, save a page at http://127.0.0.1:8787/buat, then confirm
a payment from a second terminal:

```sh
pnpm pay <code> <transaction-number>
```

Confirm only after you see the Rp149,000 payment in GoPay. GoPay shows both a
transaction number and an Order ID. Always use the transaction number. The
command prints the end date and the page address. Retrying a transaction number
for the same page returns its original end date regardless of letter case.

The dev command creates `apps/api/.dev.vars` with a random `ADMIN_TOKEN` when the
file is missing. The command reads the token from that file. Direct admin
requests need the token as an `Authorization: Bearer` header. Use a random token
of 32 to 256 visible ASCII characters.

Confirmation publishes the draft for three calendar months. The page stays
online through its entire end date in Jakarta time. Renewing an online page
adds three months to its end date. Renewing a closed page starts three months
from the confirmation date. After 30 full days following the end date or last
draft change, the page is due for removal. When deployed, daily cleanup runs at
midnight in Jakarta and keeps payment receipts. Wrangler runs cleanup locally
only when you trigger it manually.

## Rights

The Suraluna name, logo, rabbit and drawings are not free to reuse. All rights reserved.
The fonts Quicksand, Figtree and Cormorant Garamond are used under the SIL Open
Font License 1.1. The licence texts are in [`brand/fonts`](brand/fonts) and, for
Cormorant Garamond, in
[`crates/core/templates/taman`](crates/core/templates/taman/OFL-cormorant-garamond.txt).
