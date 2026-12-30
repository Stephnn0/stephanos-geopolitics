import { useEffect, useState } from "react";

/** Puts the keyboard back where it was when this closes. */
export function useReturnFocus() {
  // Noted while rendering: once the page behind is inert, the browser has already dropped its focus.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => () => {
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, [opener]);
}
