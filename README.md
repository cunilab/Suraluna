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
Guest host names are as private as paths. Online, the invitation app keeps no
log, and neither app logs one line for each request.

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
own address, locally a host name such as `raka-nadia.localhost:8788` and online
today a path (see [Staging and production](#staging-and-production)): a page the invitation app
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

For staging and production see
[Confirming a payment online](#confirming-a-payment-online).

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

## Staging and production

| Environment | Updated by                 | Guests open                   | Names                                             |
| ----------- | -------------------------- | ----------------------------- | ------------------------------------------------- |
| local       | `pnpm dev`                 | `<address>.localhost:8788`    | `suraluna-local` database                         |
| staging     | a merge to `main`          | `<invitation host>/<address>` | `suraluna-staging`, `suraluna-invitation-staging` |
| production  | a published GitHub release | `<invitation host>/<address>` | `suraluna`, `suraluna-invitation`                 |

Each online environment has its own platform Worker, invitation Worker and D1
database (named like its platform Worker), at
`<Worker name>.<subdomain>.workers.dev`. Cloudflare Access keeps out everyone
who is not on the allowed list. [`scripts/environments.mjs`](scripts/environments.mjs)
is the one place that says how they differ. A deploy makes
`apps/*/wrangler.<name>.json` from it and from each app's local `wrangler.json`.
`workers.dev` has no wildcard names, so there the guest's address is the path.

**Staging** ([`staging.yml`](.github/workflows/staging.yml)), on a push to
`main` or by hand: the full checks, refusals, build, migrations on the staging
database, both Workers, smoke test.

**Production** ([`release.yml`](.github/workflows/release.yml)), on a published
release. The release only hands its tag to the same workflow on `main`, so what
decides and deploys is always the file on `main`. It can be run there by hand
with a tag too (_Actions → Deploy production → Run workflow_). A tag is `v` and
a number, such as `v1.2.0`, and stands for one commit from start to end.
Refused unless the release is published, that commit is on `main`, and the
newest staging run of it deployed it and passed the smoke test. Then refusals,
build, migrations, both Workers, smoke test. While staging is still running,
wait and run it again.

Each environment runs one deploy at a time, in order, and none is cancelled
halfway. Before anything is built or changed, a deploy refuses a missing or
badly formed value, a `workers.dev` label that is not the account's, and a
database whose name is not the environment's, so the two environments can never
share one. The smoke test ([`smoke-test.mjs`](scripts/smoke-test.mjs)) writes
nothing: every address refuses a visitor without the service token, the platform
answers, the API reaches its database, both Workers run the deployed commit, and
the invitation app gives its 404 for an unknown name. The invitation app says
which commit it runs only to who names it: a request with that commit in
`X-Expected-Commit` gets an empty 204.

### Set up once

1. Create the D1 databases `suraluna-staging` and `suraluna`.
2. **Before the first deploy**, protect the four host names with
   [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-a-specific-hostname-custom-domain-or-path):
   one policy that allows the people on the list, and one with the action
   [Service Auth](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)
   for that environment's service token.
3. Create the GitHub
   [environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
   `staging` and `production`, each with _Selected branches and tags_ holding
   only the branch `main`: no tag rule. Give `production` a required reviewer
   if you want to approve each release, and let `main`, which production trusts,
   change only through pull requests. Each environment holds:

| Name                           | Kind     | What it is                                             |
| ------------------------------ | -------- | ------------------------------------------------------ |
| `CLOUDFLARE_ACCOUNT_ID`        | variable | the Cloudflare account                                 |
| `CLOUDFLARE_WORKERS_SUBDOMAIN` | variable | the label before `.workers.dev`                        |
| `D1_DATABASE_ID`               | variable | this environment's database                            |
| `CLOUDFLARE_API_TOKEN`         | secret   | API token with Workers Scripts: Edit and D1: Edit      |
| `ADMIN_TOKEN`                  | secret   | owner token, 32 to 256 visible ASCII, its own for each |
| `CF_ACCESS_CLIENT_ID`          | secret   | Access service token of this environment               |
| `CF_ACCESS_CLIENT_SECRET`      | secret   | its secret                                             |

Only the deploy jobs name an environment, so pull requests and forks never get
these.

### Confirming a payment online

Put these in `.env.staging` or `.env.production` in the root (git-ignored):
`CLOUDFLARE_WORKERS_SUBDOMAIN`, `ADMIN_TOKEN`, `CF_ACCESS_CLIENT_ID` and
`CF_ACCESS_CLIENT_SECRET`. Then:

```sh
pnpm pay --env staging <code> <transaction-number>
pnpm pay --env production <code> <transaction-number>
```

The command says which database it changes. For production it changes nothing
until you type `production`.

### Going back to the version before

A migration runs before the new code and stays when the code goes back, so each
one works with the version before it. One step back is therefore safe; before
going further back, read every migration in between. Both Workers go back to the
same release.

- **Rebuild it.** Run _Deploy production_ by hand on `main` with the tag of the
  release before. It needs that release still published and GitHub still holding
  the staging run of its commit. For staging, revert on `main`.
- **Faster, by hand**, with
  [`wrangler rollback`](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).
  Every deploy names its version after its commit. Find the release's commit,
  then in each list the version whose `Message` is that commit (the lists show
  the ten newest; older ones are in the dashboard):

  ```sh
  git rev-list -n 1 v1.2.0
  pnpm exec wrangler versions list --name suraluna
  pnpm exec wrangler versions list --name suraluna-invitation
  pnpm exec wrangler rollback <version ID> --name <Worker> -m "back to v1.2.0"
  ```

  Roll back both Workers. A version keeps its own settings and secrets, so after
  a change of `ADMIN_TOKEN` rebuild instead. Staging's Workers end in
  `-staging`.

- **Check** that both run the same commit: under `Version(s)`, `Message` must
  match.

  ```sh
  pnpm exec wrangler deployments status --name suraluna
  pnpm exec wrangler deployments status --name suraluna-invitation
  ```

- **The database.** Leave it. [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
  can put it back to a minute of the last 7 days (free plan), but that loses
  every write since, confirmed payments too.

### When a deploy fails

A deploy migrates the database, then sends up the platform, then the invitation
app.

- **It stopped between the two Workers.** The platform is new and the invitation
  app old; the smoke test says which commit the invitation app does not run. Fix
  the cause and run the failed job again: applied migrations are skipped and both
  Workers go up. If that cannot work, roll the platform back to the release the
  invitation app still runs.
- **The very first deploy failed.** There is no version to go back to. Fix the
  cause and run it again. Leave the database as it is. If the smoke test says an
  address is not refused by Access, switch off that Worker's `workers.dev`
  address in the dashboard until Access is right; the next deploy switches it on
  again.

### When the domain is bought

The domain's DNS must be fully at Cloudflare
([full setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/)),
because a partial setup gets
[no free wildcard certificate](https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/#limitations).

1. **Environment.** In `scripts/environments.mjs`, give production the form
   `host`, the host `suraluna.com` and its routes, and turn `workers_dev` off.
   `BASE_HOST` stays the local one.
2. **Platform.** Attach `suraluna.com` to the platform Worker as a
   [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
3. **Invitations.** Custom Domains take no wildcard. Add a proxied
   [wildcard DNS record](https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/)
   `*` and the [route](https://developers.cloudflare.com/workers/configuration/routing/routes/)
   `*.suraluna.com/*` on the invitation Worker.
4. **`www` and our other names.** The wildcard route takes `www` too, even when
   `www` is a Custom Domain. Redirect it to `suraluna.com` with a
   [redirect rule](https://developers.cloudflare.com/rules/url-forwarding/examples/redirect-www-to-root/)
   and give `www` a
   [proxied DNS record](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/create-dashboard/),
   which the redirect needs. Check that it answers with the redirect. Any other
   proxied name of our own needs a
   [more specific route](https://developers.cloudflare.com/workers/configuration/routing/routes/#matching-behavior),
   or the invitation app answers it: with its 404, or with the invitation that
   kept the name from before it was reserved.
5. **Certificate.** Universal SSL covers `suraluna.com` and
   [one level](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/)
   of names below it, which is all invitations need.
6. **Access.** Move it to the new host names. Once visitors may come without
   signing in, change the smoke test, which now demands a refusal everywhere.
7. **Path form.** Once no address with a path is in use, remove it:
   `by_path` in `address_lookup.rs`, `path` in the contract's `guestAddress`
   and their tests. Old links with a path then stop working.
8. **Logs.** Keep invocation logs off, and keep request URLs, host names and
   authorization headers out of access logs, traces and log exports.

## Rights

The Suraluna name, logo, rabbit and drawings are not free to reuse. All rights reserved.
The fonts Quicksand, Figtree and Cormorant Garamond are used under the SIL Open
Font License 1.1. The licence texts are in [`brand/fonts`](brand/fonts) and, for
Cormorant Garamond, in
[`crates/themes/src/garden`](crates/themes/src/garden/OFL-cormorant-garamond.txt).
