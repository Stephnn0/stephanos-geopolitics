import { cleanup, render } from "@testing-library/react";
import { Outlets } from "./EventText";

afterEach(cleanup);
const text = (count: number) => render(<Outlets count={count} />).container.textContent;

test("one outlet is said to be unconfirmed", () => {
  expect(text(1)).toBe("1 outlet, not confirmed by others yet");
});

test("several outlets are counted, never called verified", () => {
  expect(text(3)).toBe("3 outlets");
});
