import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import type { CountryDetail, Fact, Headlines, TrackerEvent } from "../api";
import { resetTracker, useTracker } from "../state";
import { CountryPanel } from "./CountryPanel";

const event = (change: Partial<TrackerEvent> = {}): TrackerEvent => ({
  id: 1, added_at: "2026-12-25T12:00:00Z", iso3: "FRA", category: "protest", actor1: "FRANCE", actor2: "",
  place: "Paris, France", lat: 48.8, lon: 2.3, mentions: 10, url: "https://www.example.com/a",
  involved: [{ iso3: "FRA", iso2: "FR", name: "France" }], outlets: 1, ...change,
});
const detail = (change: Partial<CountryDetail> = {}): CountryDetail => ({
  iso3: "FRA", iso2: "FR", name: "France", continent: "Europe", score: 58.2, change: 9.1, events: 40, conflicts: 15,
  mix: { cooperation: 20, tension: 10, protest: 5, military: 0, sanctions: 1, violence: 4 },
  top_events: [event()], hostile: [], friendly: [], ...change,
});
const NO_HEADLINES: Headlines = { status: "unavailable", fetched_at: null, articles: [] };

/** Answers by path. A value may be a promise, to control when it arrives. */
let replies: Record<string, unknown>;
beforeEach(() => {
  act(resetTracker);
  replies = { "country/FRA": detail(), "country/FRA/headlines": NO_HEADLINES, "country/FRA/facts": [] };
  vi.stubGlobal("fetch", async (url: string) => {
    const path = url.replace("/api/", "").split("?")[0];
    if (!(path in replies)) return new Response("", { status: 503 });
    return new Response(JSON.stringify(await replies[path]));
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const panel = (iso3: string, c: QueryClient) => (
  <QueryClientProvider client={c}><CountryPanel iso3={iso3} name={iso3 === "FRA" ? "France" : "Germany"} /></QueryClientProvider>
);
const section = async (name: string) => within(await screen.findByRole("region", { name }));

test("header shows score and change", async () => {
  render(panel("FRA", client()));
  expect(await screen.findByText("58")).toBeTruthy();
  expect(screen.getByText(/\+9\.1/)).toBeTruthy();
});

test("a null score says so instead of showing 0", async () => {
  replies["country/FRA"] = detail({ score: null, change: null, events: 3 });
  const { container } = render(panel("FRA", client()));
  expect(await screen.findByText("Not enough data")).toBeTruthy();
  expect(container.querySelector(".score")).toBeNull();
});

test("switching from A to B never shows A's data under B's name", async () => {
  let arrive!: (d: CountryDetail) => void;
  replies["country/DEU"] = new Promise((r) => (arrive = r));
  const c = client();
  const { rerender } = render(panel("FRA", c));
  await screen.findByText("58");
  rerender(panel("DEU", c));
  expect(screen.getByRole("heading", { name: "Germany" })).toBeTruthy();
  expect(screen.queryByText("58")).toBeNull();
  await act(async () => arrive(detail({ iso3: "DEU", name: "Germany", score: 12 })));
  expect(await screen.findByText("12")).toBeTruthy();
});

test("mix lists every category with its count", async () => {
  render(panel("FRA", client()));
  const mix = await section("Event mix");
  expect(mix.getAllByRole("listitem")).toHaveLength(6);
  expect(mix.getByText("Diplomacy").closest("li")!.textContent).toContain("20");
});

test("headlines link out safely", async () => {
  replies["country/FRA/headlines"] = {
    status: "ok", fetched_at: "2026-12-25T12:00:00Z",
    articles: [{ title: "Talks resume", url: "https://news.example/a", domain: "news.example", seen_at: "2026-12-25T11:00:00Z" }],
  };
  render(panel("FRA", client()));
  const link = await (await section("Headlines")).findByRole("link", { name: "Talks resume" });
  expect(link.getAttribute("rel")).toBe("noopener noreferrer");
});

test("unavailable headlines point to the source links", async () => {
  render(panel("FRA", client()));
  expect(await screen.findByText("Headlines are unavailable right now. Source links below still work.")).toBeTruthy();
});

test("slow headlines do not hold up the rest", async () => {
  replies["country/FRA/headlines"] = new Promise(() => {});
  render(panel("FRA", client()));
  expect(await screen.findByText("58")).toBeTruthy();
  expect((await section("Headlines")).getByText(/Loading/)).toBeTruthy();
});

test("event text names actors, category and place, with the source as a link", async () => {
  render(panel("FRA", client()));
  const events = await section("Top events");
  expect(events.getByText("France → Unknown: Protest, Paris, France")).toBeTruthy();
  expect(events.getByRole("button", { name: "France" }).querySelector("img.flag")).toBeTruthy();
  expect(events.getByRole("link", { name: "example.com" }).getAttribute("href")).toBe("https://www.example.com/a");
});

test("a javascript: URL is plain text", async () => {
  replies["country/FRA"] = detail({ top_events: [event({ url: "javascript:alert(1)" })] });
  render(panel("FRA", client()));
  const events = await section("Top events");
  expect(events.getByText("javascript:alert(1)")).toBeTruthy();
  expect(events.queryByRole("link")).toBeNull();
});

test("no categories selected is explained", async () => {
  replies["country/FRA"] = detail({ top_events: [] });
  render(panel("FRA", client()));
  expect((await section("Top events")).getByText("No events match the selected categories.")).toBeTruthy();
});

test("relations list both ends and open the other country", async () => {
  replies["country/FRA"] = detail({
    hostile: [{ iso3: "RUS", iso2: "RU", name: "Russia", events: 12, avg_goldstein: -4.2 }],
    friendly: [{ iso3: "DEU", iso2: "DE", name: "Germany", events: 30, avg_goldstein: 3.1 }],
  });
  render(panel("FRA", client()));
  const relations = await section("Relations");
  expect(relations.getByText("\u22124.2")).toBeTruthy();
  act(() => relations.getByRole("button", { name: "Russia" }).click());
  expect(renderHook(useTracker).result.current.selected).toBe("RUS");
});

test("facts always show their year", async () => {
  replies["country/FRA/facts"] = [{ label: "Population", value: 68_551_653, unit: "people", year: 2024 }] satisfies Fact[];
  render(panel("FRA", client()));
  const facts = await section("Key facts");
  expect(await facts.findByText("68.6 million")).toBeTruthy();
  expect(facts.getByText("2024")).toBeTruthy();
});

test("no facts and failed facts read differently", async () => {
  const { unmount } = render(panel("FRA", client()));
  expect(await screen.findByText("The World Bank has no figures for this country.")).toBeTruthy();
  unmount();
  delete replies["country/FRA/facts"];
  render(panel("FRA", client()));
  expect(await screen.findByText("Key facts are unavailable right now.")).toBeTruthy();
});

test("takes focus when it opens and gives it back when it closes", async () => {
  const opener = document.body.appendChild(document.createElement("button"));
  opener.focus();
  const { unmount } = render(panel("FRA", client()));
  expect(document.activeElement).toBe(screen.getByRole("dialog", { name: "France" }));
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

test("it covers the page, so it is a modal dialog", () => {
  render(panel("FRA", client()));
  expect(screen.getByRole("dialog", { name: "France" }).getAttribute("aria-modal")).toBe("true");
});

test("the header names the level and counts good and bad news", async () => {
  render(panel("FRA", client()));
  expect((await screen.findByText("58")).closest("header")!.textContent).toMatch(/Very high tension.*15 bad, 25 good/);
});

test("an event is marked as good or bad news, in words too", async () => {
  replies["country/FRA"] = detail({ top_events: [event(), event({ id: 2, category: "cooperation" })] });
  render(panel("FRA", client()));
  const rows = (await section("Top events")).getAllByRole("listitem");
  expect(rows.map((r) => r.getAttribute("data-mood"))).toEqual(["bad", "good"]);
  expect(rows[0].textContent).toContain("Bad news");
  expect(rows[1].textContent).toContain("Good news");
});

test("a top event carried by one outlet says so", async () => {
  render(panel("FRA", client()));
  expect((await section("Top events")).getByText("1 outlet so far")).toBeTruthy();
});

test("a country can be watched and given signposts", async () => {
  Object.assign(replies, { watch: ["FRA"], signposts: [] });
  render(panel("FRA", client()));
  expect((await screen.findByRole("button", { name: "Watch" })).getAttribute("aria-pressed")).toBe("true");
  expect((await section("Signposts")).getByRole("button", { name: "Add signpost" })).toBeTruthy();
});

test("key facts lead to a comparison", async () => {
  render(panel("FRA", client()));
  act(() => screen.getByRole("button", { name: "Compare with other countries" }).click());
  const { worldView, compared } = renderHook(useTracker).result.current;
  expect([worldView, compared]).toEqual(["compare", ["FRA"]]);
});

test("a relation can be opened as a pair", async () => {
  replies["country/FRA"] = detail({ hostile: [{ iso3: "RUS", iso2: "RU", name: "Russia", events: 12, avg_goldstein: -4.2 }] });
  render(panel("FRA", client()));
  const relations = await section("Relations");
  act(() => relations.getByRole("button", { name: "History with Russia" }).click());
  const { section: open, pair } = renderHook(useTracker).result.current;
  expect([open, pair]).toEqual(["world", ["FRA", "RUS"]]);
});
