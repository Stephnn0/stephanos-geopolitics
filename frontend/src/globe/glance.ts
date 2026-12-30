import type { About, Leader } from "../api";

/** Offices that lead a country, as the backend and the CIA's directory write them. */
const LEADS = /^(head of|president|prime minister|premier|chancellor(?! of the exch)|taoiseach|king|queen|emir|amir|sultan|supreme leader|prince|grand duke|pope|chairman)\b/i;

/** Republics, and party-led states, whose head of state is a president... */
const REPUBLIC = /^(?!formerly)(.*(presidential|parliamentary)\b.*(republic|federation)|communist party-led state)/i;
/** ...except these, who call theirs something else: Bosnia and Herzegovina, San Marino, Samoa. */
const NO_PRESIDENT = ["BIH", "SMR", "WSM"];

/** The capital and who leads the country, as [label, text]. */
export function glance(about: Pick<About, "iso3" | "capital" | "government"> | null | undefined, people: Pick<Leader, "name" | "office">[]): [string, string][] {
  const capital = about?.capital?.replace(/\s*\((?!.*capital).*\)/, "");
  const president = !!about && REPUBLIC.test(about.government) && !NO_PRESIDENT.includes(about.iso3);
  const leaders = people
    .slice(0, 2)
    .filter((p) => LEADS.test(p.office))
    .map((p): [string, string] => [president && /^head of state/i.test(p.office) ? "President" : p.office, p.name]);
  return [...(capital ? [["Capital", capital] as [string, string]] : []), ...leaders];
}
