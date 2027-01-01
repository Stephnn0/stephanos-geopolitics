import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { geoArea } from "d3-geo";
import { source } from "../../globe/fixture";
import { withQueries } from "../../withQueries";
import { claim } from "../map/draw";
import { PlacesMap } from "./PlacesMap";
import { readLands } from "../../globe/shapes";
import { readTerrain, touches } from "./terrain";
import raw from "../../../public/terrain.json?raw";

const places = { cities: [[48.87, 2.33, "Paris", 9_904_000, true], [45.77, 4.83, "Lyon", 1_423_000, false]], peaks: [[45.8, 6.9, "Mont Blanc", 4808]] };
let withTerrain: boolean;
beforeEach(() => {
  withTerrain = false; // large, so only where it is needed
  vi.stubGlobal("fetch", async (url: string) => (url === "/terrain.json" && withTerrain ? Response.json(JSON.parse(raw)) : url === "/countries.geojson" ? Response.json(source) : url.endsWith("/places") ? Response.json(places) : new Response("", { status: 503 })));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test("a city chosen from the list is told on the map", async () => {
  render(<PlacesMap iso3="FRA" name="France" />, { wrapper: withQueries() });
  await userEvent.click(await screen.findByRole("button", { name: /^Paris/ }, { timeout: 4000 }));
  await screen.findByText("Capital, 9.9M people in and around it", {}, { timeout: 4000 });
  expect(screen.getByRole("status").textContent).toBe("Paris Capital, 9.9M people in and around it");
  expect(screen.getByRole("application", { name: /Map of France/ })).toBeTruthy();
});

test("what is on the map can be switched off, and France has no switch for deserts", async () => {
  withTerrain = true;
  render(<PlacesMap iso3="FRA" name="France" />, { wrapper: withQueries() });
  await screen.findByRole("button", { name: "Cities" });
  await screen.findByRole("button", { name: "Rivers" }, { timeout: 4000 });
  const switches = within(screen.getByRole("list", { name: "Shown on the map" }));
  expect(switches.getAllByRole("button").map((b) => b.textContent!.trim())).toEqual(["Cities", "Peaks", "Lakes", "Rivers", "Mountains"]);
  await userEvent.click(switches.getByRole("button", { name: "Rivers" }));
  expect(switches.getByRole("button", { name: "Rivers" }).getAttribute("aria-pressed")).toBe("false");
});

test("a country has the terrain that lies in it, small or large", () => {
  const terrain = readTerrain(JSON.parse(raw));
  const lands = readLands(source);
  const has = (iso3: string) => terrain.filter((t) => touches(t, lands.find((l) => l.iso3 === iso3)!)).map((t) => t.key);
  expect(has("FRA")).toEqual(["mountains", "rivers", "lakes"]);
  expect(has("CHL")).toContain("desert");
  expect(has("EGY")).toContain("desert");
  expect(has("MCO")).toEqual([]);
});

test("no shape of the bundled terrain is turned inside out", () => {
  const terrain = readTerrain(JSON.parse(raw));
  for (const kind of terrain) {
    expect(kind.shapes.length, kind.key).toBeGreaterThan(50);
    if (!kind.line) for (const s of kind.shapes) expect(geoArea(s.shape)).toBeLessThan(1);
  }
});

test("a name is written only where nothing else is", () => {
  const taken = [{ left: 0, right: 10, top: 0, bottom: 10 }];
  expect(claim(taken, { left: 5, right: 20, top: 5, bottom: 15 })).toBe(false);
  expect(claim(taken, { left: 11, right: 20, top: 0, bottom: 10 })).toBe(true);
  expect(taken).toHaveLength(2);
});
