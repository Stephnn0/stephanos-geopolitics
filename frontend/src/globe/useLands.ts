import { useQuery } from "@tanstack/react-query";
import { COLORS } from "./draw";
import { type Land, paint, readLands, type Source } from "./shapes";

async function loadLands(signal: AbortSignal): Promise<{ lands: Land[]; colors: Map<string, number> }> {
  const resp = await fetch("/countries.geojson", { signal });
  if (!resp.ok) throw new Error(`countries.geojson: HTTP ${resp.status}`);
  const lands = readLands((await resp.json()) as Source);
  return { lands: lands.sort((a, b) => b.size - a.size), colors: paint(lands, COLORS.length) };
}

/** The shapes of all countries, largest first, read once for the globe and every map. */
export const useLands = () => useQuery({ queryKey: ["globe"], queryFn: ({ signal }) => loadLands(signal), staleTime: Infinity });
