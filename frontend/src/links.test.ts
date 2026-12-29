import { domainOf, safeUrl } from "./links";

test("only http and https URLs are links", () => {
  expect(safeUrl("https://example.com/a")).toBe("https://example.com/a");
  expect(safeUrl("http://example.com/")).toBe("http://example.com/");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "BBC Monitoring", ""])
    expect(safeUrl(bad)).toBeNull();
});

test("domainOf drops www and falls back to the text itself", () => {
  expect(domainOf("https://www.bbc.co.uk/news/1")).toBe("bbc.co.uk");
  expect(domainOf("BBC Monitoring")).toBe("BBC Monitoring");
});
