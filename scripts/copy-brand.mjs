import { copyFile, mkdir } from "node:fs/promises";

const source = new URL("../brand/", import.meta.url);
const destination = new URL("../apps/web/public/brand/", import.meta.url);
await mkdir(destination, { recursive: true });

for (const asset of [
  "logo/favicon.svg",
  "logo/suraluna-wide-colour-for-light.svg",
  "logo/suraluna-wide-colour-for-dark.svg",
  "moods/mood-waiting-light.svg",
  "moods/mood-waiting-dark.svg",
]) {
  await copyFile(
    new URL(asset, source),
    new URL(asset.split("/").at(-1), destination),
  );
}
