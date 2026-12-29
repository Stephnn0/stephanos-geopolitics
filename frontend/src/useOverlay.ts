import { useSyncExternalStore } from "react";

/** Below this width the country panel covers the page. Keep in step with styles.css. */
const QUERY = "(max-width: 1179px)";
const media = () => globalThis.matchMedia?.(QUERY);

export const useOverlay = (): boolean =>
  useSyncExternalStore(
    (changed) => {
      const m = media();
      m?.addEventListener("change", changed);
      return () => m?.removeEventListener("change", changed);
    },
    () => media()?.matches ?? false,
  );
