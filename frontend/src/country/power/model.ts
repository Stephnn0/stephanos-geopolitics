import type { Government, Leader } from "../../api";

/** How much an office really decides. */
export type Say = "leads" | "limited" | "ceremonial" | "shares";
export type NodeId = "above" | "state" | "governor" | "government" | "deputy" | "cabinet" | "parliament" | "courts" | "voters";
export type Node = { id: NodeId; title: string; say: Say; person?: Leader; text: string };
/** `label` sits on the line; `text` says the same as a full sentence. */
export type Link = { from: NodeId; to: NodeId; label: string; text: string };
export type Picture = { name: string; idea: string; nodes: Node[]; links: Link[]; ministers: Leader[] };

export const KINDS: Record<Government["kind"], [string, string]> = {
  presidential: ["Presidential republic", "The president leads the country and the government. Parliament is chosen separately, so each can hold the other back."],
  semi: ["Semi-presidential republic", "Power is shared: voters choose a president, who works with a prime minister who needs parliament behind them."],
  assembly: ["Republic with a president chosen by parliament", "One person leads the country and the government, and parliament chooses them."],
  parliamentary: ["Parliamentary republic", "The head of government runs the country for as long as parliament backs them. The president stands apart from daily politics."],
  crown: ["Parliamentary monarchy", "The monarch represents the country. The elected parliament decides who governs."],
  realm: ["Commonwealth realm", "The monarch lives abroad and a governor-general stands in. The prime minister governs with parliament behind them."],
  ruler: ["Monarchy that governs", "The throne holds real power: the ruler names the government and has the last word."],
  party: ["One-party state", "One party stands above every office of the state. Parliament and government carry out its decisions."],
  clergy: ["Theocratic republic", "A religious leader stands above the elected president and parliament, and has the last word."],
  council: ["Government by council", "No single person leads. Seven equals decide together and take turns as president for a year."],
  interim: ["Exceptional or transitional rule", "The usual rules are suspended, contested or unfinished. This shows the offices that exist, not how they should be chosen."],
  territory: ["Self-governing or dependent territory", "It belongs to another country, whose head of state is also its own. Local leaders run local affairs."],
};

/** Presidents and monarchs who are not elected by voters, yet have more than ceremony. */
const SOME_POWER = ["TON", "BTN", "THA", "LBN", "PAK", "IRQ", "SOM", "BIH"];
const DEPUTY = /^(first |second |executive )?(vice|deputy) (president|prime minister|premier|chancellor)( of the government)?/i;
const TOP = /^(head of|president\b|governor.general)/i;

