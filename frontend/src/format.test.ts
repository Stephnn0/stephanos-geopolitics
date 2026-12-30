import { figure, fullDay } from "./format";
import { chanceWord, ago, amount, signed, titleCase, chance, dayLabel, monthLabel, ordinal } from "./format";

test("ago", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  expect(ago("2026-12-25T11:59:40Z", now)).toBe("just now");
  expect(ago("2026-12-25T11:54:00Z", now)).toBe("6 min ago");
  expect(ago("2026-12-25T09:00:00Z", now)).toBe("3 h ago");
  expect(ago("2026-12-22T09:00:00Z", now)).toBe("3 days ago");
  expect(ago("2026-12-25T12:10:00Z", now)).toBe("just now"); // GDELT stamps can run ahead
});

test("signed", () => {
  expect([signed(9), signed(-3.24), signed(0)]).toEqual(["+9.0", "\u22123.2", "0.0"]);
});

test("amount", () => {
  expect(amount(68_551_653, "people")).toBe("68.6 million");
  expect(amount(3.16e12, "US$")).toBe("$3.2 trillion");
  expect(amount(2.053, "%")).toBe("2.1%");
  expect(amount(11_204, "people")).toBe("11,204");
});

test("titleCase calms GDELT's capitals", () => {
  expect(titleCase("UNITED STATES")).toBe("United States");
  expect(titleCase("THE US")).toBe("The US");
  expect(titleCase("UK")).toBe("UK");
  expect(titleCase("")).toBe("Unknown");
});

test("ordinals, including the teens", () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(ordinal)).toEqual(
    ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "102nd", "111th"]);
});

test("a day keeps its date whatever the reader's time zone", () => {
  expect(dayLabel("2026-12-24")).toMatch(/24/);
  expect(dayLabel("2026-12-01")).not.toMatch(/30/);
});

test("a chance is never shown as impossible or certain", () => {
  expect([0, 0.0004, 0.034, 0.5, 0.9996, 1].map(chance)).toEqual(
    ["under 0.1%", "under 0.1%", "3.4%", "50%", "over 99.9%", "over 99.9%"]);
});

test("months", () => {
  expect(monthLabel("2027-01")).toBe("Jan 2027");
});

test("every percentage has its ICD 203 word", () => {
  const words = [1, 5, 6, 20, 21, 44, 45, 50, 55, 56, 79, 80, 94, 95, 99].map(chanceWord);
  expect(words).toEqual([
    "almost no chance", "almost no chance", "very unlikely", "very unlikely", "unlikely", "unlikely",
    "roughly even chance", "roughly even chance", "roughly even chance", "likely", "likely",
    "very likely", "very likely", "almost certain", "almost certain",
  ]);
});

test("a figure is shown in its own unit", () => {
  expect(figure(-0.526, "index")).toBe("\u22120.53");
  expect(figure(1.2, "index")).toBe("+1.20");
  expect(figure(35, "% of people")).toBe("35.0%");
  expect(figure(1200, "m\u00b3")).toBe("1,200");
});

test("a full day has its year, and is not shifted", () => {
  expect(fullDay("2022-09-13")).toBe("13 Sep 2022");
});
