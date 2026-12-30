import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BLOCKS } from "../blocks";
import { Home } from "../sections/Home";
import { resetTracker, useTracker } from "../state";

const score = { score: 20, change: null, events: 50, conflicts: 9 };
const KEN = { iso3: "KEN", iso2: "KE", name: "Kenya", continent: "Africa", ...score };
const ETH = { iso3: "ETH", iso2: "ET", name: "Ethiopia", continent: "Africa", ...score };
const REU = { iso3: "REU", iso2: "RE", name: "Reunion", continent: "Africa", ...score, events: 0 };
const FRA = { iso3: "FRA", iso2: "FR", name: "France", continent: "Europe", ...score };
const about = {
  ...KEN, as_of: "2026-01-22", long_name: "Republic of Kenya", government: "presidential republic", capital: "Nairobi",
  founded: "12 December 1963 (from the UK)", background: "Trade centers existed.\nThen came independence.",
  blocks: Object.fromEntries(BLOCKS.map((b) => [b.key, b.key === "geography" ? [["Neighbours", "Ethiopia 867 km"], ["Climate", "tropical"]] : b.key === "technology" ? [] : [[`${b.label} fact`, "text"]]])),
};
const person = { since: null, party: null, id: null, source: "CIA World Leaders", as_of: "2025-08-08" };
const leaders = {
  fetched_at: "2026-12-29T00:00:00Z", stale: false, missing: [],
  people: [
    { ...person, name: "William Ruto", office: "Head of state and government", since: "2022-09-13", party: "UDA", id: "Q1", source: "Wikidata", as_of: null },
    { ...person, name: "Kithure Kindiki", office: "Deputy President" },
  ],
};
let replies: Record<string, unknown>;
let asked: string[];
const go = (name: string) => userEvent.click(screen.getByRole("tab", { name }));
const chosen = () => screen.getByRole("tab", { selected: true }).textContent;

beforeEach(() => {
  act(resetTracker);
  asked = [];
  replies = { "/api/country/KEN/about": about, "/api/country/KEN/leaders": leaders };
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    const body = replies[url.split("?")[0]];
    if (body === null) return new Response("", { status: 404 });
    return body ? Response.json(body) : new Response("", { status: 503 });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const tracker = () => renderHook(useTracker).result.current;
const show = (iso3?: string) => {
  const { openPage } = tracker();
  if (iso3) act(() => openPage(iso3));
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Home countries={[KEN, ETH, REU, FRA]} /></QueryClientProvider>);
};

test("a page opens with the form of government, founding and capital", async () => {
  show("KEN");
  expect(await screen.findByText("Republic of Kenya")).toBeTruthy();
  const summary = within(screen.getByRole("group", { name: "At a glance" }));
  expect(summary.getByText("Presidential republic")).toBeTruthy();
  expect(summary.getByText("Nairobi")).toBeTruthy();
  expect(summary.getByText("12 December 1963 (from the UK)")).toBeTruthy();
});

test("the people who run it come with their office, date and source", async () => {
  show("KEN");
  await go("People");
  const people = within(await screen.findByRole("region", { name: "Who runs it" }));
  expect((await people.findAllByRole("listitem")).map((li) => li.textContent)).toEqual([
    expect.stringMatching(/William Ruto.*Head of state and government.*UDA.*since 13 Sep 2022/),
    expect.stringMatching(/Kithure Kindiki.*Deputy President.*listed on 8 Aug 2025/),
  ]);
  expect(people.getByText(/Only 2 could be confirmed/)).toBeTruthy();
});

test("every tab shows only its own part", async () => {
  show("KEN");
  await screen.findByText("Republic of Kenya");
  expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Overview", "Latest news", "Main events", "People", "Sources", ...BLOCKS.map((b) => b.label)]);
  for (const b of BLOCKS) {
    await go(b.label);
    expect(within(screen.getByRole("tabpanel", { name: b.label })).getByText(b.about)).toBeTruthy();
    expect(screen.queryByText("Republic of Kenya")).toBeNull();
  }
  await go("Technology");
  expect(screen.getByText(/No facts/)).toBeTruthy();
  await go("History");
  expect(screen.getByText("Then came independence.")).toBeTruthy();
  await go("Sources");
  expect(screen.getByRole("region", { name: "Country facts" }).textContent).toMatch(/Factbook.*22 Jan 2026/);
});

test("a tab asks for its data only when it is opened", async () => {
  show("KEN");
  await screen.findByText("Republic of Kenya");
  expect(asked.some((u) => /headlines|leaders|past/.test(u))).toBe(false);
  await go("Latest news");
  expect(asked.some((u) => u.includes("headlines"))).toBe(true);
});

test("arrow keys move between the tabs, and around the ends", async () => {
  show("KEN");
  await go("Overview");
  await userEvent.keyboard("{ArrowRight}");
  expect([chosen(), document.activeElement!.textContent]).toEqual(["Latest news", "Latest news"]);
  await userEvent.keyboard("{Home}{ArrowLeft}");
  expect([chosen(), document.activeElement!.textContent]).toEqual(["Relationships", "Relationships"]);
});

test("a neighbour opens on the same tab", async () => {
  show("KEN");
  await go("Geography");
  await userEvent.click(await screen.findByRole("button", { name: /Ethiopia/ }));
  expect([tracker().selected, chosen()]).toEqual(["ETH", "Geography"]);
});

test("a page without stored facts still shows the live parts", async () => {
  replies["/api/country/REU/about"] = null;
  show("REU");
  expect(await screen.findByText(/no stored facts/i)).toBeTruthy();
  expect(screen.getByRole("heading", { name: /Reunion/ })).toBeTruthy();
});

test("facts that fail to load are not mistaken for no facts", async () => {
  show("REU");
  expect(await screen.findByText(/facts are unavailable right now/i)).toBeTruthy();
});

test("leaders that cannot be loaded are said to be unavailable", async () => {
  delete replies["/api/country/KEN/leaders"];
  show("KEN");
  await go("People");
  expect(await screen.findByText(/unavailable right now/, { selector: ".leaders p" })).toBeTruthy();
});
