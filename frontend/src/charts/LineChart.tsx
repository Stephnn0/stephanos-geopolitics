import { type PointerEvent, useState } from "react";
import { niceMax, segments } from "./line";

export type Series = { name: string; color: string; values: (number | null)[] };
type Format = (value: number) => string;
type Props = { label: string; labels: string[]; series: Series[]; format?: Format; axis?: Format };

const plain = (value: number) => value.toLocaleString();

/** Lines over time, on one axis that starts at zero, or below it when values are negative. */
export function LineChart({ label, labels, series, format = plain, axis = format }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values.map((v) => v ?? 0));
  const max = niceMax(Math.max(0, ...all));
  const least = Math.min(0, ...all);
  const min = least < 0 ? -niceMax(-least) : 0;
  const zero = (100 * max) / (max - min);
  const last = labels.length - 1;
  const show = (v: number | null) => (v === null ? "No data" : format(v));

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - box.left) / box.width;
    setAt(Math.min(last, Math.max(0, Math.round(share * last))));
  };
  const share = at === null || last < 1 ? 50 : (100 * at) / last;
  const known = at !== null && series.some((s) => s.values[at] !== null);

  return (
    <figure className="chart" aria-label={label}>
      {series.length > 1 && (
        <ul className="legend">
          {series.map((s) => (
            <li key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div className="plot" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        <span className="top">{axis(max)}</span>
        {min < 0 && <span className="bottom">{axis(min)}</span>}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="grid" d={min < 0 ? "M0 0H100M0 100H100" : "M0 0H100M0 50H100M0 100H100"} />
          {min < 0 && <path className="zero" d={`M0 ${zero}H100`} />}
          {series.map((s) => {
            const { line, dots } = segments(s.values, max, min);
            return (
              <g key={s.name} stroke={s.color}>
                <path className="line" d={line} />
                <path className="dots" d={dots} />
              </g>
            );
          })}
          {at !== null && <path className="cursor" d={`M${share} 0V100`} />}
        </svg>
        {at !== null && (
          <div className="tip" role="status" style={share > 50 ? { right: `${100 - share}%` } : { left: `${share}%` }}>
            <strong>{labels[at]}</strong>
            {known ? (
              series.map((s) => (
                <span key={s.name}>
                  <i style={{ background: s.color }} />
                  {s.name} {show(s.values[at])}
                </span>
              ))
            ) : (
              <span>No data</span>
            )}
          </div>
        )}
      </div>
      <p className="ends">
        <span>{labels[0]}</span>
        {last > 0 && <span>{labels[last]}</span>}
      </p>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {series.map((s) => (
                  <th scope="col" key={s.name}>
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((day, i) => (
                <tr key={day}>
                  <th scope="row">{day}</th>
                  {series.map((s) => (
                    <td key={s.name}>{show(s.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
