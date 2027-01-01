/** The yearly figures each part of a country draws. */
import type { YearSeries } from "../../api";

type Unit = "money" | "percent" | "number" | "years" | "rate";
export type FigureOf = { key: string; label: string; unit: Unit; about?: string };

export const FIGURES: Record<"geography" | "economics" | "security" | "technology", FigureOf[]> = {
  geography: [
    { key: "people", label: "Population", unit: "number" },
    { key: "urban", label: "Living in cities", unit: "percent" },
    { key: "life", label: "Life expectancy", unit: "years" },
  ],
  economics: [
    { key: "gdp", label: "Economy (GDP)", unit: "money" },
    { key: "gdp_each", label: "GDP per person", unit: "money" },
    { key: "growth", label: "Growth", unit: "percent", about: "Change of GDP in a year, without inflation" },
    { key: "inflation", label: "Inflation", unit: "percent" },
    { key: "jobless", label: "Unemployment", unit: "percent" },
    { key: "exports", label: "Exports", unit: "percent", about: "Share of GDP" },
  ],
  security: [
    { key: "military", label: "Military spending", unit: "money" },
    { key: "military_share", label: "Military, share of GDP", unit: "percent" },
    { key: "troops", label: "People in the armed forces", unit: "number" },
    { key: "murders", label: "Murders", unit: "rate", about: "Per 100,000 people in a year" },
  ],
  technology: [
    { key: "online", label: "People online", unit: "percent" },
    { key: "research", label: "Research, share of GDP", unit: "percent" },
    { key: "high_tech", label: "High-tech exports", unit: "percent", about: "Share of exported goods that are made in factories" },
    { key: "patents", label: "Patents asked for", unit: "number", about: "By people who live there, in a year" },
  ],
};

const large = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
export function say(value: number, unit: Unit): string {
  if (unit === "percent") return `${value.toFixed(1)}%`;
  if (unit === "years") return `${value.toFixed(1)} years`;
  if (unit === "rate") return value.toFixed(1);
  const text = Math.abs(value) >= 10_000 ? large.format(value) : value.toLocaleString("en", { maximumFractionDigits: 0 });
  return unit === "money" ? `$${text}` : text;
}

/** The newest value there is, and its place in the row. */
export function latest(values: (number | null)[]): { value: number; at: number } | null {
  const at = values.findLastIndex((v) => v !== null);
  return at < 0 ? null : { value: values[at]!, at };
}

/** Years without anything at either end are left off. */
export function trimmed(years: number[], values: (number | null)[]): { years: number[]; values: (number | null)[] } {
  const from = values.findIndex((v) => v !== null);
  const to = values.findLastIndex((v) => v !== null) + 1;
  return { years: years.slice(from, to), values: values.slice(from, to) };
}

export const SECTORS = [
  { key: "services", label: "Services", color: "#3987e5" },
  { key: "industry", label: "Industry", color: "#d95926" },
  { key: "farming", label: "Farming", color: "#199e70" },
];

/** What the economy is made of, for each year that has all three parts. What is left is taxes and gaps in the count. */
export function sectors({ years, figures }: YearSeries): { year: number; shares: number[] }[] {
  return years.flatMap((year, i) => {
    const shares = SECTORS.map((s) => figures[s.key]?.[i] ?? null);
    return shares.every((v) => v !== null) ? [{ year, shares: shares as number[] }] : [];
  });
}