const the = (title: string) => (/^o le ao/i.test(title) ? title : `the ${title.toLowerCase()}`);
/** Two people share the top office in Andorra and San Marino. */
const plural = (text: string) => text.replace(/^(The (?:co-princes|captains regent) (?:formally )?)(\w+)s\b/, "$1$2");
const start = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function picture(iso3: string, system: Government, people: Leader[] = []): Picture {
  const { kind, chambers } = system;
  const [name, idea] = KINDS[kind];
  const nodes: Node[] = [];
  const links: Link[] = [];
  const add = (id: NodeId, title: string, say: Say, text: string, person?: Leader) => nodes.push({ id, title, say, text, person });
  const link = (from: NodeId, to: NodeId, label: string, text: string) => links.push({ from, to, label, text: plural(text) });
  const holds = (office: RegExp) => people.find((p) => office.test(p.office));

  const both = holds(/^head of state and government/i);
  const head = both ?? holds(/^head of state/i) ?? (kind === "council" ? undefined : holds(/^president\b/i));
  const second = people.find((p) => DEPUTY.test(p.office));
  const shown = kind === "council" ? "council" : system.government ? "pair" : "one";
  const lead: NodeId = system.government ? "government" : "state";
  const state = system.state, government = system.government ?? system.state;
  const ruling = the(lead === "state" ? state : government);

  if (system.above) add("above", system.above.name, kind === "party" ? "leads" : "shares", system.above.text);

  const distant = ["parliamentary", "crown", "realm", "territory"].includes(kind);
  const say: Say = !distant ? "leads" : system.chosen_by === "voters" || SOME_POWER.includes(iso3) ? "limited" : "ceremonial";
  add("state", state, say, stateText(system, shown, say), kind === "council" ? undefined : head);
  if (kind === "realm") add("governor", "Governor-general", "ceremonial", "Stands in for the monarch: signs laws and formally appoints the government.", holds(/^governor.general/i));
  if (system.government) {
    const text = kind === "ruler" ? "Runs the ministries for the ruler." : kind === "semi" ? "Runs the government day to day, and needs parliament's support."
      : kind === "party" ? "Runs the ministries and carries out the party's plans." : kind === "clergy" ? "Elected. Runs the government, below the supreme leader."
      : kind === "territory" ? "Runs local affairs." : kind === "interim" ? "Runs the ministries." : kind === "presidential" ? "Runs the ministries for the president." : "Runs the country, for as long as parliament allows.";
    const shares = ["ruler", "semi", "party", "clergy", "presidential", "interim"].includes(kind);
    add("government", government, shares ? "shares" : "leads", text, holds(/^head of government/i));
  }
  if (kind === "interim" && people.length > 0 && !head && holds(/^head of government/i)) {
    // An empty presidency holds no power: whoever is listed does.
    Object.assign(nodes.find((n) => n.id === "state")!, { say: "shares", text: "No one is listed in this office now." });
    Object.assign(nodes.find((n) => n.id === "government")!, { say: "leads" });
  }
  const deputyOf: NodeId = system.government && (!system.deputy || kind === "clergy") ? "government" : "state";
  if (system.deputy || second) {
    const office = second && DEPUTY.exec(second.office)![0];
    add("deputy", office ?? "Vice president", "shares", "Next in line, and stands in when needed.", second);
    link(deputyOf, "deputy", "", `${start(the(deputyOf === "state" ? state : government))} has a deputy.`);
  }
  const ministers = people.filter((p) => p !== head && p !== second && !TOP.test(p.office) && !/^prime minister/i.test(p.office));
  if (kind !== "council") {
    add("cabinet", "Cabinet", "shares", system.cabinet ? start(system.cabinet) : "The ministers, each with a part of the government.");
    link(lead, "cabinet", "leads", `${start(ruling)} leads the cabinet.`);
  }
  if (system.parliament || chambers.length > 0) {
    add("parliament", system.parliament ?? "Parliament", ["ruler", "party"].includes(kind) ? "limited" : "shares", chambers.length ? "" : "No seats are listed: it may be dissolved or suspended.");
  }
  if (system.courts.length > 0) add("courts", "Highest courts", "shares", system.judges);
  between(iso3, system, link, state, government);
  const silent = kind === "interim" ? "No line leads from them: elections are suspended, contested or unfinished." : "They elect none of these offices directly.";
  add("voters", "Voters", "shares", !links.some((l) => l.from === "voters") ? silent : system.regions ? `In ${system.regions}` : "");
  const present = new Set(nodes.map((n) => n.id));
  return { name, idea, nodes, links: links.filter((l) => present.has(l.from) && present.has(l.to)), ministers };
}

function stateText({ kind }: Government, shown: string, say: Say): string {
  if (shown === "council") return "Seven members, each with a ministry. The presidency passes between them every year.";
  if (kind === "clergy") return "Has the last word on the army, the courts and foreign policy.";
  if (kind === "party") return "The state's highest office. Its weight comes from the party.";
  if (kind === "territory") return "Head of state of the country this place belongs to.";
  if (kind === "interim") return "Holds the top office for now.";
  if (kind === "ruler") return "Governs for life, and names the people who run the state.";
  if (say === "ceremonial") return "Represents the country. Signs and appoints, but rarely decides.";
  if (say === "limited") return "Represents the country, with a few powers of their own.";
  return shown === "one" ? "Leads the country and the government." : "Leads the country.";
}

type AddLink = (from: NodeId, to: NodeId, label: string, text: string) => void;

