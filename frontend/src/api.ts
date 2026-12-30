import type { BlockKey } from "./blocks";
/** Typed fetch functions for the local API. All times are UTC ISO 8601. */
import type { AnalysisBody } from "./ach";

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

/** iso2 is what flags are keyed by; everything else uses iso3. */
export type CountryRef = { iso3: string; iso2: string; name: string };

export type CountryScore = CountryRef & {
  continent: string;
  score: number | null;
  change: number | null;
  events: number;
  /** How many of those events are verbal or material conflict. */
  conflicts: number;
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
  /** Who acted, then where it happened, without repeats. */
  involved: CountryRef[];
  /** Different websites carrying the same story. */
  outlets: number;
};

/** What the page behind an event says of itself. Null where it says nothing. */
export type Summary = { title: string | null; text: string | null };

/** What an event says of itself; past events carry no more than this. */
export type EventCore = Pick<TrackerEvent, "id" | "category" | "actor1" | "actor2" | "place" | "url">;

export type PastEvent = EventCore & { day: string; iso3: string; mentions: number; involved: CountryRef[]; people: string[] };
/** Counts are from one day a week. `score` is null when there is too little news. */
export type PastYear = { year: number; events: number; conflicts: number; score: number | null };
export type Past = { years: PastYear[]; months: { month: string; score: number | null; bad: number | null; good: number | null }[] };
export type PastDetail = {
  events: PastEvent[];
  people: { name: string; weeks: number; stories: number }[];
  websites: { domain: string; events: number }[];
};
export type NamedPerson = { name: string; days: number; stories: number };

export type Pair = CountryRef & { events: number; avg_goldstein: number };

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

/** Null means no data for that day. `full` is false when part of the day is missing. */
export type PairDay = {
  day: string;
  conflicts: number | null;
  cooperation: number | null;
  goldstein: number | null;
  full: boolean;
};

export type PairDetail = {
  a: CountryRef;
  b: CountryRef;
  days: PairDay[];
  /** UN General Assembly positions. `rank` is how close b is to a among all countries. */
  votes: { year: number; a: number; b: number; gap: number; rank: number; of: number } | null;
  events: TrackerEvent[];
};

/** When an outside dataset was downloaded. `stale` means the source could not be reached since. */
export type Age = { fetched_at: string; stale: boolean };

/** Slow facts. Each block is a list of [label, text]; paragraphs are split by a line break. */
export type About = CountryRef & {
  as_of: string;
  long_name: string;
  government: string;
  capital: string;
  founded: string;
  background: string;
  blocks: Record<BlockKey, [string, string][]>;
};
/** `as_of` is the date of the directory that lists this person; Wikidata gives `since` instead. */
export type Leader = {
  name: string;
  office: string;
  since: string | null;
  party: string | null;
  id: string | null;
  source: string;
  as_of: string | null;
};
export type Leaders = Age & { missing: string[]; people: Leader[] };

export type Figure = { key: string; block: BlockKey; label: string; unit: string };
export type Ranking = Age & {
  metrics: Figure[];
  metric: Figure;
  countries: (CountryRef & { value: number; year: number; rank: number })[];
};

export type SourceDays = 7 | 30 | 400;
export type Outlet = { domain: string; name: string; stories: number; reporters: number };
export type Reporter = { name: string; stories: number; outlets: { domain: string; name: string }[] };
export type AllSources = {
  stories: number;
  outlet_count: number;
  reporter_count: number;
  /** Share of stored stories that name a person, 0 to 1. */
  named: number | null;
  reporters_since: string | null;
  outlets: Outlet[];
  reporters: Reporter[];
  data: { name: string; domain: string; url: string; gives: string }[];
};
export type Story = { url: string; title: string; domain: string; added_at: string };

/** `chance` is 0 to 1, of 25 or more battle deaths that month. */
export type ForecastMonth = { month: string; deaths: number; chance: number };
export type CountryForecast = Age & { months: ForecastMonth[] };
export type AllForecasts = Age & { countries: (CountryRef & ForecastMonth)[] };

export type SanctionsList = Age & { names: number; programs: [string, number][] };

