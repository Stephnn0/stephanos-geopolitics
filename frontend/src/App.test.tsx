import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { resetTracker, useTracker } from "./state";

const france = { iso3: "FRA", iso2: "FR", name: "France", continent: "Europe", events: 9, conflicts: 4, score: null, change: null };
let asked: string[];

beforeEach(() => {
  act(resetTracker);
  asked = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    return url.startsWith("/api/countries") ? Response.json([france]) : new Response("", { status: 503 });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const start = async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><App /></QueryClientProvider>);
  await act(async () => {});
  return within(screen.getByRole("group", { name: "News" }));
};
const tracker = () => renderHook(useTracker).result.current;
const openPage = (iso3: string) => { const t = tracker(); act(() => t.openPage(iso3)); };

test("each button beside the globe opens its list, and says which one", async () => {
  const buttons = await start();
  expect(buttons.getAllByRole("button").map((b) => b.textContent)).toEqual(["Good news", "Bad news", "Most news", "All countries", "Latest events", "Explained"]);
  for (const [button, title] of [["Good news", "Most good news"], ["Bad news", "Most bad news"], ["Most news", "Most news overall"], ["All countries", "All countries"], ["Latest events", "Latest events"], ["Explained", "What the numbers mean"]]) {
    await userEvent.click(buttons.getByRole("button", { name: button }));
    const dialog = within(screen.getByRole("dialog", { name: title }));
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  }
});

test("a list of countries has its period, and changing it asks for that period", async () => {
  const buttons = await start();
  await userEvent.click(buttons.getByRole("button", { name: "Bad news" }));
  await userEvent.click(screen.getByRole("button", { name: "7 days" }));
  expect(asked.some((u) => u.includes("window=7d"))).toBe(true);
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  await userEvent.click(buttons.getByRole("button", { name: "Latest events" }));
  expect(screen.queryByRole("button", { name: "7 days" })).toBeNull();
});

test("a country opens over its list, and Escape goes back one step at a time", async () => {
  const buttons = await start();
  await userEvent.click(buttons.getByRole("button", { name: "Bad news" }));
  await userEvent.click(await screen.findByRole("button", { name: /France/ }));
  expect(screen.getByRole("dialog", { name: "France" })).toBeTruthy();
  await userEvent.keyboard("{Escape}");
  expect([tracker().selected, tracker().panel]).toEqual([null, "bad"]);
  await userEvent.keyboard("{Escape}");
  expect(tracker().panel).toBeNull();
});

test("a country's page opens over the globe, takes the keyboard, and closes back to the globe", async () => {
  await start();
  openPage("FRA");
  const dialog = screen.getByRole("dialog", { name: "France" });
  expect(document.activeElement).toBe(dialog);
  expect(dialog.closest(".app")!.querySelector(".globe")!.closest("[inert]")).toBeTruthy(); // still there, out of reach
  openPage("DEU"); // a neighbour takes its place, and the keyboard follows
  expect(document.activeElement).toBe(screen.getByRole("dialog", { name: "DEU" }));
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(tracker().section).toBe("globe");
});

test("a country opens on its news from a list, and on its overview from elsewhere", async () => {
  const buttons = await start();
  await userEvent.click(buttons.getByRole("button", { name: "Bad news" }));
  await userEvent.click(await screen.findByRole("button", { name: /France/ }));
  expect(screen.getByRole("button", { name: "Latest news", pressed: true }).getAttribute("aria-pressed")).toBe("true");
  openPage("FRA");
  expect(screen.getByRole("button", { name: "Overview", pressed: true }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

test("the menu leads everywhere, and gives the keyboard back", async () => {
  await start();
  const button = screen.getByRole("button", { name: "Menu" });
  await userEvent.click(button);
  const items = () => within(screen.getByRole("navigation", { name: "Screens" })).getAllByRole("button");
  expect(items().map((b) => b.textContent!.split(" ")[0])).toEqual(["Globe", "Compare", "Two", "Sources", "History"]);
  expect(items().find((b) => b.getAttribute("aria-current"))!.textContent).toMatch(/^Globe/);
  expect(document.querySelector(".section")!.hasAttribute("inert")).toBe(true);
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(button);
  for (const [name, title] of [["Compare", "Compare countries"], ["Two countries", "How two countries get along"], ["Sources", "Sources"]]) {
    await userEvent.click(screen.getByRole("button", { name: "Menu" }));
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
    expect(screen.getByRole("dialog", { name: title })).toBeTruthy();
    await userEvent.keyboard("{Escape}"); // back to the globe
    expect(screen.queryByRole("dialog")).toBeNull();
  }
  await userEvent.click(screen.getByRole("button", { name: "Menu" }));
  await userEvent.click(screen.getByRole("button", { name: /^History maps/ }));
  expect(tracker().section).toBe("history");
  expect(screen.queryByRole("combobox")).toBeNull();
});
