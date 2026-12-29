/** Placeholder rows that hold the space the real ones will take. */
export function Loading({ label, rows }: { label: string; rows: number }) {
  return (
    <div className="loading" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
