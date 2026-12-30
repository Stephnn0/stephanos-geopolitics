import { type QueryKey, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import * as api from "./api";
import { editAnalysis, useDrafts } from "./drafts";
import { useTracker } from "./state";

export function useStatus() {
  return useQuery({
    queryKey: ["status"],
    queryFn: ({ signal }) => api.fetchStatus(signal),
    // Quick while history loads, so the list visibly fills in; otherwise just often enough.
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

/** Checks for new events now. What it brings is fetched as after any other check. */
export function useRefresh() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.refresh,
    onSuccess: async (status) => {
      await client.cancelQueries({ queryKey: ["status"] });
      client.setQueryData(["status"], status);
    },
  });
}

export function useTop() {
  return useQuery({ queryKey: ["live", "top"], queryFn: ({ signal }) => api.fetchTop(signal) });
}

const MOST = 40; // the server answers no more at once

/** Short descriptions of the stories behind these events. The first time they can take some seconds. */
export function useSummaries(events: { id: number }[] | undefined) {
  const ids = (events ?? []).slice(0, MOST).map((e) => e.id);
  return useQuery({
    queryKey: ["summaries", ids],
    queryFn: ({ signal }) => api.fetchSummaries(ids, signal),
    enabled: ids.length > 0,
    staleTime: 60 * 60_000,
    placeholderData: (previous) => previous, // keyed by event, so an older answer is never wrong
  });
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

export function useFeed() {
  const { categories } = useTracker();
  return useQuery({
    queryKey: ["live", "feed", categories],
    queryFn: ({ signal }) => api.fetchFeed(categories, signal),
    placeholderData: (previous) => previous,
  });
}

export function usePair(a: string, b: string) {
  return useQuery({ queryKey: ["live", "pair", a, b], queryFn: ({ signal }) => api.fetchPair(a, b, signal) });
}

/** Outside datasets change daily at most; the backend decides when to download again. */
const OUTSIDE = { staleTime: 60 * 60_000 };

export function useAbout(iso3: string) {
  return useQuery({ ...OUTSIDE, queryKey: ["about", iso3], queryFn: ({ signal }) => api.fetchAbout(iso3, signal) });
}

export function useLeaders(iso3: string) {
  return useQuery({ ...OUTSIDE, queryKey: ["leaders", iso3], queryFn: ({ signal }) => api.fetchLeaders(iso3, signal) });
}

export function usePast(iso3: string) {
  return useQuery({ queryKey: ["past", iso3], queryFn: ({ signal }) => api.fetchPast(iso3, signal) });
}

export function usePastYear(iso3: string, year: number) {
  return useQuery({ queryKey: ["past", iso3, year], queryFn: ({ signal }) => api.fetchPastYear(iso3, year, signal) });
}

export function usePeople(iso3: string) {
  return useQuery({ queryKey: ["people", iso3], queryFn: ({ signal }) => api.fetchPeople(iso3, signal) });
}

export function useRanking(key: string) {
  return useQuery({
    ...OUTSIDE,
    queryKey: ["ranking", key],
    queryFn: ({ signal }) => api.fetchRanking(key, signal),
    placeholderData: (previous) => previous,
  });
}

export function useSources(days: api.SourceDays) {
  return useQuery({
    queryKey: ["live", "sources", days],
    queryFn: ({ signal }) => api.fetchSources(days, signal),
    placeholderData: (previous) => previous,
  });
}

export function useStories(by: { outlet: string } | { reporter: string }) {
  return useQuery({ queryKey: ["live", "stories", by], queryFn: ({ signal }) => api.fetchStories(by, signal) });
}

export function useForecast(iso3: string) {
  return useQuery({ ...OUTSIDE, queryKey: ["forecast", iso3], queryFn: ({ signal }) => api.fetchForecast(iso3, signal) });
}

export function useSanctions(iso3: string) {
  return useQuery({ ...OUTSIDE, queryKey: ["sanctions", iso3], queryFn: ({ signal }) => api.fetchSanctions(iso3, signal) });
}

export function useProfiles(iso3: string[]) {
  return useQuery({
    ...OUTSIDE,
    queryKey: ["profile", iso3],
    queryFn: ({ signal }) => api.fetchProfiles(iso3, signal),
    placeholderData: (previous) => previous,
  });
}

/** An empty code means the world. */
export function useRisk(iso3: string) {
  return useQuery({
    ...OUTSIDE,
    queryKey: ["risk", iso3],
    queryFn: ({ signal }) => api.fetchRisk(iso3, signal),
    placeholderData: (previous) => previous,
  });
}

export function useForecasts() {
  return useQuery({ ...OUTSIDE, queryKey: ["forecasts"], queryFn: ({ signal }) => api.fetchForecasts(signal) });
}

export function useChokepoints() {
  const { window } = useTracker();
  return useQuery({
    queryKey: ["live", "chokepoints", window],
    queryFn: ({ signal }) => api.fetchChokepoints(window, signal),
    placeholderData: (previous) => previous,
  });
}

/** For writes that answer with the whole new list, which then replaces the one on screen. */
function useSave<Input, List>(queryKey: QueryKey, save: (input: Input) => Promise<List>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: async (list) => {
      await client.cancelQueries({ queryKey }); // an older answer still on its way must not win
      client.setQueryData(queryKey, list);
    },
  });
}

