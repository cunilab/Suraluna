import { useSyncExternalStore } from "react";

const unchanging = () => () => {};

/** The address of the website, empty while it is being built. */
export function useOrigin() {
  return useSyncExternalStore(
    unchanging,
    () => window.location.origin,
    () => "",
  );
}
