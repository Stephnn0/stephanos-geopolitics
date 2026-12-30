/** The real map file, for tests. */
import raw from "../../public/countries.geojson?raw";
import type { Source } from "./shapes";

export const source: Source = JSON.parse(raw);
