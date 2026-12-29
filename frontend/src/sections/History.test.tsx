import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { History } from "./History";

const power = (name: string, line: string, color: number, area: number) => ({ name, line, color, area, at: [50, 50] });
const map = (id: string, label: string, title: string, powers: object[]) =>
  ({ id, year: +id, label, title, text: `${title} text.`, note: "Borders are estimates.", source: "CShapes 2.0", powers });
const INDEX = {
  viewBox: [0, 0, 4000, 1800],
  maps: [
    map("100", "100 AD", "Rome and Han", [power("Roman Empire", "Rome", 0, 4.64), power("Han China", "China", 1, 4.07)]),
    map("1914", "1914", "The age of empires", [power("United Kingdom", "Britain", 0, 15.49), power("China", "China", 1, 0.77)]),
  ],
};
const SHAPES: Record<string, object> = {
  "100": { shapes: [{ name: "Roman Empire", power: 0, ruler: "Roman Empire", d: "M0 0l9 0 0 9z" }, { name: "Han China", power: 1, ruler: "Han China", d: "M20 0l9 0 0 9z" }, { name: null, power: null, ruler: null, d: "M40 0l9 0 0 9z" }] },
  "1914": { shapes: [{ name: "Kenya", power: 0, ruler: "United Kingdom", d: "M0 0l9 0 0 9z" }, { name: "China", power: 1, ruler: "China", d: "M20 0l9 0 0 9z" }] },
};

beforeEach(() => vi.stubGlobal("fetch", async (url: string) => {
  const id = /history\/(.+)\.json/.exec(url)![1];
  return Response.json(id === "index" ? INDEX : SHAPES[id]);
}));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const show = () => render(<QueryClientProvider client={new QueryClient()}><History /></QueryClientProvider>);
const shape = (n: number) => document.querySelectorAll(".atlas path")[n];

test("opens on Rome and Han with its leading powers and their sizes", async () => {
  show();
  expect(await screen.findByRole("heading", { name: "Rome and Han" })).toBeTruthy();
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("100 AD");
  expect(screen.getByRole("button", { name: /Roman Empire/ }).textContent).toContain("4.6 million km²");
  expect(screen.getByText(/Borders are estimates/)).toBeTruthy();
});

test("moving to another map shows it, and stops at the ends", async () => {
  show();
  await screen.findByRole("heading", { name: "Rome and Han" });
  expect(screen.getByRole("button", { name: "Earlier map" })).toHaveProperty("disabled", true);
  await userEvent.click(screen.getByRole("button", { name: "Later map" }));
  expect(await screen.findByRole("heading", { name: "The age of empires" })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^China/ }).textContent).toContain("770,000 km²");
  expect(screen.getByRole("button", { name: "Later map" })).toHaveProperty("disabled", true);
});

test("clicking a colony says who ruled it", async () => {
  show();
  await screen.findByRole("heading", { name: "Rome and Han" });
  fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
  await screen.findByRole("heading", { name: "The age of empires" });
  await userEvent.click(shape(0));
  const detail = screen.getByRole("region", { name: "Kenya" });
  expect(within(detail).getByText("Ruled by United Kingdom")).toBeTruthy();
});

test("an unlabelled area is described honestly", async () => {
  show();
  await screen.findByRole("heading", { name: "Rome and Han" });
  await userEvent.click(shape(2));
  expect(screen.getByText(/source has no name for this area/i)).toBeTruthy();
});

test("a power can be followed through its names, map to map", async () => {
  show();
  await screen.findByRole("heading", { name: "Rome and Han" });
  await userEvent.click(screen.getByRole("button", { name: /Han China/ }));
  const detail = screen.getByRole("region", { name: "Han China" });
  await userEvent.click(within(detail).getByRole("button", { name: /1914/ }));
  await screen.findByRole("heading", { name: "The age of empires" });
  expect(screen.getByRole("region", { name: "China" })).toBeTruthy();
  expect(shape(1).getAttribute("class")).toContain("chosen");
  expect(shape(0).getAttribute("class")).not.toContain("chosen");
});

test("a followed power missing from a map says so", async () => {
  show();
  await screen.findByRole("heading", { name: "Rome and Han" });
  await userEvent.click(screen.getByRole("button", { name: /Roman Empire/ }));
  await userEvent.click(screen.getByRole("button", { name: "Later map" }));
  await screen.findByRole("heading", { name: "The age of empires" });
  expect(screen.getByText(/not a leading power on this map/i)).toBeTruthy();
});

test("play moves on by itself and stops at the last map", async () => {
  show();
  await screen.findByRole("heading", { name: "Rome and Han" });
  vi.useFakeTimers();
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("1914");
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
});

test("a failed download offers a retry", async () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><History /></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
});
