import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Journal as Reply, JournalForecast } from "../api";
import { resetTracker } from "../state";
import { Journal } from "./Journal";

let reply: Reply;
let sent: [string, string, unknown][];
let broken: boolean;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const forecast = (change: Partial<JournalForecast> = {}): JournalForecast => ({ id: 1, question: "Will talks resume?", country: null,
  due: day(9), created_at: "2026-12-20T00:00:00Z", outcome: null, resolved_at: null, score: null, final: null,
  updates: [{ chance: 50, reason: "Twice before", made_at: "2026-12-20T00:00:00Z" }, { chance: 70, reason: "Date set", made_at: "2026-12-22T00:00:00Z" }], ...change });
beforeEach(() => {
  act(resetTracker); sent = []; broken = false;
  reply = { forecasts: [], calibration: { resolved: 0, needed: 10, score: null, bands: null } };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (init.method && broken) return new Response("", { status: 500 });
    if (init.method) sent.push([init.method, url, init.body ? JSON.parse(init.body as string) : null]);
    return new Response(JSON.stringify(reply));
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const show = () => render(<QueryClientProvider client={new QueryClient()}><Journal countries={[]} /></QueryClientProvider>);

const fill = async () => {
  await userEvent.type(await screen.findByLabelText("What might happen?"), "Will talks resume?");
  fireEvent.change(screen.getByLabelText("By when?"), { target: { value: day(9) } });
  await userEvent.type(screen.getByLabelText("How often has something like this happened before?"), "Twice");
  fireEvent.change(screen.getByRole("slider", { name: "How likely is it?" }), { target: { value: "70" } });
};

test("a new forecast has a question, a date, a chance in number and word, and a reason", async () => {
  show();
  await fill();
  expect(screen.getByText("70%, likely")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Save forecast" }));
  expect(sent).toEqual([["POST", "/api/journal", { question: "Will talks resume?", iso3: null, due: day(9), chance: 70, reason: "Twice" }]]);
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("What might happen?").value).toBe(""));
});

test("a failed save keeps what was typed", async () => {
  broken = true;
  show();
  await fill();
  await userEvent.click(screen.getByRole("button", { name: "Save forecast" }));
  expect(await screen.findByText("Could not save. Try again.")).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>("What might happen?").value).toBe("Will talks resume?");
});

test("an open forecast shows its history and can be updated", async () => {
  reply.forecasts = [forecast()];
  show();
  const item = within(await screen.findByRole("article", { name: "Will talks resume?" }));
  expect(item.getByText("70%, likely")).toBeTruthy();
  expect(item.getByText(/50%.*Twice before/)).toBeTruthy();
  await userEvent.click(item.getByRole("button", { name: "Change my estimate" }));
  fireEvent.change(item.getByRole("slider"), { target: { value: "85" } });
  await userEvent.type(item.getByLabelText("What changed?"), "Both sides agreed");
  await userEvent.click(item.getByRole("button", { name: "Save estimate" }));
  expect(sent[0]).toEqual(["POST", "/api/journal/1/updates", { chance: 85, reason: "Both sides agreed" }]);
});

test("a forecast that is due asks what happened, and no longer takes estimates", async () => {
  reply.forecasts = [forecast({ due: day(-3) })];
  show();
  const item = within(await screen.findByRole("article", { name: "Will talks resume?" }));
  expect(item.queryByRole("button", { name: "Change my estimate" })).toBeNull();
  await userEvent.click(item.getByRole("button", { name: "It happened" }));
  expect(sent).toEqual([]); // an answer is final, so it is confirmed first
  await userEvent.click(item.getByRole("button", { name: "Cancel" }));
  await userEvent.click(item.getByRole("button", { name: "It happened" }));
  await userEvent.click(item.getByRole("button", { name: "Yes, record it" }));
  expect(sent).toEqual([]); // the day is needed: estimates made from then on do not count
  fireEvent.change(item.getByLabelText("When did it happen?"), { target: { value: day(-5) } });
  await userEvent.click(item.getByRole("button", { name: "Yes, record it" }));
  const [y, m, d] = day(-5).split("-").map(Number);
  expect(sent[0]).toEqual(["POST", "/api/journal/1/resolve", { happened: true, known_at: new Date(y, m - 1, d).toISOString() }]);
});

test("answered forecasts show the result and the score", async () => {
  reply.forecasts = [forecast({ outcome: 0, resolved_at: "2026-12-24T00:00:00Z", score: 0.25, final: 50 })];
  reply.calibration = { resolved: 1, needed: 10, score: 0.37, bands: null };
  show();
  const item = within(await screen.findByRole("article", { name: "Will talks resume?" }));
  expect(item.getByText("Did not happen")).toBeTruthy();
  expect(item.getByText(/Score 0.25/)).toBeTruthy();
  expect(item.getByText("50%, roughly even chance")).toBeTruthy(); // the 70% came too late
  expect(item.queryByRole("button", { name: /Delete/ })).toBeNull();
  expect(screen.getByText(/1 of 10 answers/)).toBeTruthy();
});

test("with ten answers, calibration compares what was said with what happened", async () => {
  reply.calibration = { resolved: 10, needed: 10, score: 0.09, bands: [{ from: 81, to: 99, count: 5, average_chance: 90, happened: 80 }] };
  show();
  const table = within(await screen.findByRole("table", { name: /calibration/i }));
  expect(table.getAllByRole("cell").map((c) => c.textContent)).toEqual(["90%", "80%", "5"]);
});
