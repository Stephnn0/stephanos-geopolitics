import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetTracker, useTracker } from "../state";
import { TopBar } from "./TopBar";

beforeEach(() => act(resetTracker));
afterEach(cleanup);

test("signposts that came true show in every section", async () => {
  const { rerender } = render(<TopBar met={2} />);
  const { setSection } = renderHook(useTracker).result.current;
  act(() => setSection("history"));
  await userEvent.click(screen.getByRole("button", { name: "2 signposts met" }));
  expect(renderHook(useTracker).result.current).toMatchObject({ section: "notebook", notebookView: "watchlist" });
  rerender(<TopBar met={1} />);
  expect(screen.getByRole("button", { name: "1 signpost met" })).toBeTruthy();
  rerender(<TopBar />);
  expect(screen.queryByRole("button", { name: /met$/ })).toBeNull();
});
