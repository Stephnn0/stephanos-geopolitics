import type { ReactNode } from "react";
import { safeUrl } from "../links";

/** A link for http(s) URLs, plain text for anything else. */
export function SourceLink({ url, children }: { url: string; children: ReactNode }) {
  const href = safeUrl(url);
  if (!href) return <span>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
