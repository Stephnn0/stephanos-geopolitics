import { useState } from "react";
import type { FaceCredit } from "../api";
import { SourceLink } from "../panels/SourceLink";

const initials = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words.at(-1)![0] : "")).toUpperCase();
};

/** A person's photo, saved by the server; their initials without one. The name is always written beside it. */
export function Face({ name, credit }: { name: string; credit: FaceCredit | undefined }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className="face" aria-hidden="true">
      {credit && !missing ? <img src={`/api/face?name=${encodeURIComponent(name)}`} alt="" loading="lazy" onError={() => setMissing(true)} /> : initials(name)}
    </span>
  );
}

/** Who made the photos. Their licences ask for it. */
export function Credits({ faces, names }: { faces: Record<string, FaceCredit> | undefined; names: string[] }) {
  const shown = names.filter((n) => faces?.[n]);
  if (shown.length === 0) return null;
  return (
    <details className="credits">
      <summary>Photo credits</summary>
      <p className="muted">Matched by name on Wikipedia, so a photo can show someone else with the same name.</p>
      <ul>
        {shown.map((n) => {
          const { author, license, page } = faces![n];
          return <li key={n}><SourceLink url={page}>{n}</SourceLink>: {[author ?? "unknown author", license].filter(Boolean).join(", ")}</li>;
        })}
      </ul>
    </details>
  );
}