/** Who chooses, appoints and holds back whom. Links to parts that do not exist are dropped by the caller. */
function between(iso3: string, system: Government, link: AddLink, state: string, government: string) {
  const { kind, chambers, chosen_by: by } = system;
  const State = start(the(state)), head = the(state), gov = the(government);
  const usa = iso3 === "USA";
  const unknown = chambers.every((c) => c.direct + c.indirect + c.appointed === 0);
  const votes = chambers.some((c) => c.direct > 0) || (kind === "territory" && unknown);

  if (kind !== "interim" && votes) {
    const some = chambers.some((c) => c.direct < c.seats) && !unknown;
    link("voters", "parliament", "elect", some ? "Voters elect part of parliament. Other members are chosen another way." : "Voters elect parliament.");
  }
  if (["presidential", "semi", "parliamentary", "assembly", "council"].includes(kind)) {
    if (by === "voters") link("voters", "state", "elect", `Voters elect ${head}.`);
    if (by === "college") link("voters", "state", usa ? "elect, by state" : "elect, indirectly", usa ? "Voters choose the president through the Electoral College, state by state." : `${State} is chosen by an electoral college, not directly by voters.`);
    if (by === "parliament") link("parliament", "state", kind === "council" ? "elects all 7" : "chooses", kind === "council" ? "Parliament elects the seven members, and shares the seats between the large parties." : `Parliament chooses ${head}.`);
  }
  if (kind === "presidential") {
    link("state", "government", "appoints", `${State} appoints ${gov}.`);
    link("state", "parliament", usa ? "can veto laws" : "signs laws", usa ? "The president can veto laws. Congress can override a veto with two thirds of both houses." : `${State} signs the laws parliament passes.`);
    link("parliament", "state", usa ? "can impeach" : "laws, budget", usa ? "Congress makes the laws, decides the budget and can impeach the president." : "Parliament passes the laws and the budget the president needs.");
  }
  if (kind === "semi") {
    link("state", "government", "appoints", `${State} appoints ${gov}.`);
    link("parliament", "government", "can dismiss", `Parliament can bring down ${gov}.`);
  }
  if (kind === "assembly") link("state", "parliament", "answers to", `${State} answers to parliament.`);
  if (kind === "parliamentary" || kind === "crown") {
    link("state", "government", "formally appoints", `${State} formally appoints ${gov}, following parliament's choice.`);
    link("parliament", "government", "backs or dismisses", `Parliament decides who becomes ${gov}, and can dismiss them.`);
  }
  if (kind === "realm") {
    link("state", "governor", "represented by", "The governor-general represents the monarch.");
    link("governor", "government", "formally appoints", `The governor-general formally appoints ${gov}, following parliament's choice.`);
    link("parliament", "government", "backs or dismisses", `Parliament decides who becomes ${gov}, and can dismiss them.`);
  }
  if (kind === "ruler") {
    link("state", "government", "appoints", `${State} appoints ${gov}.`);
    if (chambers.some((c) => c.appointed > 0)) link("state", "parliament", "appoints members", `${State} appoints some or all members of parliament.`);
  }
  if (kind === "party") {
    link("above", "state", "decides who", `The party decides who becomes ${head}.`);
    link("above", "parliament", "controls", "The party controls who can sit in parliament.");
    link("above", "courts", "controls", "The courts work under the party's leadership.");
    link("state", "government", "nominates", `${State} nominates ${gov}, and parliament confirms the choice.`);
    link("parliament", "state", "formally elects", `Parliament formally elects ${head}.`);
  } else if (system.above) {
    link("above", "state", "choose", `The ${system.above.name} chooses ${head}.`);
  }
  if (kind === "clergy") {
    link("voters", "above", "elect", "Voters elect the Assembly of Experts from approved candidates.");
    link("voters", "government", "elect", `Voters elect ${gov} from approved candidates.`);
    link("state", "government", "confirms, can overrule", `${State} confirms ${gov} and can overrule them.`);
    link("parliament", "government", "can question", `Parliament can question and remove ${gov}.`);
  }
  if (kind === "interim") link("state", "government", "stands above", `${State} stands above ${gov}.`);
  if (kind === "territory") {
    if (system.governor_elected || (state === "President" && government === "Governor")) link("voters", "government", "elect", `Voters elect ${gov}.`);
    else if (/^(prime minister|premier|chief minister|president)/i.test(government)) link("parliament", "government", "chooses", `The local parliament chooses ${gov}.`);
    else if (government === "Governor") link("state", "government", "appoints", "The governor is appointed by the country this place belongs to.");
  }

  const names = system.judges_by;
  const appointer: NodeId = kind === "realm" ? "governor" : "state";
  if (names.includes("state") && kind !== "territory") link(appointer, "courts", usa ? "nominates judges" : "appoints judges", usa ? "The president nominates the justices, who serve for life." : `${appointer === "governor" ? "The governor-general" : State} appoints judges${names.length > 1 ? ", often on others' advice or with their approval" : ""}.`);
  if (names.includes("government") && !names.includes("state")) link("government", "courts", "appoints judges", `${start(gov)} appoints judges.`);
  if (names.includes("voters")) link("voters", "courts", "elect judges", "Voters elect the highest judges.");
  if (names.includes("parliament")) link("parliament", "courts", usa ? "confirms judges" : "helps choose judges", usa ? "The Senate confirms or rejects the president's choice of justices." : "Parliament picks or approves some of the judges.");
  if (kind !== "party" && kind !== "interim" && (system.review || system.courts.some((c) => /constitutional (court|council|tribunal|chamber)/i.test(c.name)))) {
    link("courts", "parliament", "can strike down laws", "The highest court can strike down laws that break the constitution.");
  }
}

