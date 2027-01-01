import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { HistoryEvent } from "../../api";
import { withQueries } from "../../withQueries";
import { crowded, moved, named, ticks, when, whole, yearOf, zoomed } from "./model";
import { Timeline } from "./Timeline";

const event = (name: string, start: string, more: Partial<HistoryEvent> = {}): HistoryEvent => ({ name, kind: "war", start, end: null, about: null, fame: 10, ...more });
const EVENTS = [
  event("Old battle", "0732-10-14"), event("Independence", "1963-12-12", { kind: "founding", fame: 60 }),
  event("Long war", "1963", { end: "1967", about: "a border war", fame: 90 }), event("Quake", "2004-12-26", { kind: "disaster" }),
];
beforeEach(() => { vi.stubGlobal("fetch", async () => Response.json(EVENTS)); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("dates become places on a line, and words", () => {
  expect(yearOf("1914-07-01")).toBe(1914.5);
  expect([when(EVENTS[0]), when(EVENTS[2])]).toEqual(["14 Oct 732", "1963 to 1967"]);
});

test("zooming and moving stay inside the whole", () => {
  const all = { from: 1900, to: 2000 };
  expect(zoomed(all, 2, 0, all)).toEqual({ from: 1900, to: 1950 });
  expect(zoomed({ from: 1900, to: 1950 }, 0.1, 0.5, all)).toEqual(all);
  expect(moved({ from: 1900, to: 1950 }, 80, all)).toEqual({ from: 1950, to: 2000 });
  expect(zoomed(all, 1e6, 0.5, all)).toEqual({ from: 1949, to: 1951 });
  expect(ticks(all)).toEqual([1900, 1920, 1940, 1960, 1980, 2000]);
});

test("a few very old events do not push the others into a corner", () => {
  const many = [event("Old", "0500"), ...Array.from({ length: 19 }, (_, i) => event(`E${i}`, String(1900 + 5 * i)))];
  expect(whole(many).from).toBeLessThan(500);
  expect(crowded(many).from).toBeGreaterThan(1890);
  expect(crowded([...many, event("Independence", "1810", { kind: "founding" })]).from).toBeLessThan(1810);
});

test("names are written where they fit, the best known first", () => {
  const range = { from: 1900, to: 2000 };
  const [a, b, c] = [event("Known event", "1910", { fame: 50 }), event("Close to it", "1911"), event("Far away", "1960")];
  expect([...named([a, b, c], range, 1000).keys()]).toEqual([a, c]);
  expect(named([event("At the right edge", "1999")], range, 1000).values().next().value).toBeGreaterThan(90); // pulled back into view
  expect(named([a, c], range, 0).size).toBe(0);
});

test("opens on the best known event, and steps through the others", async () => {
  render(<Timeline iso3="KEN" />, { wrapper: withQueries() });
  expect((await screen.findByRole("article")).textContent).toMatch(/Wars and battles · 1963 to 1967Long wara border war/);
  await userEvent.click(screen.getByRole("button", { name: "Later event" }));
  expect(screen.getByRole("article").textContent).toMatch(/Quake/);
  await userEvent.click(screen.getByRole("group", { name: /Events by year/ }));
  await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
  expect(screen.getByRole("article").textContent).toMatch(/12 Dec 1963Independence/);
  await userEvent.click(screen.getByRole("button", { name: "Disasters" }));
  expect(screen.queryByRole("button", { name: /^Quake/ })).toBeNull();
});
