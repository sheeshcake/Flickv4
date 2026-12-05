/** Matches a sports fixture to playlist channels by team / league name. */
export interface MatchableChannel {
  id: string;
  name: string;
  categories: string[];
}

export interface MatchableEvent {
  home?: string;
  away?: string;
  league?: string;
  title?: string;
}

const GENERIC = new Set([
  'united', 'city', 'real', 'club', 'team', 'state', 'sporting', 'town',
  'athletic', 'rovers', 'county', 'university', 'national', 'league', 'cup',
  'americans', 'sports', 'sport',
]);

const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const teamTokens = (team?: string): string[] => {
  if (!team) return [];
  const full = norm(team);
  const words = full.split(' ').filter((w) => w.length >= 4 && !GENERIC.has(w));
  return [...new Set([full, ...words])].filter(Boolean);
};

export const matchChannels = <T extends MatchableChannel>(
  event: MatchableEvent,
  channels: T[],
  limit = 6,
): T[] => {
  const tokens = [...teamTokens(event.home), ...teamTokens(event.away)];
  const league = event.league ? norm(event.league) : '';
  const scored: { channel: T; score: number }[] = [];

  for (const channel of channels) {
    const hay = ` ${norm([channel.name, ...channel.categories].join(' '))} `;
    let score = 0;
    for (const t of tokens) if (hay.includes(` ${t} `)) score += t.includes(' ') ? 3 : 2;
    if (league && hay.includes(` ${league} `)) score += 1;
    if (score > 0) scored.push({ channel, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.channel);
};
