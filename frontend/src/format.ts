export function ago(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} days ago`;
}

/** UTC from the API, shown in the browser's own time zone. */
export const localTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const localDateTime = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const localDay = (iso: string) => new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });

/** One decimal with an explicit sign, using a real minus sign. */
export function signed(n: number): string {
  const text = Math.abs(n).toFixed(1);
  return n > 0 ? `+${text}` : n < 0 ? `\u2212${text}` : text;
}

const large = new Intl.NumberFormat("en", { notation: "compact", compactDisplay: "long", maximumFractionDigits: 1 });
const small = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

export function amount(value: number, unit: string): string {
  if (unit.startsWith("%")) return `${value.toFixed(1)}%`;
  const text = Math.abs(value) >= 1e6 ? large.format(value) : small.format(value);
  return unit === "US$" ? `$${text}` : text;
}

/** One value in a ranking. The unit itself is in the heading. */
export function figure(value: number, unit: string): string {
  if (unit !== "index") return amount(value, unit);
  return `${value < 0 ? "\u2212" : "+"}${Math.abs(value).toFixed(2)}`;
}

const INITIALS = /\b(us|uk|un|eu|uae|nato)\b/g;

/** GDELT writes actors in capitals. An empty name means the coder could not tell. */
export const titleCase = (s: string) =>
  s.trim()
    ? s
        .toLowerCase()
        .replace(INITIALS, (m) => m.toUpperCase())
        .replace(/(^|[\s\-(])\p{L}/gu, (m) => m.toUpperCase())
    : "Unknown";

export function ordinal(n: number): string {
  const teens = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${(!teens && ["", "st", "nd", "rd"][n % 10]) || "th"}`;
}

/** "2026-12-24" as a short date. It is a UTC day, so it is not shifted to local time. */
export const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString([], { day: "numeric", month: "short", timeZone: "UTC" });

/** 0 to 1 as a percentage. A model's 0 or 1 is rounding, so it is not shown as never or always. */
export function chance(p: number): string {
  if (p < 0.001) return "under 0.1%";
  if (p > 0.999) return "over 99.9%";
  return `${+(100 * p).toFixed(1)}%`;
}

/** "2027-01" as "Jan 2027". */
export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en", { month: "short", year: "numeric", timeZone: "UTC" });

/** "2022-09-13" as "13 Sep 2022". */
export const fullDay = (day: string) => `${+day.slice(8, 10)} ${monthLabel(day.slice(0, 7))}`;

/** The scale US intelligence agencies use (ICD 203). Always shown beside the number. */
export function chanceWord(percent: number): string {
  if (percent <= 5) return "almost no chance";
  if (percent <= 20) return "very unlikely";
  if (percent < 45) return "unlikely";
  if (percent <= 55) return "roughly even chance";
  if (percent < 80) return "likely";
  if (percent < 95) return "very likely";
  return "almost certain";
}
