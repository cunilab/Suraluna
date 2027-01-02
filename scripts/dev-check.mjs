// The first step of `pnpm dev`: a taken port is refused before anything starts.
import { refusal } from "./dev-ports.mjs";

const reason = await refusal();
if (reason) {
  console.error(`\npnpm dev: ${reason}`);
  process.exitCode = 1;
}
