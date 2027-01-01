/** Paths in a 100 by 100 box. A null value leaves a gap: missing is not zero. */
export function segments(values: (number | null)[], max: number, min = 0): { line: string; dots: string } {
  const at = (v: number, i: number) => {
    const x = values.length > 1 ? (100 * i) / (values.length - 1) : 50;
    return `${+x.toFixed(3)} ${+(100 - (100 * (v - min)) / (max - min)).toFixed(3)}`;
  };
  let line = "";
  let dots = "";
  values.forEach((v, i) => {
    if (v === null) return;
    const before = values[i - 1] ?? null;
    const after = values[i + 1] ?? null;
    if (before === null && after === null) dots += `M${at(v, i)}h0`;
    else line += `${before === null ? "M" : "L"}${at(v, i)}`;
  });
  return { line, dots };
}

/** The smallest 1, 2 or 5 times a power of ten that holds the data. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((s) => s * unit >= value * (1 - 1e-9))!;
  return +(step * unit).toPrecision(1);
}
