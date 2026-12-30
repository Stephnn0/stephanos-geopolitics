import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import codes from "../../backend/app/data/countries.csv?raw";
import { Flag, flagUrl, Involved } from "./flags";
import { resetTracker, useTracker } from "./state";

beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("every country has a flag stored in the app", () => {
  const iso2 = codes.trim().split("\n").slice(1).map((line) => line.split(",").find((f) => /^[A-Z]{2}$/.test(f))!);
  expect(iso2.length).toBeGreaterThan(200);
  expect(iso2.filter((code) => !flagUrl(code))).toEqual([]);
});

test("a flag is a picture without a name, because the country's name is beside it", () => {
  const { container } = render(<><Flag iso2="FR" /><Flag iso2="??" /></>);
  const pictures = container.querySelectorAll("img");
  expect(pictures).toHaveLength(1); // an unknown code draws nothing
  expect(pictures[0].alt).toBe("");
  expect(pictures[0].getAttribute("src")).toMatch(/fr.*svg/);
});

test("shows a flag and name for each country involved, which opens it", () => {
  render(<Involved countries={[{ iso3: "USA", iso2: "US", name: "United States" }, { iso3: "CUB", iso2: "CU", name: "Cuba" }]} />);
  expect(screen.getAllByRole("button").map((b) => b.textContent!.trim())).toEqual(["United States", "Cuba"]);
  act(() => screen.getByRole("button", { name: "Cuba" }).click());
  expect(renderHook(useTracker).result.current.selected).toBe("CUB");
});

test("a flag opens its country from any section", () => {
  const before = renderHook(useTracker).result.current;
  act(() => before.setSection("world"));
  render(<Involved countries={[{ iso3: "FRA", iso2: "FR", name: "France" }]} />);
  act(() => screen.getByRole("button", { name: "France" }).click());
  const { section, selected } = renderHook(useTracker).result.current;
  expect([section, selected]).toEqual(["monitor", "FRA"]);
});
