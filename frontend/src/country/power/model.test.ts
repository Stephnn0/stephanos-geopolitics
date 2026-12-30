import type { Government, Leader } from "../../api";
import { system } from "./fixture";
import { allParties, due, groups, halfCircle, type NodeId, picture } from "./model";

const person = (office: string, name: string): Leader => ({ name, office, since: null, party: null, id: null, source: "", as_of: null });
const ids = (p: ReturnType<typeof picture>) => p.nodes.map((n) => n.id);
const between = (p: ReturnType<typeof picture>, from: NodeId, to: NodeId) => p.links.filter((l) => l.from === from && l.to === to).map((l) => l.label);
const say = (p: ReturnType<typeof picture>, id: NodeId) => p.nodes.find((n) => n.id === id)?.say;

test("the United States: one leader, a deputy, and three branches that hold each other back", () => {
  const p = picture("USA", system, [person("Head of state and government", "A"), person("Vice President of the United States", "B"), person("United States Secretary of State", "C")]);
  expect(ids(p)).toEqual(["state", "deputy", "cabinet", "parliament", "courts", "voters"]);
  expect(p.nodes[0].person?.name).toBe("A");
  expect(p.nodes[1]).toMatchObject({ title: "Vice President", person: { name: "B" } });
  expect(p.ministers.map((m) => m.name)).toEqual(["C"]);
  expect(between(p, "voters", "state")).toEqual(["elect, by state"]);
  expect(between(p, "state", "parliament")).toEqual(["can veto laws"]);
  expect(between(p, "courts", "parliament")).toEqual(["can strike down laws"]);
  expect(between(p, "parliament", "courts")).toEqual(["confirms judges"]);
});

test("Spain: a ceremonial king, and a leader who depends on parliament", () => {
  const p = picture("ESP", { ...system, kind: "crown", state: "King", government: "President of the Government", chosen_by: null, deputy: false }, [
    person("Head of state", "Felipe"), person("Head of government", "Pedro"), person("First Vice President of the Government and Minister of Treasury", "M"),
  ]);
  expect(say(p, "state")).toBe("ceremonial");
  expect(say(p, "government")).toBe("leads");
  expect(p.nodes.find((n) => n.id === "deputy")?.title).toBe("First Vice President of the Government");
  expect(between(p, "government", "deputy")).toHaveLength(1);
  expect(between(p, "voters", "state")).toEqual([]);
  expect(between(p, "parliament", "government")).toEqual(["backs or dismisses"]);
});

test("a president elected by voters beside a prime minister has limited powers, not none", () => {
  const p = (chosen_by: Government["chosen_by"]) => picture("AUT", { ...system, kind: "parliamentary", government: "Chancellor", chosen_by });
  expect(say(p("voters"), "state")).toBe("limited");
  expect(say(p("parliament"), "state")).toBe("ceremonial");
});

test("a party, a cleric or a ruler stands above the elected offices", () => {
  const china = picture("CHN", { ...system, kind: "party", government: "Premier", above: { name: "Party", text: "" }, chambers: [{ ...system.chambers[0], direct: 0, indirect: 100 }] });
  expect(between(china, "above", "parliament")).toEqual(["controls"]);
  expect(between(china, "voters", "parliament")).toEqual([]);
  expect(between(china, "courts", "parliament")).toEqual([]);
  const iran = picture("IRN", { ...system, kind: "clergy", state: "Supreme Leader", government: "President", above: { name: "Assembly of Experts", text: "" } });
  expect(between(iran, "voters", "government")).toEqual(["elect"]);
  expect(between(iran, "voters", "state")).toEqual([]);
  const saudi = picture("SAU", { ...system, kind: "ruler", state: "King", government: "Prime Minister", chambers: [{ ...system.chambers[0], direct: 0, appointed: 100 }] });
  expect(say(saudi, "state")).toBe("leads");
  expect(between(saudi, "state", "parliament")).toEqual(["appoints members"]);
  expect(between(saudi, "government", "cabinet")).toHaveLength(1);
});

test("a realm has a governor-general, and a country without courts has no lines to them", () => {
  const p = picture("CAN", { ...system, kind: "realm", state: "King", government: "Prime Minister", chosen_by: null, deputy: false, courts: [] });
  expect(ids(p)).toContain("governor");
  expect(p.links.some((l) => l.to === "courts" || l.from === "courts")).toBe(false);
});

test("exceptional rule draws no elections", () => {
  const p = picture("MLI", { ...system, kind: "interim", government: "Prime Minister" });
  expect(p.links.some((l) => l.from === "voters")).toBe(false);
});

test("groups keep the largest parties and say what is not listed", () => {
  expect(groups(system.chambers[0])).toEqual([
    { name: "Red", seats: 53, known: true }, { name: "Blue", seats: 45, known: true }, { name: "Not listed or vacant", seats: 2, known: false },
  ]);
  expect(groups({ seats: 10, parties: [["A", 5, null], ["B", 3, null], ["Other", 2, null]] }, 1)).toEqual([{ name: "A", seats: 5, known: true }, { name: "Others", seats: 5, known: false }]);
  expect(groups({ seats: 9, parties: [] })).toEqual([{ name: "Parties not listed", seats: 9, known: false }]);
});

test("a party has one place across both chambers", () => {
  const second = { ...system.chambers[0], parties: [["Blue", 60, null], ["Green", 40, null]] as [string, number, null][] };
  expect(allParties([system.chambers[0], second])).toEqual(["Red", "Blue", "Green"]);
});

test("two people who share an office take a plural", () => {
  const p = picture("AND", { ...system, kind: "parliamentary", state: "Co-princes", government: "Prime Minister", chosen_by: null });
  expect(p.links.map((l) => l.text)).toContain("The co-princes formally appoint the prime minister, following parliament's choice.");
});

test("an empty presidency under exceptional rule holds no power", () => {
  const p = picture("HTI", { ...system, kind: "interim", government: "Prime Minister" }, [person("Head of government", "A")]);
  expect([say(p, "state"), say(p, "government")]).toEqual(["shares", "leads"]);
});

test("an election is due once its month, or year, is over", () => {
  const now = new Date(2026, 11, 30);
  expect(["November 2026", "8 February 2026", "2025", "December 2026", "2026", "June 2029", ""].map((n) => due(n, now))).toEqual([true, true, true, false, false, false, false]);
});

test("the half circle has one dot per seat, or fewer when there are too many", () => {
  for (const n of [1, 7, 14, 100, 435]) expect(halfCircle([n]).dots).toHaveLength(n);
  const { dots } = halfCircle([53, 45, 2]);
  expect([0, 1, 2].map((g) => dots.filter((d) => d.group === g).length)).toEqual([53, 45, 2]);
  expect(dots.every((d) => Math.hypot(d.x, d.y) <= 1 && d.y <= 1e-9)).toBe(true);
  expect(halfCircle([3000])).toMatchObject({ per: 7 });
});
