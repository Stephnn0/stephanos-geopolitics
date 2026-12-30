import { useState } from "react";

/** A website's own logo, saved by the server. Without one, its first letter. */
export function Logo({ domain, name }: { domain: string; name: string }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className="logo" aria-hidden="true">
      {missing ? (
        name.charAt(0).toUpperCase()
      ) : (
        <img src={`/api/logo/${encodeURIComponent(domain)}`} alt="" loading="lazy" onError={() => setMissing(true)} />
      )}
    </span>
  );
}
