import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Home } from "../sections/Home";
import { resetTracker, useTracker } from "../state";
import { source } from "./fixture";
import { forgetView } from "./Globe";

const score = { continent: "", score: 20, change: null, events: 50, conflicts: 9 };
const countries = [["USA", "US", "United States"], ["DEU", "DE", "Germany"], ["FRA", "FR", "France"]].map(([iso3, iso2, name]) => ({ iso3, iso2, name, ...score }));
const metrics = [
  { key: "gdp", block: "economics", label: "Size of economy", unit: "US$" },
  { key: "stability", block: "security", label: "Political stability", unit: "index" },
];
let asked: string[];
let fail: boolean;

beforeEach(() => {
  act(resetTracker);
  forgetView();
  asked = [];
  fail = false;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    if (url === "/countries.geojson") return Response.json(source);
    if (url === "/api/traits") return Response.json({ as_of: "2026-01-22", countries: { USA: { structure: "federal" }, DEU: { structure: "federal" }, FRA: { structure: "unitary" } } });
    const metric = metrics.find((m) => url === `/api/rankings/${m.key}`);
    if (!metric || fail) return new Response("", { status: 503 });
    const values = metric.key === "gdp" ? [30e12, 6e12, 4e12] : [0.1, 0.7, -0.4];
    return Response.json({ fetched_at: "2026-12-29T00:00:00Z", stale: false, metrics, metric,
      countries: countries.map((c, i) => ({ ...c, value: values[i], year: 2025, rank: 1 + values.filter((v) => v > values[i]).length })).sort((a, b) => a.rank - b.rank) });
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Home countries={countries} /></QueryClientProvider>);
const tracker = () => renderHook(useTracker).result.current;
const list = async (name: string) => within(await screen.findByRole("list", { name })).getAllByRole("button").map((b) => b.textContent!.replace(/\s+/g, " "));

test("the ranking is asked for only when it is opened, and closes back to the globe", async () => {
  show();
  expect(asked.some((u) => u.includes("rankings"))).toBe(false);
  await userEvent.click(screen.getByRole("button", { name: "Rankings" }));
  expect(await list("Size of economy")).toEqual(["1United States$30 trillion", "2Germany$6 trillion", "3France$4 trillion"]);
  await userEvent.keyboard("{Escape}");
  await userEvent.click(screen.getByRole("button", { name: "Close rankings" }));
  expect(tracker().layer).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Rankings" }));
});

test("another figure ranks again, and the card of a country says its place", async () => {
  show();
  await userEvent.click(screen.getByRole("button", { name: "Rankings" }));
  await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Figure" }), "stability");
  expect((await list("Political stability"))[0]).toContain("Germany");
  await userEvent.click(within(screen.getByRole("list", { name: "Political stability" })).getByRole("button", { name: /France/ }));
  expect(within(screen.getByRole("region", { name: "France" })).getByText("Political stability: \u22120.40, 3rd of 3")).toBeTruthy();
});

test("filters narrow a ranking, and the places stay those in the world", async () => {
  const t = tracker();
  act(() => { t.togglePicked("structure", "unitary"); t.goTo({ section: "globe", layer: "rankings" }); });
  show();
  await screen.findByText(/^Only Unitary/);
  expect(await list("Size of economy")).toEqual(["3France$4 trillion"]);
  await userEvent.click(screen.getByRole("button", { name: "Show all" }));
  expect(await list("Size of economy")).toHaveLength(3);
});

test("a ranking that cannot be loaded can be tried again", async () => {
  fail = true;
  show();
  await userEvent.click(screen.getByRole("button", { name: "Rankings" }));
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(asked.filter((u) => u.includes("rankings"))).toHaveLength(2);
});
