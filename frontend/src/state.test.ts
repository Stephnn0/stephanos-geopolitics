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

test("every component sees the same state", () => {
  const a = renderHook(useTracker);
  const b = renderHook(useTracker);
  act(() => a.result.current.setWindow("7d"));
  act(() => a.result.current.select("FRA"));
  expect(b.result.current.window).toBe("7d");
  expect(b.result.current.selected).toBe("FRA");
  act(() => a.result.current.select(null));
  expect(b.result.current.selected).toBeNull();
});

test("opening a lesson shows the Learn section, and leaving it clears the lesson", () => {
  const { result } = renderHook(useTracker);
  act(() => result.current.openLesson("sanctions"));
  expect([result.current.section, result.current.lesson]).toEqual(["learn", "sanctions"]);
  act(() => result.current.setSection("learn")); // the tab goes back to the list
  expect(result.current.lesson).toBeNull();
});

test("opening a pair shows it in the World section", () => {
  const { result } = renderHook(useTracker);
  expect([result.current.worldView, result.current.pair]).toEqual(["overview", ["USA", "CHN"]]);
  act(() => result.current.openPair("FRA", "DEU"));
  expect(result.current.section).toBe("world");
  expect([result.current.worldView, result.current.pair]).toEqual(["pair", ["FRA", "DEU"]]);
});

test("comparing opens the World section with those countries", () => {
  const { result } = renderHook(useTracker);
  act(() => result.current.openCompare(["FRA", "DEU"]));
  expect([result.current.section, result.current.worldView, result.current.compared]).toEqual(
    ["world", "compare", ["FRA", "DEU"]]);
});

test("an event can be taken to the notebook as evidence", () => {
  const { result } = renderHook(useTracker);
  act(() => result.current.draftEvidence({ text: "Troops moved", url: "https://x.com/a" }));
  const { section, notebookView, draft } = result.current;
  expect([section, notebookView, draft?.text]).toEqual(["notebook", "analyses", "Troops moved"]);
  act(() => result.current.clearDraft());
  expect(result.current.draft).toBeNull();
});

test("a country opens from anywhere, and the Globe button goes back to the globe", () => {
  const { result } = renderHook(useTracker);
  act(() => result.current.openPage("KEN"));
  expect([result.current.section, result.current.selected, result.current.tab]).toEqual(["globe", "KEN", "overview"]);
  act(() => result.current.setSection("globe"));
  expect(result.current.selected).toBeNull();
});

test("the globe opens one panel at a time, and leaving puts it away", () => {
  const { result } = renderHook(useTracker);
  expect([result.current.section, result.current.panel]).toEqual(["globe", null]); // nothing covers it at the start
  act(() => result.current.setPanel("bad"));
  act(() => result.current.select("FRA")); // a country opens over the list it was picked from
  expect([result.current.panel, result.current.selected]).toEqual(["bad", "FRA"]);
  act(() => result.current.openPage("FRA"));
  expect([result.current.panel, result.current.selected]).toEqual([null, "FRA"]);
  act(() => result.current.goTo({ section: "globe", panel: "latest" }));
  expect([result.current.panel, result.current.selected]).toEqual(["latest", null]);
  act(() => result.current.setSection("globe"));
  expect(result.current.panel).toBeNull();
});
