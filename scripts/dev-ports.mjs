// The ports `pnpm dev` needs. Wrangler does not say when one is taken: on
// Windows a second server starts on the same port without an error.
import { connect, createServer } from "node:net";
import { invitation, platform } from "./dev-ready.mjs";

// Held by a `pnpm dev`, also while it builds and no app listens yet.
const TURN = 8786;

/** True when a server listens at this address. */
function listens(port, host) {
  return new Promise((done) => {
    const socket = connect({ port, host });
    const end = (taken) => {
      socket.destroy();
      done(taken);
    };
    socket.setTimeout(2000, () => end(false));
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
  });
}

/** What to say when another `pnpm dev` holds the turn. */
export const another = `Another \`pnpm dev\` is starting ${platform.name} on port ${platform.port} and ${invitation.name} on port ${invitation.port}.`;

/** Which app cannot start because its port is taken; empty when both can. */
export async function takenPorts(apps = [platform, invitation]) {
  const taken = [];
  for (const { name, port } of apps) {
    // `localhost` is one of these two.
    const found = await Promise.all(
      ["127.0.0.1", "::1"].map((host) => listens(port, host)),
    );
    if (found.includes(true)) {
      taken.push(`Port ${port}, for ${name}, is already in use.`);
    }
  }
  return taken.join(" ");
}

/** Why `pnpm dev` must not go on; empty when nothing is in its way. */
export async function refusal(apps, turn = TURN) {
  return (
    (await takenPorts(apps)) ||
    ((await listens(turn, "127.0.0.1")) ? another : "")
  );
}

/** Takes the turn for as long as this process lives. False when it is taken. */
export function claimTurn(turn = TURN) {
  return new Promise((done) => {
    const lock = createServer((socket) => socket.destroy()).unref();
    lock.once("error", () => done(false));
    lock.listen({ port: turn, host: "127.0.0.1", exclusive: true }, () =>
      done(true),
    );
  });
}
