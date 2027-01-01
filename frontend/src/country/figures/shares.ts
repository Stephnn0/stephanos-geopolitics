/** Reads the percentages out of the Factbook's sentences, so they can be drawn. */

export type Share = { name: string; percent: number };
const LEAST = 2;

/** "Christian 85.5% (Protestant 33.4%), Muslim 10.9% (2019 est.)" as parts and a year; null if it is not such a list. */
export function shares(text: string): { parts: Share[]; year: string | null } | null {
  let flat = text;
  for (let before = ""; before !== flat; ) { before = flat; flat = flat.replace(/\s*\([^()]*\)/g, ""); }
  const parts = flat.split(/[,;\n]/).flatMap((piece) => {
    const found = piece.trim().match(/^(.+?),?\s+(?:less than\s+|<\s*|~\s*)?(\d+(?:\.\d+)?)%$/);
    return found && !/\d%/.test(found[1]) ? [{ name: found[1].trim(), percent: +found[2] }] : [];
  });
  if (parts.length < LEAST || parts.reduce((sum, p) => sum + p.percent, 0) > 130) return null;
  return { parts, year: text.match(/\((\d{4})(?: est\.)?\)\s*$/)?.[1] ?? null };
}

/** The Factbook has one row for each source of electricity. Together they are one picture. */
const ELECTRICITY = /^(?:Electricity from fossil fuels|From (\w+))$/;
export function electricity(rows: [string, string][]): { parts: Share[]; rest: [string, string][] } {
  const parts: Share[] = [];
  const rest = rows.filter(([label, text]) => {
    const source = label.match(ELECTRICITY);
    const percent = parseFloat(text);
    if (!source || !/^[\d.]+%/.test(text)) return true;
    parts.push({ name: source[1] ? source[1][0].toUpperCase() + source[1].slice(1) : "Fossil fuels", percent });
    return false;
  });
  return { parts: parts.sort((a, b) => b.percent - a.percent), rest };
}
