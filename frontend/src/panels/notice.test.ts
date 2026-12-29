import type { Status } from "../api";
import { localDateTime } from "../format";
import { notice } from "./notice";

const s = (change: Partial<Status>): Status => ({
  last_success: null, last_error: null, offline: false, syncing: false, files_loaded: 0,
  files_total: 0, coverage_hours: 0, data_through: null, ...change,
});
const through = "2026-12-25T12:00:00Z";

test.each([
  ["nothing to say", s({ data_through: through }), false, null],
  ["first launch", s({ syncing: true, files_loaded: 40, files_total: 192 }), false, "Loading history: 40 of 192 files"],
  ["a routine update is not news", s({ syncing: true, files_total: 2 }), false, null],
  ["offline", s({ offline: true, data_through: through }), false, `Offline. Showing data from ${localDateTime(through)}.`],
  ["offline, never loaded", s({ offline: true }), false, "Offline. Connect to the internet to load the first events."],
  ["server stopped", undefined, true, "The Geo Tracker server is not answering. Start it again with make run."],
])("%s", (_, status, unreachable, expected) => {
  expect(notice(status, unreachable)).toBe(expected);
});
