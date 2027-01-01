import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Home } from "../sections/Home";
import { resetTracker, useTracker } from "../state";
import { source } from "./fixture";
import { forgetView } from "./Globe";

const score = { continent: "", score: 20, change: null, events: 50, conflicts: 9 };
const countries = [["USA", "US", "United States"], ["DEU", "DE", "Germany"], ["FRA", "FR", "France"]].map(([iso3, iso2, name]) => ({ iso3, iso2, name, ...score }));
let traits: Response | null;

beforeEach(() => {
  act(resetTracker);
  forgetView();
  traits = null;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/countries.geojson") return Response.json(source);
    if (url === "/api/traits") return traits ?? Response.json({ as_of: "2026-01-22", countries: {
      USA: { system: "presidential", structure: "federal" }, DEU: { system: "parliamentary", structure: "federal" }, FRA: { system: "semi", structure: "unitary" } } });
    return new Response("", { status: 404 });
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const open = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Home countries={countries} /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Filters" }));
  return within(screen.getByRole("region", { name: "Filters" }));
};
const names = (list: HTMLElement) => within(list).getAllByRole("button").map((b) => b.textContent!.trim());

test("choosing a system lists the countries that have it", async () => {
  const panel = await open();
  const presidential = await panel.findByRole("button", { name: /^Presidential republic/ });
  expect(panel.queryByRole("list", { name: "Matching countries" })).toBeNull();
  await userEvent.click(presidential);
  expect(presidential.getAttribute("aria-pressed")).toBe("true");
  expect(names(panel.getByRole("list", { name: "Matching countries" }))).toEqual(["United States"]);
  expect(panel.getByText("1 match")).toBeTruthy();
});

test("a second filter narrows the first, and Clear undoes both", async () => {
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: /^Federal or unitary/ }));
  await userEvent.click(await panel.findByRole("button", { name: /^Federal\b(?! or)/ }));
  expect(names(panel.getByRole("list", { name: "Matching countries" }))).toEqual(["Germany", "United States"]);
  await userEvent.click(panel.getByRole("button", { name: /^Political system/ }));
  await userEvent.click(panel.getByRole("button", { name: /^Parliamentary republic/ }));
  expect(names(panel.getByRole("list", { name: "Matching countries" }))).toEqual(["Germany"]);
  expect(screen.getByRole("button", { name: "Filters, 2 chosen" })).toBeTruthy();
  await userEvent.click(panel.getByRole("button", { name: "Clear" }));
  expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
});

test("a match can be found on the globe, and its card says its group", async () => {
  const panel = await open();
  await userEvent.click(await panel.findByRole("button", { name: /^Semi-presidential/ }));
  await userEvent.click(within(panel.getByRole("list", { name: "Matching countries" })).getByRole("button", { name: "France" }));
  expect(within(screen.getByRole("region", { name: "France" })).getByText("Semi-presidential republic")).toBeTruthy();
});

test("closing keeps the choice, also in another section", async () => {
  const panel = await open();
  await userEvent.click(await panel.findByRole("button", { name: /^Presidential republic/ }));
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("region", { name: "Filters" })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Filters, 1 chosen" }));
  const { setSection } = renderHook(useTracker).result.current;
  act(() => setSection("history"));
  expect(renderHook(useTracker).result.current.picked).toEqual({ system: ["presidential"] });
});

test("filters that cannot be loaded say so", async () => {
  traits = new Response("", { status: 503 });
  const panel = await open();
  expect(await panel.findByRole("button", { name: "Try again" })).toBeTruthy();
});
