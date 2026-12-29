/** Typed fetch functions for the local API. All times are UTC ISO 8601. */

export type Window = "24h" | "3d" | "7d";
export type Category = "cooperation" | "tension" | "protest" | "military" | "sanctions" | "violence";

export type Status = {
  last_success: string | null;
  last_error: string | null;
  offline: boolean;
  syncing: boolean;
  files_loaded: number;
  files_total: number;
  coverage_hours: number;
  data_through: string | null;
};

export type CountryScore = {
  iso3: string;
  name: string;
  score: number | null;
  change: number | null;
  events: number;
};

export type TrackerEvent = {
  id: number;
  added_at: string;
  iso3: string;
  category: Category;
  actor1: string;
  actor2: string;
  place: string;
  lat: number | null;
  lon: number | null;
  mentions: number;
  url: string;
};

export type Pair = { iso3: string; name: string; events: number; avg_goldstein: number };

export type CountryDetail = CountryScore & {
  mix: Record<Category, number>;
  top_events: TrackerEvent[];
  hostile: Pair[];
  friendly: Pair[];
};

export type Headlines = {
  status: "ok" | "unavailable";
  fetched_at: string | null;
  articles: { title: string; url: string; domain: string; seen_at: string }[];
};

export type Fact = { label: string; value: number; unit: string; year: number };

async function get<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const resp = await fetch(`/api/${path}${query && `?${query}`}`, { signal });
  if (!resp.ok) throw new Error(`${path}: HTTP ${resp.status}`);
  return resp.json();
}

export const fetchStatus = (signal?: AbortSignal) => get<Status>("status", {}, signal);

export const fetchCountries = (window: Window, signal?: AbortSignal) =>
  get<CountryScore[]>("countries", { window }, signal);

export const fetchEvents = (window: Window, categories: Category[], signal?: AbortSignal) =>
  get<TrackerEvent[]>("events", { window, categories: categories.join() }, signal);

export const fetchFeed = (categories: Category[], signal?: AbortSignal) =>
  get<TrackerEvent[]>("feed", { categories: categories.join() }, signal);

export const fetchCountry = (iso3: string, window: Window, categories: Category[], signal?: AbortSignal) =>
  get<CountryDetail>(`country/${iso3}`, { window, categories: categories.join() }, signal);

export const fetchHeadlines = (iso3: string, signal?: AbortSignal) =>
  get<Headlines>(`country/${iso3}/headlines`, {}, signal);

export const fetchFacts = (iso3: string, signal?: AbortSignal) =>
  get<Fact[]>(`country/${iso3}/facts`, {}, signal);
