import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetTracker, useTracker } from "../state";
import { CountrySearch } from "./CountrySearch";

const country = (iso3: string, iso2: string, name: string) => ({
  iso3, iso2, name, continent: "Africa", score: 20, change: 2, events: 50, conflicts: 5,
});
const countries = [country("NER", "NE", "Niger"), country("NGA", "NG", "Nigeria"), country("CIV", "CI", "Ivory Coast")];
const tracker = () => renderHook(useTracker).result.current;
beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("search: type, Enter, open", async () => {
  render(<CountrySearch countries={countries} />);
  const box = screen.getByRole("combobox", { name: "Find a country" });
  await userEvent.type(box, "nig");
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["🇳🇪 Niger", "🇳🇬 Nigeria"]);
  await userEvent.type(box, "{ArrowDown}{Enter}");
  expect(tracker().selected).toBe("NGA");
  expect((box as HTMLInputElement).value).toBe("");
  await userEvent.type(box, "coast{Enter}");
  expect(tracker().selected).toBe("CIV");
  await userEvent.type(box, "zzz");
  expect(screen.getByText("No country matches.")).toBeTruthy();
});
