import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Fixtures / live scores from TheSportsDB (https://www.thesportsdb.com/).
 * The old public key "3" was disabled; "123" is the current test key; set EXPO_PUBLIC_SPORTSDB_KEY to
 * your own key to raise the limit.
 */
const API_KEY = process.env.EXPO_PUBLIC_SPORTSDB_KEY?.trim() || '123';
const API_ROOT = `https://www.thesportsdb.com/api/v1/json/${API_KEY}`;
const CACHE_PREFIX = 'flick.sports.events.';
const CACHE_TTL_MS = 2 * 60 * 1000;

export const SPORTS = [
  'Soccer',
  'Basketball',
  'American Football',
  'Baseball',
  'Ice Hockey',
  'Motorsport',
  'Fighting',
  'Rugby',
  'Cricket',
] as const;
export type SportName = (typeof SPORTS)[number];

export type SportsEventState = 'upcoming' | 'live' | 'finished' | 'other';

export interface SportsEvent {
  id: string;
  title: string;
  sport: string;
  league: string;
  home?: string;
  away?: string;
  homeScore?: number;
  awayScore?: number;
  /** Epoch ms, when the API provides a start time. */
  startsAt?: number;
  status: string;
  state: SportsEventState;
}

type RawEvent = Record<string, string | null | undefined>;

const toNumber = (v: string | null | undefined): number | undefined => {
  if (v == null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/** `strTimestamp` is UTC without a zone suffix, e.g. "2026-12-05T15:00:00". */
const parseStart = (e: RawEvent): number | undefined => {
  const ts = e.strTimestamp;
  if (ts) {
    const ms = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(ts) ? ts : `${ts}Z`);
    if (Number.isFinite(ms)) return ms;
  }
  if (e.dateEvent && e.strTime) {
    const ms = Date.parse(`${e.dateEvent}T${e.strTime}Z`);
    if (Number.isFinite(ms)) return ms;
  }
  return undefined;
};

const FINISHED_RE = /finish|^ft$|after|final|full time|ended|aet|pen/i;
const UPCOMING_RE = /not started|^ns$|scheduled|^tbd$|postponed|^$/i;
const LIVE_RE = /live|^\d+'?$|1h|2h|ht|half|quarter|q[1-4]|inning|period|overtime|ot|in play|break/i;

export const classifyState = (
  status: string,
  hasScore: boolean,
  startsAt: number | undefined,
  now: number,
): SportsEventState => {
  const s = status.trim();
  if (/postponed|cancel|abandon/i.test(s)) return 'other';
  if (FINISHED_RE.test(s)) return 'finished';
  if (UPCOMING_RE.test(s)) {
    if (startsAt == null || startsAt > now) return 'upcoming';
    if (!hasScore) return 'upcoming';
    return now - startsAt < 3 * 3600_000 ? 'live' : 'finished';
  }
  return LIVE_RE.test(s) ? 'live' : 'other';
};

export const normalizeEvent = (e: RawEvent, now = Date.now()): SportsEvent | null => {
  if (!e.idEvent) return null;
  const homeScore = toNumber(e.intHomeScore);
  const awayScore = toNumber(e.intAwayScore);
  const startsAt = parseStart(e);
  const status = (e.strStatus ?? e.strProgress ?? '').toString();
  return {
    id: e.idEvent,
    title: e.strEvent ?? `${e.strHomeTeam ?? ''} vs ${e.strAwayTeam ?? ''}`.trim(),
    sport: e.strSport ?? '',
    league: e.strLeague ?? '',
    home: e.strHomeTeam ?? undefined,
    away: e.strAwayTeam ?? undefined,
    homeScore,
    awayScore,
    startsAt,
    status,
    state: classifyState(status, homeScore != null || awayScore != null, startsAt, now),
  };
};

const ymd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const dateForOffset = (offsetDays: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return ymd(d);
};

export const friendlySportsError = (error: unknown): string => {
  const raw = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (raw.includes('429')) return 'Too many sports requests. Wait a minute and try again.';
  if (raw.includes('network') || raw.includes('failed to fetch') || raw.includes('abort')) {
    return 'Could not reach the sports data service. Check your connection.';
  }
  return 'Sports data is temporarily unavailable. Please try again.';
};

const getEvents = async (
  date: string,
  sport: SportName,
  opts: { refresh?: boolean } = {},
): Promise<SportsEvent[]> => {
  const cacheKey = `${CACHE_PREFIX}${date}.${sport}`;
  if (!opts.refresh) {
    try {
      const raw = await AsyncStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw) as { at: number; events: SportsEvent[] };
        if (Date.now() - cached.at < CACHE_TTL_MS) return cached.events;
      }
    } catch {
      /* ignore cache errors */
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const url = `${API_ROOT}/eventsday.php?d=${date}&s=${encodeURIComponent(sport)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Sports request failed (${res.status}).`);
    const body = (await res.json()) as { events?: RawEvent[] | null };
    const now = Date.now();
    const events = (body.events ?? [])
      .map((e) => normalizeEvent(e, now))
      .filter((e): e is SportsEvent => e != null)
      .sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0));
    try {
      await AsyncStorage.setItem(cacheKey, JSON.stringify({ at: now, events }));
    } catch {
      /* ignore */
    }
    return events;
  } finally {
    clearTimeout(timeout);
  }
};

export interface SportsTeam {
  id: string;
  name: string;
  sport: string;
  league: string;
  badge?: string;
}

const getJson = async <T,>(path: string): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${API_ROOT}/${path}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Sports request failed (${res.status}).`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
};

const searchTeams = async (query: string): Promise<SportsTeam[]> => {
  const q = query.trim();
  if (q.length < 2) return [];
  const body = await getJson<{ teams?: RawEvent[] | null }>(`searchteams.php?t=${encodeURIComponent(q)}`);
  return (body.teams ?? [])
    .filter((t) => t.idTeam && t.strTeam)
    .map((t) => ({
      id: String(t.idTeam),
      name: String(t.strTeam),
      sport: t.strSport ?? '',
      league: t.strLeague ?? '',
      badge: (t.strBadge ?? t.strTeamBadge) || undefined,
    }));
};

/** Upcoming fixtures for a team (the API returns the next handful). */
const nextEvents = async (teamId: string): Promise<SportsEvent[]> => {
  const body = await getJson<{ events?: RawEvent[] | null }>(`eventsnext.php?id=${encodeURIComponent(teamId)}`);
  const now = Date.now();
  return (body.events ?? [])
    .map((e) => normalizeEvent(e, now))
    .filter((e): e is SportsEvent => e != null)
    .sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0));
};

const lookupEvent = async (eventId: string): Promise<SportsEvent | null> => {
  const body = await getJson<{ events?: RawEvent[] | null }>(`lookupevent.php?id=${encodeURIComponent(eventId)}`);
  const raw = body.events?.[0];
  return raw ? normalizeEvent(raw, Date.now()) : null;
};

export const SportsService = { getEvents, searchTeams, nextEvents, lookupEvent };
