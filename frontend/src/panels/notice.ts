import type { Status } from "../api";
import { localDateTime } from "../format";

const ROUTINE_FILES = 8; // two hours of files; anything longer is worth telling the user about

/** The one line shown under the top bar, or null when all is well. */
export function notice(status: Status | undefined, unreachable: boolean): string | null {
  if (unreachable) return "The Geo Tracker server is not answering. Start it again with make run.";
  if (!status) return null;
  if (status.offline)
    return status.data_through
      ? `Offline. Showing data from ${localDateTime(status.data_through)}.`
      : "Offline. Connect to the internet to load the first events.";
  if (status.syncing && status.files_total > ROUTINE_FILES)
    return `Loading history: ${status.files_loaded} of ${status.files_total} files`;
  return null;
}
