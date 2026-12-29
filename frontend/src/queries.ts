import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import * as api from "./api";
import { useTracker } from "./state";

export function useStatus() {
  return useQuery({
    queryKey: ["status"],
    queryFn: ({ signal }) => api.fetchStatus(signal),
    // Quick while history loads, so the map visibly fills in; otherwise just often enough.
    refetchInterval: ({ state: { data } }) => (!data || data.syncing || !data.data_through ? 3_000 : 30_000),
    refetchIntervalInBackground: true,
    staleTime: 0,
  });
}

/** Refetch everything derived from events whenever the backend has loaded more files. */
export function useLiveUpdates() {
  const client = useQueryClient();
  const { data } = useStatus();
  const version = data && `${data.data_through} ${data.files_loaded} ${data.syncing}`;
  useEffect(() => {
    if (version) void client.invalidateQueries({ queryKey: ["live"] });
  }, [version, client]);
}

export function useCountries() {
  const { window } = useTracker();
  return useQuery({
    queryKey: ["live", "countries", window],
    queryFn: ({ signal }) => api.fetchCountries(window, signal),
    placeholderData: (previous) => previous,
  });
}

export function useNow(everyMs = 60_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

export function useShapes() {
  return useQuery({
    queryKey: ["shapes"],
    queryFn: async (): Promise<GeoJSON.FeatureCollection> => {
      const resp = await fetch("/countries.geojson");
      if (!resp.ok) throw new Error(`countries.geojson: HTTP ${resp.status}`);
      return resp.json();
    },
    staleTime: Infinity,
  });
}
