import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetTracker } from "../state";
import { Sources } from "./Sources";

const outlets = Array.from({ length: 25 }, (_, i) => ({ domain: `site${i}.com`, name: `Site ${i}`, stories: 100 - i, reporters: i }));
const full = {
  stories: 24432, outlet_count: 2970, reporter_count: 737, named: 0.28, reporters_since: "2026-12-29", outlets,
  reporters: [{ name: "Hanna Arhirova", stories: 4, outlets: [{ domain: "site1.com", name: "Site 1" }, { domain: "x.ie", name: "x.ie" }] }],
  data: [{ name: "World Bank", domain: "worldbank.org", url: "https://data.worldbank.org/", gives: "Key facts" }],
};
let reply: unknown;
let asked: string[];
beforeEach(() => {
  act(resetTracker);
  reply = full;
  asked = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    if (url.startsWith("/api/countries")) return Response.json([{ iso3: "KEN", iso2: "KE", name: "Kenya" }]);
    if (url === "/api/country/KEN/past") return Response.json({ years: [{ year: 2025, events: 4, conflicts: 1, score: null }], months: [] });
    if (url === "/api/country/KEN/past/2025") return Response.json({ events: [], people: [], websites: [{ domain: "nation.africa", events: 3 }] });
    if (url.startsWith("/api/stories")) return Response.json([{ url: "https://site1.com/a", title: "A headline", domain: "site1.com", added_at: "2026-12-29T10:00:00Z" }, { url: "javascript:alert(1)", title: "Bad", domain: "x", added_at: "2026-12-29T10:00:00Z" }]);
    return reply ? Response.json(reply) : new Response("", { status: 503 });
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Sources /></QueryClientProvider>);
const region = async (name: string) => within(await screen.findByRole("region", { name }));

test("each website has its logo, name, address and count", async () => {
  show();
  const news = await region("News websites");
  const row = within(news.getAllByRole("listitem")[1]);
  expect(row.getByText("Site 1")).toBeTruthy();
  expect(row.getByRole("link", { name: /site1\.com/ }).getAttribute("href")).toBe("https://site1.com/");
  expect(row.getByText("99")).toBeTruthy();
  const { container } = { container: news.getAllByRole("listitem")[1] };
  const logo = container.querySelector("img")!;
  expect(logo.getAttribute("src")).toBe("/api/logo/site1.com");
  fireEvent.error(logo);
  expect(container.querySelector("img")).toBeNull();
  expect(container.querySelector(".logo")!.textContent).toBe("S");
});

test("twenty websites first, then all", async () => {
  show();
  const news = await region("News websites");
  expect(news.getAllByRole("listitem")).toHaveLength(20);
  await userEvent.click(news.getByRole("button", { name: "Show all 25" }));
  expect(news.getAllByRole("listitem")).toHaveLength(25);
});

test("a reporter shows where they appear, and opens their latest stories", async () => {
  show();
  const people = await region("Reporters");
  expect(people.getByText("Site 1, x.ie")).toBeTruthy();
  await userEvent.click(people.getByRole("button", { name: /Hanna Arhirova/ }));
  expect((await people.findByRole("link", { name: "A headline" })).getAttribute("rel")).toBe("noopener noreferrer");
  expect(people.queryByRole("link", { name: "Bad" })).toBeNull();
  expect(asked).toContain("/api/stories?reporter=Hanna+Arhirova");
});

test("the datasets behind the app are listed with their websites", async () => {
  show();
  const data = await region("Data sources");
  expect(data.getByRole("link", { name: /World Bank/ }).getAttribute("href")).toBe("https://data.worldbank.org/");
  expect(data.getByText("Key facts")).toBeTruthy();
});

test("the period can be changed", async () => {
  show();
  await userEvent.click(await screen.findByRole("button", { name: "30 days" }));
  expect(asked).toContain("/api/sources?days=30");
});

test("it says how much is missing, and when nothing is stored yet", async () => {
  show();
  expect(await screen.findByText(/28% of stories name/)).toBeTruthy();
  cleanup();
  reply = { ...full, outlets: [], reporters: [], named: null, reporters_since: null };
  show();
  expect(await screen.findByText(/No reporters stored yet/)).toBeTruthy();
});

test("a failure is said plainly", async () => {
  reply = null;
  show();
  expect(await screen.findByText(/could not be loaded/)).toBeTruthy();
});

test("the websites that report on one country are here too", async () => {
  show();
  await screen.findByRole("option", { name: "Kenya" });
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Websites reporting on" }), "Kenya");
  expect(within(await screen.findByRole("list", { name: "Websites in 2025" })).getByText("nation.africa")).toBeTruthy();
});
