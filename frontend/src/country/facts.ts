import type { CountryRef } from "../api";

export type Neighbour = { country: CountryRef | null; text: string };

/** The Factbook's names where they differ from this app's. */
const OTHER_NAMES: Record<string, string> = {
  Burma: "Myanmar",
  "Democratic Republic of the Congo": "COD", "Republic of the Congo": "COG", "Cote d'Ivoire": "Ivory Coast", "Timor-Leste": "Timor Leste",
  "The Gambia": "Gambia", "Holy See": "VAT", "Czech Republic": "CZE", Macedonia: "MKD", Netherlands: "NLD", "West Bank": "PSE", "Gaza Strip": "PSE", "North Korea": "PRK", "South Korea": "KOR",
  "UAE": "ARE", "US": "USA", "UK": "GBR", "Czechia": "CZE", "Eswatini": "SWZ", "North Macedonia": "MKD",
};

/** "Ethiopia 867 km; Somalia 684 km" as countries that can be opened. */
export function neighbours(text: string, countries: CountryRef[]): Neighbour[] {
  return text
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [, name, km] = part.match(/^(.*?)\s*(?:\([^)]*\)\s*)?([\d.,]+ km.*)$/) ?? [];
      const known = OTHER_NAMES[name] ?? name;
      const country = countries.find((c) => c.name === known || c.name === name || c.iso3 === known);
      return country ? { country, text: km } : { country: null, text: part };
    });
}

/** The start of a long text, cut where it can be; null when all of it fits. */
export function short(text: string, most: number): string | null {
  if (text.length <= most) return null;
  const start = text.slice(0, most);
  const end = Math.max(start.lastIndexOf(". "), start.lastIndexOf("; "), start.lastIndexOf("\n"));
  if (end > most / 3) return start.slice(0, end + 1).trimEnd();
  const space = start.lastIndexOf(" ", most - 1);
  return `${start.slice(0, space > 0 ? space : most)}…`;
}

const still = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Bring a building block into view, and move the keyboard there too. */
export function goToBlock(key: string) {
  const block = document.getElementById(`block-${key}`);
  block?.scrollIntoView?.({ behavior: still() ? "auto" : "smooth", block: "start" });
  const heading = block?.querySelector("h2");
  heading?.setAttribute("tabindex", "-1");
  heading?.focus({ preventScroll: true });
}
