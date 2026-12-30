import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import type { Unusual } from "../api";
import { resetTracker, useTracker } from "../state";
import { UnusualToday } from "./UnusualToday";

beforeEach(() => act(resetTracker));
afterEach(cleanup);
const show = (change: Partial<Unusual> = {}) =>
  render(<UnusualToday data={{ ready: true, days: 9, needed: 7, countries: [], ...change }} />);
const china = { iso3: "CHN", iso2: "CN", name: "China", conflicts: 60, normal: 20, times: 3 };

test("says how much history it still needs", () => {
  show({ ready: false, days: 4 });
  expect(screen.getByText(/Learning what is normal: 4 of 7 days/)).toBeTruthy();
});

test("a quiet day says so", () => {
  show();
  expect(screen.getByText("Nothing unusual today.")).toBeTruthy();
});

test("a flagged country shows its count against its own normal, and opens", () => {
  show({ countries: [china] });
  const row = screen.getByRole("button", { name: /China/ });
  expect(row.textContent).toContain("3× normal");
  expect(row.textContent).toContain("60 conflict events, usually 20");
  act(() => row.click());
  expect(renderHook(useTracker).result.current.selected).toBe("CHN");
});

test("a country that is usually silent has no multiple", () => {
  show({ countries: [{ ...china, normal: 0, times: null }] });
  expect(screen.getByRole("listitem").textContent).toContain("Usually none");
});

test("shows nothing until the answer arrives", () => {
  expect(render(<UnusualToday data={undefined} />).container.textContent).toBe("");
});
