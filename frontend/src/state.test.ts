import { act, renderHook } from "@testing-library/react";
import { CATEGORIES } from "./categories";
import { resetTracker, useTracker } from "./state";

beforeEach(() => act(resetTracker));

test("starts at 24h, every category on, nothing selected", () => {
  const { result } = renderHook(useTracker);
  expect(result.current.window).toBe("24h");
  expect(result.current.categories).toEqual(CATEGORIES.map((c) => c.key));
  expect(result.current.selected).toBeNull();
});

test("toggling keeps the fixed category order", () => {
  const { result } = renderHook(useTracker);
  act(() => result.current.toggleCategory("violence"));
  expect(result.current.categories).not.toContain("violence");
  act(() => result.current.toggleCategory("violence"));
  expect(result.current.categories).toEqual(CATEGORIES.map((c) => c.key));
});

test("every component sees the same state, and flying also selects", () => {
  const a = renderHook(useTracker);
  const b = renderHook(useTracker);
  act(() => a.result.current.setWindow("7d"));
  act(() => a.result.current.flyTo("FRA"));
  expect(b.result.current.window).toBe("7d");
  expect(b.result.current.selected).toBe("FRA");
  const first = b.result.current.flight;
  act(() => a.result.current.flyTo("FRA")); // asking again flies again
  expect(b.result.current.flight).not.toBe(first);
  act(() => a.result.current.select(null));
  expect(b.result.current.selected).toBeNull();
});
