import { cleanup, render } from "@testing-library/react";
import { Outlets } from "./EventText";

afterEach(cleanup);
const text = (count: number) => render(<Outlets count={count} />).container.textContent;

test("one outlet reads as provisional", () => {
  expect(text(1)).toBe("1 outlet so far");
});

test("several outlets are counted, never called verified", () => {
  expect(text(3)).toBe("3 outlets");
});
