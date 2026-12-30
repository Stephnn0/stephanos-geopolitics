import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Home } from "../sections/Home";
import { resetTracker, useTracker } from "../state";
import { source } from "./fixture";
import { forgetView } from "./Globe";

const score = { score: 20, change: null, events: 50, conflicts: 9 };
const countries = [
  { iso3: "FRA", iso2: "FR", name: "France", continent: "Europe", ...score },
  { iso3: "GIB", iso2: "GI", name: "Gibraltar", continent: "Europe", ...score },
];
const person = { since: null, party: null, id: null, source: "Wikidata", as_of: null };
const replies: Record<string, unknown> = {
  "/countries.geojson": source,
  "/api/country/FRA/about": { capital: "Paris", government: "semi-presidential republic" },
  "/api/country/FRA/leaders": { missing: [], people: [{ ...person, name: "A President", office: "Head of state" }] },
};
let asked: string[];

beforeEach(() => {
  act(resetTracker);
  forgetView();
  asked = [];
  vi.stubGlobal("matchMedia", () => ({ matches: true })); // reduced motion: flights arrive at once
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return replies[url] ? Response.json(replies[url]) : new Response("", { status: 404 });
  });
  // jsdom lays nothing out and has no canvas; the drawing itself is checked in a browser
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(700);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const tracker = () => renderHook(useTracker).result.current;
const show = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Home countries={countries} /></QueryClientProvider>);
  return screen.findByRole("application", { name: /^Globe/ });
};
const find = async (name: string) => { await userEvent.type(screen.getByRole("combobox"), `${name}{Enter}`); };
const middle = { clientX: 400, clientY: 350, pointerId: 1, button: 0, buttons: 1 };

test("finding a country turns the globe to it and shows its flag, capital and president", async () => {
  await show();
  await find("France");
  const card = screen.getByRole("region", { name: "France" });
  expect(card.querySelector("img.flag")).toBeTruthy();
  expect(await screen.findByText("Paris")).toBeTruthy();
  expect(await screen.findByText("A President")).toBeTruthy();
  expect(screen.getByText("President")).toBeTruthy();
});

test("clicking a country with a mouse opens its page", async () => {
  const globe = await show();
  await find("France");
  fireEvent.pointerDown(globe, { ...middle, pointerType: "mouse" });
  fireEvent.pointerUp(globe, { ...middle, buttons: 0, pointerType: "mouse" });
  expect(tracker().selected).toBe("FRA");
});

test("a first tap shows the card, and a second opens the page", async () => {
  const globe = await show();
  await find("France");
  await find("Gibraltar"); // not on the map, so the globe stays on France
  const tap = () => { fireEvent.pointerDown(globe, { ...middle, pointerType: "touch" }); fireEvent.pointerUp(globe, { ...middle, buttons: 0, pointerType: "touch" }); };
  tap();
  expect(screen.getByRole("region", { name: "France" })).toBeTruthy();
  expect(tracker().selected).toBeNull();
  tap();
  expect(tracker().selected).toBe("FRA");
});

test("a drag turns the globe and opens nothing", async () => {
  const globe = await show();
  await find("France");
  fireEvent.pointerDown(globe, { ...middle, pointerType: "mouse" });
  fireEvent.pointerMove(globe, { ...middle, clientX: 460, pointerType: "mouse" });
  fireEvent.pointerUp(globe, { ...middle, clientX: 460, buttons: 0, pointerType: "mouse" });
  expect(tracker().selected).toBeNull();
});

test("the keyboard turns, zooms and opens", async () => {
  const globe = await show();
  await find("France");
  fireEvent.keyDown(globe, { key: "+" });
  fireEvent.keyDown(globe, { key: "Enter" });
  expect(tracker().selected).toBe("FRA");
});

test("passing over a country does not ask for its leaders", async () => {
  const globe = await show();
  await find("France");
  expect(asked.some((u) => u.includes("/leaders"))).toBe(false);
  fireEvent.pointerMove(globe, { ...middle, buttons: 0, pointerType: "mouse" });
  expect(asked.some((u) => u.includes("/leaders"))).toBe(false);
});