const WATCHED = ["watched"];
const SIGNPOSTS = ["live", "signposts"];

export function useWatched() {
  return useQuery({ queryKey: WATCHED, queryFn: ({ signal }) => api.fetchWatched(signal) });
}

export function useSetWatched() {
  return useSave(WATCHED, ({ iso3, on }: { iso3: string; on: boolean }) => api.setWatched(iso3, on));
}

export function useSignposts() {
  return useQuery({ queryKey: SIGNPOSTS, queryFn: ({ signal }) => api.fetchSignposts(signal) });
}

export const useAddSignpost = () => useSave(SIGNPOSTS, api.addSignpost);
export const useRemoveSignpost = () => useSave(SIGNPOSTS, api.removeSignpost);
export const useSeeSignposts = () => useSave(SIGNPOSTS, api.seeSignposts);

const JOURNAL = ["journal"];

export function useJournal() {
  return useQuery({ queryKey: JOURNAL, queryFn: ({ signal }) => api.fetchJournal(signal) });
}

export const useAddForecast = () => useSave(JOURNAL, api.addForecast);
export const useUpdateForecast = () => useSave(JOURNAL, api.updateForecast);
export const useResolveForecast = () => useSave(JOURNAL, api.resolveForecast);
export const useDeleteForecast = () => useSave(JOURNAL, api.deleteForecast);

const ANALYSES = ["analyses"];

export function useAnalyses() {
  return useQuery({ queryKey: ANALYSES, queryFn: ({ signal }) => api.fetchAnalyses(signal) });
}

export const useDeleteAnalysis = () => useSave(ANALYSES, api.deleteAnalysis);

/** Puts one saved analysis into the list on screen, first because it was edited last. */
function usePutAnalysis() {
  const client = useQueryClient();
  return (saved: api.Analysis) =>
    client.setQueryData<api.Analysis[]>(ANALYSES, (all = []) => [saved, ...all.filter((a) => a.id !== saved.id)]);
}

export function useAddAnalysis() {
  const put = usePutAnalysis();
  return useMutation({ mutationFn: api.addAnalysis, onSuccess: put });
}

export function useAnalysisEditor(saved: api.Analysis) {
  const put = usePutAnalysis();
  const { current, problem } = useDrafts();
  return {
    analysis: current(saved),
    problem: problem(saved.id),
    edit: (change: Partial<api.Analysis>) => editAnalysis(saved, change, put),
  };
}
