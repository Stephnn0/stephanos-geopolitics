import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { About } from "../../api";
import { withQueries } from "../../withQueries";
import { system } from "./fixture";
import { Power } from "./Power";

const about = { iso3: "USA", as_of: "2026-01-22", system } as About;
const person = { since: null, party: null, id: null, source: "", as_of: null };
beforeEach(() => vi.stubGlobal("fetch", async () => Response.json({
  fetched_at: "2026-12-29T00:00:00Z", stale: false, missing: [],
  people: [{ ...person, name: "Ada", office: "Head of state and government" }, { ...person, name: "Bo", office: "Secretary of Defense" }],
})));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("the picture names the system, its people, its seats and its judges", async () => {
  render(<Power about={about} />, { wrapper: withQueries() });
  expect(screen.getByRole("heading", { name: "Presidential republic" })).toBeTruthy();
  expect(await screen.findByText("Ada")).toBeTruthy();
  expect(screen.getByTitle("Secretary of Defense").textContent).toMatch(/Defence.*Bo/);
  expect(screen.getByRole("img", { name: "Senate: Red 53, Blue 45, Not listed or vacant 2" }).querySelectorAll("circle")).toHaveLength(100);
  expect(screen.getByRole("img", { name: "9 judges" }).children).toHaveLength(9);
});

test("choosing a part marks what it does and fades the rest; choosing it again undoes it", async () => {
  render(<Power about={about} />, { wrapper: withQueries() });
  const courts = screen.getByRole("button", { name: "Highest courts" });
  await userEvent.click(courts);
  expect(courts.getAttribute("aria-pressed")).toBe("true");
  const on = [...document.querySelectorAll('.power-ties [data-on="true"]')].map((li) => li.textContent);
  expect(on).toContain("The highest court can strike down laws that break the constitution.");
  expect(on).not.toContain("Voters elect parliament.");
  expect(within(document.querySelector<HTMLElement>('[data-part="voters"]')!).getByRole("button").closest("article")?.dataset.faded).toBe("true");
  await userEvent.click(courts);
  await userEvent.unhover(courts);
  expect(document.querySelectorAll('.power-ties [data-on="true"]')).toHaveLength(0);
});
