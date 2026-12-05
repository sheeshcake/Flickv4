import { dayKey, type WatchLog } from '@/src/services/WatchLogService';

const DAY = 24 * 3600 * 1000;

export interface Badge {
  id: string;
  label: string;
  emoji: string;
  earned: boolean;
}

export const hoursInLastDays = (log: WatchLog, days: number, now = Date.now()): number => {
  let secs = 0;
  for (let i = 0; i < days; i += 1) secs += log.secondsByDay[dayKey(now - i * DAY)] ?? 0;
  return secs / 3600;
};

export const totalHours = (log: WatchLog): number =>
  Object.values(log.secondsByDay).reduce((a, b) => a + b, 0) / 3600;

/** Consecutive days (ending today, or yesterday if today is empty) with any watching. */
export const streakDays = (log: WatchLog, now = Date.now()): number => {
  let streak = 0;
  let cursor = now;
  if (!(log.secondsByDay[dayKey(cursor)] > 0)) cursor -= DAY;
  while (log.secondsByDay[dayKey(cursor)] > 0) {
    streak += 1;
    cursor -= DAY;
  }
  return streak;
};

export const topShows = (log: WatchLog, limit = 5): { title: string; count: number }[] => {
  const counts = new Map<string, number>();
  for (const e of log.events) counts.set(e.title, (counts.get(e.title) ?? 0) + 1);
  return [...counts.entries()]
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
};

export const computeBadges = (log: WatchLog, now = Date.now()): Badge[] => {
  const movies = log.events.filter((e) => e.media === 'movie').length;
  const episodes = log.events.filter((e) => e.media === 'tv').length;
  const nightOwl = log.events.some((e) => {
    const h = new Date(e.at).getHours();
    return h >= 23 || h < 4;
  });
  return [
    { id: 'first', label: 'First watch', emoji: '🎬', earned: log.events.length >= 1 },
    { id: 'movies10', label: '10 movies', emoji: '🍿', earned: movies >= 10 },
    { id: 'eps25', label: '25 episodes', emoji: '📺', earned: episodes >= 25 },
    { id: 'streak7', label: '7-day streak', emoji: '🔥', earned: streakDays(log, now) >= 7 },
    { id: 'hours25', label: '25 hours', emoji: '⏱️', earned: totalHours(log) >= 25 },
    { id: 'owl', label: 'Night owl', emoji: '🦉', earned: nightOwl },
  ];
};

export const formatHours = (h: number): string =>
  h < 1 ? `${Math.round(h * 60)}m` : `${h.toFixed(1)}h`;
