import type { Age } from "../api";
import { dayLabel } from "../format";

/** Shown only when the saved copy is older than it should be. */
export const Stale = ({ age, source }: { age: Age; source: string }) =>
  age.stale ? (
    <p className="muted note">
      {source} could not be reached. Showing the copy from {dayLabel(age.fetched_at.slice(0, 10))}.
    </p>
  ) : null;
