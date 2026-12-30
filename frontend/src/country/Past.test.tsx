import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PeopleNow } from "../panels/PeopleNow";
import { useState } from "react";
import { Past } from "./Past";

function Tab({ show }: { show: "events" | "people" | "websites" }) {
  const [year, setYear] = useState<number | null>(null);
  return <Past iso3="UKR" show={show} year={year} onYear={setYear} />;
}

const event = (id: number, change = {}) => ({
  id, day: "2022-03-02", iso3: "UKR", category: "violence", actor1: "RUSSIA", actor2: "UKRAINE", place: "Kyiv", mentions: 9,
  url: `https://news.example/${id}`, involved: [{ iso3: "RUS", iso2: "RU", name: "Russia" }], people: ["Boris Johnson"], ...change,
});
let replies: Record<string, unknown>;
beforeEach(() => {
  replies = {
    "/api/country/UKR/past": {
      years: [{ year: 2022, events: 5000, conflicts: 3000, score: 44.2 }, { year: 2023, events: 4, conflicts: 1, score: null }],
      months: [{ month: "2022-03", score: 50, bad: 90, good: 30 }, { month: "2022-04", score: null, bad: null, good: null }, { month: "2022-05", score: 40, bad: 80, good: 30 }],
    },
    "/api/country/UKR/past/2023": { events: [], people: [], websites: [] },
    "/api/country/UKR/past/2022": {
      events: Array.from({ length: 12 }, (_, i) => event(i + 1, i === 1 ? { category: "cooperation", url: "javascript:alert(1)" } : {})),
      people: [{ name: "Volodymyr Zelensky", weeks: 40, stories: 900 }, { name: "One Time", weeks: 1, stories: 5 }],
      websites: [{ domain: "news.example", events: 11 }],
    },
    "/api/country/UKR/people": [{ name: "Volodymyr Zelensky", days: 6, stories: 30 }, { name: "New Name", days: 1, stories: 1 }],
  };
  vi.stubGlobal("fetch", async (url: string) => (replies[url] ? Response.json(replies[url]) : new Response("", { status: 503 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = (what = <Tab show="events" />) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{what}</QueryClientProvider>);

test("opens on the newest year, and says when a year has too little news", async () => {
  show();
  expect((await screen.findByRole("button", { name: "2023" })).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("figure", { name: /Tension by month/ })).toBeTruthy();
  expect(screen.getByRole("figure", { name: /Events on a normal day/ })).toBeTruthy();
  expect(screen.getByText(/Not enough news/)).toBeTruthy();
  expect(await screen.findByText(/No events are stored for 2023/)).toBeTruthy();
});

test("a year shows its tension and main events, and nothing else", async () => {
  show();
  await userEvent.click(await screen.findByRole("button", { name: "2022" }));
  expect(screen.getByText(/Tension 44, Very high/)).toBeTruthy();
  expect(screen.getByText("3,000 bad, 2,000 good")).toBeTruthy();
  const events = within(await screen.findByRole("region", { name: "Main events of 2022" }));
  const rows = () => events.getAllByRole("listitem");
  expect(rows()).toHaveLength(6);
  expect(rows()[0].textContent).toMatch(/Bad news.*Russia → Ukraine: Violence, Kyiv.*Boris Johnson.*2 Mar/);
  expect(rows()[1].querySelector("a")).toBeNull(); // not a web address
  await userEvent.click(events.getByRole("button", { name: "Show all 12" }));
  expect(rows()).toHaveLength(12);
  expect(screen.queryByText("One Time")).toBeNull();
});

test("people and websites have a year of their own to choose", async () => {
  const { unmount } = show(<Tab show="people" />);
  expect(await screen.findByText(/No people are stored for 2023/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "2022" }));
  const people = within(await screen.findByRole("list", { name: "People named most in 2022" }));
  expect(people.getAllByRole("listitem").map((l) => l.textContent)).toEqual([
    expect.stringMatching(/Volodymyr Zelensky.*40 weeks/), expect.stringMatching(/One Time.*1 week$/),
  ]);
  expect(screen.getByText(/leaves out .*Xi Jinping/)).toBeTruthy();
  unmount();
  show(<Tab show="websites" />);
  expect(await screen.findByText(/No websites are stored for 2023/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "2022" }));
  expect(within(await screen.findByRole("list", { name: "Websites in 2022" })).getByText("news.example")).toBeTruthy();
});

test("an empty archive says how to fill it; a failure says something else", async () => {
  replies["/api/country/UKR/past"] = { years: [], months: [] };
  const { unmount } = show();
  expect(await screen.findByText("make past")).toBeTruthy();
  unmount();
  delete replies["/api/country/UKR/past"];
  show();
  expect(await screen.findByText(/could not be loaded/)).toBeTruthy();
});

test("people of the last 7 days", async () => {
  const { container, unmount } = show(<PeopleNow iso3="UKR" />);
  const list = within(await screen.findByRole("list"));
  expect(list.getAllByRole("listitem")[0].textContent).toMatch(/Volodymyr Zelensky.*30 stories/);
  expect(list.getAllByRole("listitem")[1].textContent).toMatch(/1 story/);
  unmount();
  replies["/api/country/UKR/people"] = [];
  show(<PeopleNow iso3="UKR" />);
  expect(await screen.findByText(/No one has been named/)).toBeTruthy();
  expect(container).toBeTruthy();
});
