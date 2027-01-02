// Puts the brand files next to the web export, and the guest page's files in
// both apps: the platform shows the preview, the invitation app the page.
import { copyFile, mkdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const web = new URL("apps/web/", root);
const brand = new URL("public/brand/", web);
const guests = new URL("apps/invitation/public/", root);
const themes = [new URL("public/", web), guests].map(
  (folder) => new URL("themes/garden/", folder),
);
await mkdir(brand, { recursive: true });
for (const theme of themes) {
  await mkdir(new URL("fonts/", theme), { recursive: true });
}
await mkdir(new URL("brand/", guests), { recursive: true });

function copy(from, to, name = from.split("/").at(-1)) {
  return copyFile(new URL(from, root), new URL(name, to));
}

for (const asset of [
  "logo/favicon.svg",
  "logo/suraluna-sign-32px-colour-for-light.svg",
  "logo/suraluna-wide-colour-for-light.svg",
  "logo/suraluna-wide-colour-for-dark.svg",
  "moods/mood-sorry-light.svg",
  "moods/mood-waiting-light.svg",
  "moods/mood-waiting-dark.svg",
]) {
  await copy(`brand/${asset}`, brand);
}

// What guest pages load from /brand.
for (const asset of [
  "logo/favicon.svg",
  "logo/suraluna-sign-32px-colour-for-light.svg",
  "moods/mood-sorry-light.svg",
]) {
  await copy(`brand/${asset}`, new URL("brand/", guests));
}

const template = "crates/themes/src/garden";
for (const theme of themes) {
  for (const file of ["fonts.css", "style.css", "countdown.js"]) {
    await copy(`${template}/${file}`, theme);
  }

  // The letters of the guest page, with their licences.
  const fonts = new URL("fonts/", theme);
  for (const [family, faces] of [
    ["cormorant-garamond", ["500-italic", "600-italic", "600-normal"]],
    ["figtree", ["400-normal", "600-normal"]],
  ]) {
    for (const set of ["latin", "latin-ext"]) {
      for (const face of faces) {
        await copy(
          `apps/web/node_modules/@fontsource/${family}/files/${family}-${set}-${face}.woff2`,
          fonts,
        );
      }
    }
  }
  await copy(`${template}/OFL-cormorant-garamond.txt`, fonts);
  await copy("brand/fonts/OFL-figtree.txt", fonts);
}
