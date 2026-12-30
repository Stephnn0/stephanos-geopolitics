import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { flagEmoji, Involved } from "./flags";
import { resetTracker, useTracker } from "./state";

beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("flagEmoji", () => {
  expect(flagEmoji("FR")).toBe("🇫🇷");
  expect(flagEmoji("XK")).toBe("🇽🇰");
});

test("shows a flag and name for each country involved, which opens it", () => {
  render(<Involved countries={[{ iso3: "USA", iso2: "US", name: "United States" }, { iso3: "CUB", iso2: "CU", name: "Cuba" }]} />);
  expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["🇺🇸 United States", "🇨🇺 Cuba"]);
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
