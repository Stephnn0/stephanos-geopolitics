import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Analysis } from "../api";
import { resetTracker, useTracker } from "../state";
import { discardAllDrafts } from "../drafts";
import { Analyses } from "./Analyses";

let stored: Analysis[];
let puts: Analysis[];
let status: number;
const analysis = (change: Partial<Analysis> = {}): Analysis => ({ id: 7, title: "Border build-up", version: 1, updated_at: "2026-12-25T12:00:00Z",
  hypotheses: ["It is a bluff", "It is an attack"],
  evidence: [{ text: "Field hospitals moved", url: "https://x.com/a", credibility: 3, marks: ["II", "C"] }],
  assumptions: [{ text: "The photos are recent", confidence: "caveated" }], ...change });
beforeEach(() => {
  act(resetTracker); act(discardAllDrafts); stored = [analysis()]; puts = []; status = 200;
  vi.stubGlobal("fetch", async (_: string, init: RequestInit = {}) => {
    const body = init.body ? JSON.parse(init.body as string) : null;
    if (init.method && status !== 200) return new Response("", { status });
    if (init.method === "POST") { stored = [{ id: 8, updated_at: "", ...body, version: 1 }, ...stored]; return new Response(JSON.stringify(stored[0])); }
    if (init.method === "PUT") { puts.push(body); stored = [{ ...stored[0], ...body, version: body.version + 1 }]; return new Response(JSON.stringify(stored[0])); }
    if (init.method === "DELETE") stored = [];
    return new Response(JSON.stringify(stored));
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient()}><Analyses /></QueryClientProvider>);
const open = async () => { show(); await userEvent.click(await screen.findByRole("button", { name: /Border build-up/ })); };

test("a new analysis needs a question and two explanations", async () => {
  show();
  await userEvent.type(await screen.findByLabelText("What are you trying to explain?"), "Why now?");
  await userEvent.type(screen.getByLabelText("First explanation"), "Elections");
  await userEvent.type(screen.getByLabelText("A rival explanation"), "Money");
  await userEvent.click(screen.getByRole("button", { name: "Start analysis" }));
  expect(await screen.findByRole("heading", { name: "Why now?" })).toBeTruthy();
  expect(stored[0].hypotheses).toEqual(["Elections", "Money"]);
});

test("explanations are rows, evidence is columns, and the result is worded with care", async () => {
  await open();
  const table = within(screen.getByRole("table", { name: "Explanations against evidence" }));
  expect(table.getAllByRole("rowheader").map((h) => h.textContent)).toEqual([expect.stringContaining("It is a bluff"), expect.stringContaining("It is an attack")]);
  expect(table.getByRole("columnheader", { name: /Field hospitals moved/ })).toBeTruthy();
  expect(screen.getByText("Least contradicted by your evidence: It is an attack")).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/most likely/i);
});

test("each change is saved with the version it is based on, even two in a row", async () => {
  await open();
  const cell = (name: RegExp) => screen.getByRole("combobox", { name });
  fireEvent.change(cell(/It is a bluff.*Field hospitals/), { target: { value: "N" } });
  fireEvent.change(cell(/It is an attack.*Field hospitals/), { target: { value: "I" } });
  await waitFor(() => expect(puts).toHaveLength(2));
  expect(puts.map((p) => [p.version, p.evidence[0].marks])).toEqual([[1, ["N", "C"]], [2, ["N", "I"]]]);
  expect(screen.getByText("Least contradicted by your evidence: It is a bluff")).toBeTruthy();
});

test("a newer version from another tab is not overwritten", async () => {
  await open();
  status = 409;
  fireEvent.change(screen.getByRole("combobox", { name: /It is a bluff.*Field/ }), { target: { value: "N" } });
  await screen.findByText(/changed in another tab/);
  status = 200;
  stored = [analysis({ title: "Changed there", version: 5 })];
  await userEvent.click(screen.getByRole("button", { name: "Drop my changes and load the newer version" }));
  expect(await screen.findByRole("heading", { name: "Changed there" })).toBeTruthy();
});

test("after a conflict, my version can be kept as a copy", async () => {
  await open();
  status = 409;
  fireEvent.change(screen.getByRole("combobox", { name: /It is a bluff.*Field/ }), { target: { value: "N" } });
  await screen.findByText(/changed in another tab/);
  status = 200;
  await userEvent.click(screen.getByRole("button", { name: "Keep mine as a copy" }));
  expect(await screen.findByRole("heading", { name: "Border build-up (copy)" })).toBeTruthy();
  expect([stored.length, stored[0].evidence[0].marks]).toEqual([2, ["N", "C"]]);
});

test("edits that could not be saved survive leaving, and are saved on a retry", async () => {
  await open();
  status = 500;
  fireEvent.change(screen.getByRole("combobox", { name: /It is a bluff.*Field/ }), { target: { value: "N" } });
  await screen.findByText(/Could not save/);
  const leaving = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(true);
  cleanup(); // another section
  show();
  const entry = await screen.findByRole("button", { name: /Border build-up.*Not saved/ });
  await userEvent.click(entry);
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: /It is a bluff.*Field/ }).value).toBe("N");
  status = 200;
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(puts[0]?.evidence[0].marks).toEqual(["N", "C"]));
  await waitFor(() => expect(screen.queryByText(/Could not save/)).toBeNull());
  const later = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(later);
  expect(later.defaultPrevented).toBe(false);
});