/** `rank` is null when there is no value, or only one too old to rank. */
export type Metric = {
  label: string;
  unit: string;
  value: number | null;
  year: number | null;
  rank: number | null;
  of: number;
};
export type Profile = CountryRef & { domains: { key: string; label: string; metrics: Metric[] }[] };
export type Profiles = Age & { missing: string[]; countries: Profile[] };

export type RiskMonth = { month: string; risk: number; threats: number; acts: number };
/** `country` is the share of articles, in percent, that are about risk involving it. */
export type Risk = Age & {
  world: RiskMonth[];
  country: { month: string; value: number }[] | null;
  available: string[];
};

export type Chokepoint = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** A yearly count divided by 365, not today's traffic. */
  ships_per_day: number | null;
  tankers_per_day: number | null;
  nearby_conflicts: number;
  events: TrackerEvent[];
};
export type Chokepoints = Age & { chokepoints: Chokepoint[] };

export type Metric24h = "score" | "conflicts" | "unusual";
/** A rule the person set. `above`: true now. `new`: came true and not looked at yet. */
export type Signpost = CountryRef & {
  id: number;
  metric: Metric24h;
  threshold: number | null;
  created_at: string;
  met_at: string | null;
  above: boolean;
  new: boolean;
};

export type JournalForecast = {
  id: number;
  question: string;
  country: CountryRef | null;
  due: string;
  created_at: string;
  /** 1 happened, 0 did not, null still open. */
  outcome: 0 | 1 | null;
  resolved_at: string | null;
  updates: { chance: number; reason: string; made_at: string }[];
  /** Brier score: 0 is perfect, always saying 50% scores 0.25. */
  score: number | null;
  /** The last estimate that counted, once answered. */
  final: number | null;
};
export type Calibration = {
  resolved: number;
  needed: number;
  score: number | null;
  bands: { from: number; to: number; count: number; average_chance: number; happened: number }[] | null;
};
export type Journal = { forecasts: JournalForecast[]; calibration: Calibration };
export type NewForecast = { question: string; iso3: string | null; due: string; chance: number; reason: string };

export type Analysis = AnalysisBody & { id: number; title: string; version: number; updated_at: string };

/** It was changed or deleted elsewhere, such as in another tab. */
export class Outdated extends Error {}

async function get<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const resp = await fetch(`/api/${path}${query && `?${query}`}`, { signal });
  if (!resp.ok) throw new Error(`${path}: HTTP ${resp.status}`);
  return resp.json();
}

