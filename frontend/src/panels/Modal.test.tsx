import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Modal } from "./Modal";

afterEach(cleanup);

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Bad news</button>
      {open && <Modal title="Most bad news" onClose={() => setOpen(false)}><p>a list</p></Modal>}
    </>
  );
}
const open = async () => {
  render(<Page />);
  await userEvent.click(screen.getByRole("button", { name: "Bad news" }));
  return screen.getByRole("dialog", { name: "Most bad news" });
};

test("it takes the keyboard, and gives it back when closed", async () => {
  const dialog = await open();
  expect(document.activeElement).toBe(dialog);
  await userEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Bad news" }));
});

test("a click beside it closes it, and one inside does not", async () => {
  const dialog = await open();
  await userEvent.click(screen.getByText("a list"));
  expect(screen.queryByRole("dialog")).toBeTruthy();
  await userEvent.click(dialog.parentElement!);
  expect(screen.queryByRole("dialog")).toBeNull();
});