test("a link that is not http stays plain text", async () => {
  stored = [analysis({ evidence: [{ ...analysis().evidence[0], url: "javascript:alert(1)" }] })];
  await open();
  expect(screen.queryByRole("link")).toBeNull();
});

test("evidence that fits everything equally is pointed out", async () => {
  stored = [analysis({ evidence: [{ ...analysis().evidence[0], marks: ["C", "C"] }] })];
  await open();
  expect(screen.getByText(/treats every explanation the same/)).toBeTruthy();
  expect(screen.getByText(/Nothing separates your explanations yet/)).toBeTruthy();
});

test("an event brought from the news becomes evidence", async () => {
  const { draftEvidence } = renderHook(useTracker).result.current;
  act(() => draftEvidence({ text: "Navy → Suez", url: "https://y.com/b" }));
  show();
  expect(await screen.findByText(/Choose the analysis for this evidence/)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: /Border build-up/ }));
  expect(screen.getByLabelText<HTMLInputElement>("Evidence").value).toBe("Navy → Suez");
  await userEvent.click(screen.getByRole("button", { name: "Add evidence" }));
  await waitFor(() => expect(puts).toHaveLength(1));
  expect(puts[0].evidence[1]).toEqual({ text: "Navy → Suez", url: "https://y.com/b", credibility: 2, marks: ["N", "N"] });
  expect(renderHook(useTracker).result.current.draft).toBeNull();
});

test("explanations and assumptions can be added and removed, but two explanations stay", async () => {
  await open();
  expect(screen.queryByRole("button", { name: /Remove: It is a bluff/ })).toBeNull();
  await userEvent.type(screen.getByLabelText("Another explanation"), "An exercise");
  await userEvent.click(screen.getByRole("button", { name: "Add explanation" }));
  await userEvent.click(await screen.findByRole("button", { name: "Remove: It is a bluff" }));
  await waitFor(() => expect(puts.at(-1)?.hypotheses).toEqual(["It is an attack", "An exercise"]));
  await userEvent.type(screen.getByLabelText("Something you take for granted"), "No bad weather");
  await userEvent.click(screen.getByRole("button", { name: "Add assumption" }));
  await waitFor(() => expect(puts.at(-1)?.assumptions[1]).toEqual({ text: "No bad weather", confidence: "unsupported" }));
});

test("deleting asks first", async () => {
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Delete analysis" }));
  expect(stored).toHaveLength(1);
  await userEvent.click(screen.getByRole("button", { name: "Yes, delete it" }));
  expect(await screen.findByText(/No analyses yet/)).toBeTruthy();
});
