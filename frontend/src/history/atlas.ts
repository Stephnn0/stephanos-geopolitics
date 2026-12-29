/** The 20 bundled history maps, made by backend/scripts/build_history.py. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export type Power = {
  name: string;
  /** One power through its names: Han, Tang, Ming and Qing China share a line. */
  line: string;
  color: number;
  /** Million km². */
  area: number;
  /** Where its label goes, in percent of the map. */
  at: [number, number];
};
export type MapInfo = {
  id: string; year: number; label: string; title: string; text: string; note: string; source: string; powers: Power[];
};
export type Atlas = { viewBox: number[]; maps: MapInfo[] };
export type Shape = { name: string | null; power: number | null; ruler: string | null; d: string };
export type LoadedMap = MapInfo & { shapes: Shape[] };

/** Slots checked for color-blind separation against the map's background. */
export const COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];

async function load<T>(name: string, signal: AbortSignal): Promise<T> {
  const resp = await fetch(`/history/${name}.json`, { signal });
  if (!resp.ok) throw new Error(`${name}: HTTP ${resp.status}`);
  return resp.json();
}

export const useAtlas = () =>
  useQuery({ queryKey: ["atlas"], queryFn: ({ signal }) => load<Atlas>("index", signal), staleTime: Infinity });

const mapQuery = (info: MapInfo) => ({
  queryKey: ["atlas", info.id],
  // The details travel with the shapes, so a map is never shown with another map's names.
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<LoadedMap> => ({
    ...info, ...(await load<{ shapes: Shape[] }>(info.id, signal)),
  }),
  staleTime: Infinity,
});

/** One map, keeping the previous one on screen until it arrives, and fetching the next ahead of time. */
export function useMap(maps: MapInfo[], index: number) {
  const client = useQueryClient();
  const next = maps[index + 1];
  useEffect(() => {
    if (next) void client.prefetchQuery(mapQuery(next));
  }, [next, client]);
  return useQuery({ ...mapQuery(maps[index]), placeholderData: (previous?: LoadedMap) => previous });
}

/** Two significant figures, because the borders are no more exact than that. */
export function sizeText(million: number): string {
  if (million >= 1) return `${million.toFixed(1)} million km²`;
  return `${Number((million * 1e6).toPrecision(2)).toLocaleString("en")} km²`;
}
