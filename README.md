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

## Rights

The Suraluna name, logo, rabbit and drawings are not free to reuse. All rights reserved.
The fonts Quicksand and Figtree are used under the SIL Open Font License 1.1; the licence texts are in [`brand/fonts`](brand/fonts).
