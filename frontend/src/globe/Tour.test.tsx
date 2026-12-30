import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { resetTracker } from "../state";
import { withQueries } from "../withQueries";
import { forgetTour, SHOW, Tour, TURN } from "./Tour";

const story = (iso3: string, name: string, id: number) => ({ iso3, iso2: iso3.slice(0, 2), name, id, url: `https://example.com/${id}`, title: `News from ${name}` });
const stories = [story("FRA", "France", 1), story("KEN", "Kenya", 2), story("PER", "Peru", 3)];
let shown: string[];
let asked: string[];

beforeEach(() => {
  act(resetTracker);
  forgetTour();
  shown = [];
  asked = [];
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return Response.json(url === "/api/around" ? stories : { 1: { title: "", text: "What happened in Paris." } });
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const tour = (props: Partial<Parameters<typeof Tour>[0]> = {}) => <Tour on among={null} onShow={(iso3) => shown.push(iso3)} {...props} />;
const show = async (props = {}) => {
  const view = render(tour(props), { wrapper: withQueries() });
  await pass(50);
  return view;
};

test("a story shows its flag, headline and summary, then gives way to the next country", async () => {
  await show();
  expect(screen.getByRole("link", { name: "News from France" })).toBeTruthy();
  expect(screen.getByText("What happened in Paris.")).toBeTruthy();
  await pass(SHOW);
  expect(screen.getByRole("region", { name: "News around the world" }).dataset.leaving).toBe("true");
  await pass(TURN);
  expect(screen.getByRole("link", { name: "News from Kenya" })).toBeTruthy();
  expect(shown).toEqual(["FRA", "KEN"]);
});

test("after the last country it starts again", async () => {
  await show();
  for (let i = 0; i < 3; i++) { await pass(SHOW); await pass(TURN); }
  expect(shown).toEqual(["FRA", "KEN", "PER", "FRA"]);
});

test("it can be paused, and moved on by hand", async () => {
  await show();
  fireEvent.click(screen.getByRole("button", { name: "Pause the news" }));
  await pass(5 * SHOW);
  expect(shown).toEqual(["FRA"]);
  fireEvent.click(screen.getByRole("button", { name: "Next country" }));
  await pass(TURN);
  expect(screen.getByRole("link", { name: "News from Kenya" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Play the news" }));
  await pass(SHOW); await pass(TURN);
  expect(shown).toEqual(["FRA", "KEN", "PER"]);
});

test("it waits while it is being read, and while something covers the globe", async () => {
  const { rerender } = await show();
  const card = screen.getByRole("region", { name: "News around the world" });
  fireEvent.pointerEnter(card);
  await pass(5 * SHOW);
  expect(shown).toEqual(["FRA"]);
  fireEvent.pointerLeave(card);
  rerender(tour({ on: false }));
  await pass(5 * SHOW);
  expect(shown).toEqual(["FRA"]);
  rerender(tour());
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await pass(5 * SHOW);
  expect(shown).toEqual(["FRA"]);
});

test("a filter keeps it to the matching countries", async () => {
  await show({ among: new Map([["PER", "#fff"]]) });
  expect(shown).toEqual(["PER"]);
});

test("only the story on screen and the next are looked up", async () => {
  await show();
  expect(asked.filter((u) => u.includes("summaries")).map((u) => u.split("=")[1]).sort()).toEqual(["1", "2"]);
});
