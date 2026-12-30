/** For tests: a government like that of the United States. */
import type { Government } from "../../api";

export const system: Government = {
  kind: "presidential", federal: true, state: "President", government: null, chosen_by: "college", deputy: true, governor_elected: false, how: "", cabinet: "appointed by the president",
  above: null, note: null, parliament: "Congress", judges: "", judges_by: ["state", "parliament"], review: true, regions: "50 states and 1 district", departments: [], agencies: [],
  chambers: [{ name: "Senate", seats: 100, direct: 100, indirect: 0, appointed: 0, parties: [["Red", 53, null], ["Blue", 45, null]], term: "6 years", elected: "2024-11-05", next: "", women: "" }],
  courts: [{ name: "Supreme Court", judges: 9 }],
};