/** Seats as [name, seats], largest first, with what the source leaves out as the last group. */
export function groups({ parties, seats }: Pick<Government["chambers"][number], "parties" | "seats">, most = 5): { name: string; seats: number; known: boolean }[] {
  const named = parties.filter(([name]) => name !== "Other");
  const shown = named.slice(0, most).map(([name, n]) => ({ name, seats: n, known: true }));
  const others = [...named.slice(most), ...parties.filter(([name]) => name === "Other")].reduce((sum, p) => sum + p[1], 0);
  const empty = Math.max(0, seats - parties.reduce((sum, p) => sum + p[1], 0));
  return [
    ...shown,
    ...(others ? [{ name: "Others", seats: others, known: false }] : []),
    ...(empty ? [{ name: parties.length ? "Not listed or vacant" : "Parties not listed", seats: empty, known: false }] : []),
  ];
}

/** Every party of a country, largest first in each chamber, so that a party keeps its color in both. */
export const allParties = (chambers: Government["chambers"]) => [...new Set(chambers.flatMap((c) => groups(c).filter((g) => g.known).map((g) => g.name)))];

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Whether the next election, as "November 2026" or "2025", should have been held by now. */
export function due(next: string, now: Date): boolean {
  const year = /\b20\d\d\b/.exec(next)?.[0];
  if (!year) return false;
  const month = MONTHS.findIndex((m) => next.toLowerCase().includes(m));
  return new Date(+year, month < 0 ? 12 : month + 1, 1) <= now;
}

export type Dot = { x: number; y: number; group: number };

/** A half circle of seats, filled group by group from the left. One dot stands for `per` seats. */
export function halfCircle(seats: number[], most = 450): { dots: Dot[]; r: number; per: number } {
  const all = seats.reduce((a, b) => a + b, 0);
  const per = Math.max(1, Math.ceil(all / most));
  const counts = seats.map((n) => Math.max(n > 0 ? 1 : 0, Math.round(n / per)));
  const total = counts.reduce((a, b) => a + b, 0);
  const rows = Math.max(1, Math.min(10, Math.round(Math.sqrt(total / 4.5))));
  const inner = rows === 1 ? 0.85 : 0.38;
  const radii = Array.from({ length: rows }, (_, i) => (rows === 1 ? inner : inner + ((0.96 - inner) * i) / (rows - 1)));
  const length = radii.reduce((a, b) => a + b, 0);
  const each = radii.map((r) => Math.floor((total * r) / length));
  for (let left = total - each.reduce((a, b) => a + b, 0), i = rows - 1; left > 0; left--, i = (i - 1 + rows) % rows) each[i]++;
  const places = radii.flatMap((r, i) =>
    Array.from({ length: each[i] }, (_, k) => ({ r, angle: each[i] === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (each[i] - 1) })),
  );
  places.sort((a, b) => b.angle - a.angle || a.r - b.r);
  let group = 0, end = counts[0] ?? 0;
  const dots = places.map(({ r, angle }, i) => {
    while (i >= end && group < counts.length - 1) end += counts[++group];
    return { x: r * Math.cos(angle), y: -r * Math.sin(angle), group };
  });
  const gap = rows > 1 ? (0.96 - inner) / (rows - 1) : 1;
  const along = Math.min(...radii.map((r, i) => (each[i] > 1 ? (Math.PI * r) / (each[i] - 1) : 1)));
  return { dots, r: Math.min(0.075, gap * 0.42, along * 0.44), per };
}
