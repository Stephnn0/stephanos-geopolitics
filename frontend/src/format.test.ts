import { ago, amount, signed, titleCase } from "./format";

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