async function send<T>(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  const resp = await fetch(`/api/${path}`, {
    method,
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (resp.status === 409 || resp.status === 404) throw new Outdated(path);
  if (!resp.ok) throw new Error(`${path}: HTTP ${resp.status}`);
  return resp.json();
}

export const fetchStatus = (signal?: AbortSignal) => get<Status>("status", {}, signal);

export const fetchCountries = (window: Window, signal?: AbortSignal) =>
  get<CountryScore[]>("countries", { window }, signal);


export const fetchTop = (signal?: AbortSignal) => get<TrackerEvent[]>("top", {}, signal);

export const fetchSummaries = (ids: number[], signal?: AbortSignal) =>
  get<Record<number, Summary>>("summaries", { ids: ids.join() }, signal);

export const refresh = () => send<Status>("POST", "refresh");

export const fetchFeed = (categories: Category[], signal?: AbortSignal) =>
  get<TrackerEvent[]>("feed", { categories: categories.join() }, signal);

export const fetchCountry = (iso3: string, window: Window, categories: Category[], signal?: AbortSignal) =>
  get<CountryDetail>(`country/${iso3}`, { window, categories: categories.join() }, signal);

export const fetchHeadlines = (iso3: string, signal?: AbortSignal) =>
  get<Headlines>(`country/${iso3}/headlines`, {}, signal);

export const fetchFacts = (iso3: string, signal?: AbortSignal) =>
  get<Fact[]>(`country/${iso3}/facts`, {}, signal);

/** null: this app has no stored facts about the country. */
export async function fetchAbout(iso3: string, signal?: AbortSignal): Promise<About | null> {
  const resp = await fetch(`/api/country/${iso3}/about`, { signal });
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`about: HTTP ${resp.status}`);
  return resp.json();
}

export const fetchLeaders = (iso3: string, signal?: AbortSignal) =>
  get<Leaders>(`country/${iso3}/leaders`, {}, signal);

export const fetchPast = (iso3: string, signal?: AbortSignal) => get<Past>(`country/${iso3}/past`, {}, signal);
export const fetchPastYear = (iso3: string, year: number, signal?: AbortSignal) =>
  get<PastDetail>(`country/${iso3}/past/${year}`, {}, signal);
export const fetchPeople = (iso3: string, signal?: AbortSignal) => get<NamedPerson[]>(`country/${iso3}/people`, {}, signal);

export const fetchRanking = (key: string, signal?: AbortSignal) => get<Ranking>(`rankings/${key}`, {}, signal);

export const fetchSources = (days: SourceDays, signal?: AbortSignal) =>
  get<AllSources>("sources", { days: String(days) }, signal);

export const fetchStories = (by: { outlet: string } | { reporter: string }, signal?: AbortSignal) =>
  get<Story[]>("stories", { ...by }, signal);

export const fetchPair = (a: string, b: string, signal?: AbortSignal) =>
  get<PairDetail>(`pair/${a}/${b}`, {}, signal);

export const fetchForecast = (iso3: string, signal?: AbortSignal) =>
  get<CountryForecast>(`country/${iso3}/forecast`, {}, signal);

export const fetchForecasts = (signal?: AbortSignal) => get<AllForecasts>("forecasts", {}, signal);

export const fetchSanctions = (iso3: string, signal?: AbortSignal) =>
  get<SanctionsList>(`country/${iso3}/sanctions`, {}, signal);

export const fetchProfiles = (iso3: string[], signal?: AbortSignal) =>
  get<Profiles>("profile", { iso3: iso3.join() }, signal);

export const fetchRisk = (iso3: string, signal?: AbortSignal) => get<Risk>("risk", iso3 ? { iso3 } : {}, signal);

export const fetchChokepoints = (window: Window, signal?: AbortSignal) =>
  get<Chokepoints>("chokepoints", { window }, signal);

export const fetchWatched = (signal?: AbortSignal) => get<string[]>("watch", {}, signal);
export const setWatched = (iso3: string, on: boolean) => send<string[]>(on ? "PUT" : "DELETE", `watch/${iso3}`);

export const fetchSignposts = (signal?: AbortSignal) => get<Signpost[]>("signposts", {}, signal);
export const addSignpost = (rule: Pick<Signpost, "iso3" | "metric" | "threshold">) =>
  send<Signpost[]>("POST", "signposts", rule);
export const removeSignpost = (id: number) => send<Signpost[]>("DELETE", `signposts/${id}`);
export const seeSignposts = () => send<Signpost[]>("POST", "signposts/seen");

export const fetchJournal = (signal?: AbortSignal) => get<Journal>("journal", {}, signal);
export const addForecast = (f: NewForecast) => send<Journal>("POST", "journal", f);
export const updateForecast = ({ id, ...estimate }: { id: number; chance: number; reason: string }) =>
  send<Journal>("POST", `journal/${id}/updates`, estimate);
export const resolveForecast = ({ id, ...answer }: { id: number; happened: boolean; known_at: string }) =>
  send<Journal>("POST", `journal/${id}/resolve`, answer);
export const deleteForecast = (id: number) => send<Journal>("DELETE", `journal/${id}`);

export const fetchAnalyses = (signal?: AbortSignal) => get<Analysis[]>("analyses", {}, signal);
export const addAnalysis = (a: AnalysisBody & { title: string }) => send<Analysis>("POST", "analyses", a);
export const saveAnalysis = ({ id, title, hypotheses, evidence, assumptions, version }: Analysis) =>
  send<Analysis>("PUT", `analyses/${id}`, { title, hypotheses, evidence, assumptions, version });
export const deleteAnalysis = (id: number) => send<Analysis[]>("DELETE", `analyses/${id}`);
