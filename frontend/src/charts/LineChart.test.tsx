import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LineChart } from "./LineChart";

afterEach(cleanup);
const props = {
  label: "Events by day",
  labels: ["1 Dec", "2 Dec", "3 Dec"],
  series: [
    { name: "Conflict", color: "#eb6263", values: [4, null, 8] },
    { name: "Cooperation", color: "#338ced", values: [1, null, 2] },
  ],
};

test("names each line, the axis top and both ends", () => {
  render(<LineChart {...props} />);
  const chart = screen.getByRole("figure", { name: "Events by day" });
  for (const text of ["Conflict", "Cooperation", "10", "1 Dec", "3 Dec"]) {
    expect(within(chart).getAllByText(text).length, text).toBeGreaterThan(0);
  }
});

test("pointing at the chart reads out that day, and says when there is no data", () => {
  const { container } = render(<LineChart {...props} />);
  const plot = container.querySelector(".plot")!;
  plot.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
  fireEvent.pointerMove(plot, { clientX: 98 });
  expect(screen.getByRole("status").textContent).toBe("3 DecConflict 8Cooperation 2");
  fireEvent.pointerMove(plot, { clientX: 45 });
  expect(screen.getByRole("status").textContent).toBe("2 DecNo data");
  fireEvent.pointerLeave(plot);
  expect(screen.queryByRole("status")).toBeNull();
});

test("the same numbers are there as a table, for anyone who cannot use the lines", () => {
  render(<LineChart {...props} format={(v) => `${v}%`} />);
  const rows = within(screen.getByRole("table", { hidden: true })).getAllByRole("row", { hidden: true });
  expect(rows.map((r) => r.textContent)).toEqual([
    "DateConflictCooperation", "1 Dec4%1%", "2 DecNo dataNo data", "3 Dec8%2%",
  ]);
});

test("one line needs no legend, and the axis can have its own wording", () => {
  const { container } = render(
    <LineChart {...props} series={[props.series[0]]} format={(v) => `about ${v}`} axis={(v) => `${v}%`} />,
  );
  expect(container.querySelector(".legend")).toBeNull();
  expect(container.querySelector(".top")!.textContent).toBe("10%");
});
