import { act, renderHook } from "@testing-library/react";
import { useRead } from "./progress";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test("marking a lesson is remembered, and can be undone", () => {
  const first = renderHook(useRead);
  act(() => first.result.current.toggle("states"));
  expect(first.result.current.read).toEqual(["states"]);
  first.unmount();
  const again = renderHook(useRead);
  expect(again.result.current.read).toEqual(["states"]);
  act(() => again.result.current.toggle("states"));
  expect(again.result.current.read).toEqual([]);
});

test("damaged or blocked storage reads as nothing read", () => {
  localStorage.setItem("lessons-read", "{oops");
  expect(renderHook(useRead).result.current.read).toEqual([]);
  localStorage.setItem("lessons-read", "5");
  expect(renderHook(useRead).result.current.read).toEqual([]);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  const { result } = renderHook(useRead);
  act(() => result.current.toggle("states"));
  expect(result.current.read).toEqual(["states"]); // still works until the page closes
});
