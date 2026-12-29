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

export function useCountry(iso3: string) {
  const { window, categories } = useTracker();
  return useQuery({
    queryKey: ["live", "country", iso3, window, categories],
    queryFn: ({ signal }) => api.fetchCountry(iso3, window, categories, signal),
    // Keep showing this country while its window or filter changes, but never another country.
    placeholderData: (previous) => (previous?.iso3 === iso3 ? previous : undefined),
  });
}

export function useHeadlines(iso3: string) {
  return useQuery({
    queryKey: ["headlines", iso3],
    queryFn: ({ signal }) => api.fetchHeadlines(iso3, signal),
    staleTime: 30 * 60_000,
    refetchInterval: ({ state: { data } }) => (data?.status === "unavailable" ? 60_000 : false),
  });
}

export function useFacts(iso3: string) {
  return useQuery({
    queryKey: ["facts", iso3],
    queryFn: ({ signal }) => api.fetchFacts(iso3, signal),
    staleTime: 24 * 3600_000,
  });
}

export function useEvents() {
  const { window, categories } = useTracker();
  return useQuery({
    queryKey: ["live", "events", window, categories],
    queryFn: ({ signal }) => api.fetchEvents(window, categories, signal),
    placeholderData: (previous) => previous,
  });
}

export function useFeed() {
  const { categories } = useTracker();
  return useQuery({
    queryKey: ["live", "feed", categories],
    queryFn: ({ signal }) => api.fetchFeed(categories, signal),
    placeholderData: (previous) => previous,
  });
}
