import { BANDS, NO_DATA } from "./colors";

export function Legend() {
  return (
    <aside className="legend" aria-label="Map legend">
      <h2>Tension</h2>
      <ul>
        {BANDS.map((b) => (
          <li key={b.from}>
            <i style={{ background: b.color }} />
            {b.label}
          </li>
        ))}
        <li>
          <i style={{ background: NO_DATA }} />
          Not enough data
        </li>
      </ul>
      <p>Share of news coverage about conflict. Not a risk rating.</p>
    </aside>
  );
}
