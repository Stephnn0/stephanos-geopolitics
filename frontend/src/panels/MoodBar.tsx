/** Bad and good news side by side: a red and blue bar with both counts in words. */
export function MoodBar({ bad, events }: { bad: number; events: number }) {
  return (
    <span className="mood-bar">
      <span aria-hidden="true">
        <i data-mood="bad" style={{ flexGrow: bad }} />
        <i data-mood="good" style={{ flexGrow: events - bad }} />
      </span>
      <small>{`${bad.toLocaleString()} bad, ${(events - bad).toLocaleString()} good`}</small>
    </span>
  );
}
