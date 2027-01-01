import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { source } from "../../globe/fixture";
import { withQueries } from "../../withQueries";
import { ResourceSites } from "./ResourceSites";

let reply: Response;
beforeEach(() => {
  reply = Response.json({
    minerals: [[46, 2, "Salsigne", "gold, copper"], [47, 2, "Rouez", "gold"]],
    hydro: [[45, 6, "Grand Maison", 1800]], nuclear: [[51, 2.1, "Gravelines", 5460], [49.9, 0.6, "Paluel", 5320]], data: [[48.8, 2.3, "", null]],
  });
  vi.stubGlobal("fetch", async (url: string) => (url === "/countries.geojson" ? Response.json(source) : reply));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const show = () => render(<ResourceSites iso3="FRA" name="France" />, { wrapper: withQueries() });
const largest = () => within(screen.getByRole("region", { name: "Largest power plants shown" })).getAllByRole("button").map((b) => b.textContent);

test("each kind has a count, its power, and a switch", async () => {
  show();
  const nuclear = await screen.findByRole("button", { name: "2 Nuclear plants 11 GW" });
  expect(screen.getByRole("button", { name: "1 Data center" })).toBeTruthy();
  expect(largest()[0]).toContain("Gravelines");
  await userEvent.click(nuclear);
  expect(nuclear.getAttribute("aria-pressed")).toBe("false");
  expect(largest()).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "Show all" }));
  expect(largest()).toHaveLength(3);
});

test("a plant chosen from the list is named on the map", async () => {
  show();
  await userEvent.click(await screen.findByRole("button", { name: /^Paluel/ }));
  expect(screen.getByRole("status").textContent).toBe("Paluel Nuclear plant, 5.3 GW");
});

test("minerals are listed by number of deposits", async () => {
  show();
  const list = within(await screen.findByRole("region", { name: "Minerals" }));
  expect(list.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["gold 2", "copper 1"]);
});

test("a country without any, and a failure, say so", async () => {
  reply = Response.json({});
  show();
  expect(await screen.findByText(/are listed for France/)).toBeTruthy();
  cleanup();
  reply = new Response("", { status: 500 });
  show();
  expect(await screen.findByText(/unavailable/)).toBeTruthy();
});
