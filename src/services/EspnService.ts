import type { SportsEvent } from '@/src/services/SportsService';

/** Team lists, next games and live scores from ESPN's public site API (no key needed). */
const ROOT = 'https://site.api.espn.com/apis/site/v2/sports';

export interface LeagueDef {
  key: string;
  sport: string;
  name: string;
  path: string;
}

export const SPORT_GROUPS: { sport: string; emoji: string }[] = [
  { sport: 'Football', emoji: '🏈' },
  { sport: 'Basketball', emoji: '🏀' },
  { sport: 'Baseball', emoji: '⚾' },
  { sport: 'Hockey', emoji: '🏒' },
  { sport: 'Soccer', emoji: '⚽' },
];

export const LEAGUES: LeagueDef[] = [
  { key: 'nfl', sport: 'Football', name: 'NFL', path: 'football/nfl' },
  { key: 'cfb', sport: 'Football', name: 'College football', path: 'football/college-football' },
  { key: 'nba', sport: 'Basketball', name: 'NBA', path: 'basketball/nba' },
  { key: 'wnba', sport: 'Basketball', name: 'WNBA', path: 'basketball/wnba' },
  { key: 'mlb', sport: 'Baseball', name: 'MLB', path: 'baseball/mlb' },
  { key: 'nhl', sport: 'Hockey', name: 'NHL', path: 'hockey/nhl' },
  { key: 'mls', sport: 'Soccer', name: 'MLS', path: 'soccer/usa.1' },
  { key: 'epl', sport: 'Soccer', name: 'Premier League', path: 'soccer/eng.1' },
  { key: 'laliga', sport: 'Soccer', name: 'La Liga', path: 'soccer/esp.1' },
  { key: 'bundesliga', sport: 'Soccer', name: 'Bundesliga', path: 'soccer/ger.1' },
  { key: 'seriea', sport: 'Soccer', name: 'Serie A', path: 'soccer/ita.1' },
];

export const leagueByKey = (key: string): LeagueDef | undefined => LEAGUES.find((l) => l.key === key);

export interface EspnTeam {
  id: string;
  name: string;
  badge?: string;
  leagueKey: string;
}

export interface EspnEvent extends SportsEvent {
  teamIds: string[];
}

type Json = Record<string, any>;

const getJson = async (url: string): Promise<Json> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Json;
  } finally {
    clearTimeout(timeout);
  }
};

const teamsCache = new Map<string, EspnTeam[]>();

const getTeams = async (leagueKey: string): Promise<EspnTeam[]> => {
  const cached = teamsCache.get(leagueKey);
  if (cached) return cached;
  const league = leagueByKey(leagueKey);
  if (!league) return [];
  const body = await getJson(`${ROOT}/${league.path}/teams?limit=500`);
  const raw: Json[] = body?.sports?.[0]?.leagues?.[0]?.teams ?? [];
  const list = raw
    .map((t) => t.team as Json)
    .filter((t) => t?.id && t?.displayName)
    .map((t) => ({
      id: String(t.id),
      name: String(t.displayName),
      badge: t.logos?.[0]?.href as string | undefined,
      leagueKey,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  teamsCache.set(leagueKey, list);
  return list;
};

const scoreOf = (c: Json): number | undefined => {
  const s = c?.score;
  const v = typeof s === 'object' && s ? (s.value ?? s.displayValue) : s;
  const n = Number(v);
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? undefined : n;
};

const toEvent = (e: Json, league: LeagueDef): EspnEvent | null => {
  const comp = e?.competitions?.[0];
  const competitors: Json[] = comp?.competitors ?? [];
  if (!e?.id || competitors.length < 2) return null;
  const home = competitors.find((c) => c.homeAway === 'home') ?? competitors[0];
  const away = competitors.find((c) => c.homeAway === 'away') ?? competitors[1];
  const st = (comp?.status ?? e.status)?.type;
  const state = st?.state === 'in' ? 'live' : st?.state === 'post' ? 'finished' : st?.state === 'pre' ? 'upcoming' : 'other';
  const startsAt = Date.parse(e.date ?? comp?.date ?? '');
  return {
    id: String(e.id),
    title: String(e.name ?? `${away.team?.displayName} at ${home.team?.displayName}`),
    sport: league.sport,
    league: league.name,
    home: home.team?.displayName,
    away: away.team?.displayName,
    homeScore: scoreOf(home),
    awayScore: scoreOf(away),
    startsAt: Number.isNaN(startsAt) ? undefined : startsAt,
    status: String(st?.shortDetail ?? st?.description ?? ''),
    state,
    teamIds: competitors.map((c) => String(c.team?.id ?? c.id)),
  };
};

/** Upcoming (or in-progress) games for one team, soonest first. */
const nextEvents = async (leagueKey: string, teamId: string): Promise<EspnEvent[]> => {
  const league = leagueByKey(leagueKey);
  if (!league) return [];
  const body = await getJson(`${ROOT}/${league.path}/teams/${encodeURIComponent(teamId)}/schedule`);
  const cutoff = Date.now() - 4 * 3600_000;
  return ((body.events ?? []) as Json[])
    .map((e) => toEvent(e, league))
    .filter((e): e is EspnEvent => e != null && e.state !== 'finished' && (e.startsAt ?? 0) >= cutoff)
    .sort((a, b) => (a.startsAt ?? 0) - (b.startsAt ?? 0));
};

/** Today's games for a league (one request covers every team in it). */
const scoreboard = async (leagueKey: string): Promise<EspnEvent[]> => {
  const league = leagueByKey(leagueKey);
  if (!league) return [];
  const body = await getJson(`${ROOT}/${league.path}/scoreboard`);
  return ((body.events ?? []) as Json[])
    .map((e) => toEvent(e, league))
    .filter((e): e is EspnEvent => e != null);
};

export const EspnService = { getTeams, nextEvents, scoreboard };
