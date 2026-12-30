import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BLOCKS } from "../blocks";
import { Countries } from "../sections/Countries";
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

beforeEach(() => {
  act(resetTracker);
  replies = { "/api/country/KEN/about": about, "/api/country/KEN/leaders": leaders };
  vi.stubGlobal("fetch", async (url: string) => {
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
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Countries countries={[KEN, ETH, REU, FRA]} /></QueryClientProvider>);
};

test("every country is listed by continent, with or without news, and opens its page", async () => {
  show();
  expect(within(screen.getByRole("region", { name: "Africa" })).getAllByRole("button").map((b) => b.textContent)).toEqual([
    expect.stringContaining("Ethiopia"), expect.stringContaining("Kenya"), expect.stringContaining("Reunion"),
  ]);
  await userEvent.click(screen.getByRole("button", { name: /Kenya/ }));
  expect(tracker().page).toBe("KEN");
});

test("typing narrows the list, ignoring accents", async () => {
  show();
  await userEvent.type(screen.getByRole("searchbox", { name: "Find a country" }), "réun");
  expect(screen.getByRole("button", { name: /Reunion/ })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Europe" })).toBeNull();
  await userEvent.type(screen.getByRole("searchbox"), "zzz");
  expect(screen.getByText("No country matches.")).toBeTruthy();
});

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
  const people = within(await screen.findByRole("region", { name: "Who runs it" }));
  expect((await people.findAllByRole("listitem")).map((li) => li.textContent)).toEqual([
    expect.stringMatching(/William Ruto.*Head of state and government.*UDA.*since 13 Sep 2022/),
    expect.stringMatching(/Kithure Kindiki.*Deputy President.*listed on 8 Aug 2025/),
  ]);
  expect(people.getByText(/Only 2 could be confirmed/)).toBeTruthy();
});

test("all eight blocks are on the page and in its trail", async () => {
  show("KEN");
  await screen.findByText("Republic of Kenya");
  const trail = within(screen.getByRole("navigation", { name: "Building blocks" }));
  for (const b of BLOCKS) {
    expect(screen.getByRole("region", { name: b.label })).toBeTruthy();
    expect(trail.getByRole("button", { name: b.label })).toBeTruthy();
  }
  expect(within(screen.getByRole("region", { name: "Technology" })).getByText(/No facts/)).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "History" })).getByText("Then came independence.")).toBeTruthy();
});

test("a neighbour opens its own page", async () => {
  show("KEN");
  await userEvent.click(await screen.findByRole("button", { name: /Ethiopia/ }));
  expect(tracker().page).toBe("ETH");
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
  expect(await screen.findByText(/unavailable right now/, { selector: ".leaders p" })).toBeTruthy();
});
