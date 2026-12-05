import AsyncStorage from '@react-native-async-storage/async-storage';
import { getActiveProfileId, profileKey } from '@/src/profiles/profileStorage';
import { scopedKey } from '@/src/profiles/profileLogic';
import { getTitle, type MediaItem } from '@/src/types';

/**
 * Per-profile watch log: seconds watched per day plus a list of completed
 * titles. Powers the Stats screen and badges. Stored locally on the device.
 */
export const WATCH_LOG_KEY = 'flick.watchLog';
const MAX_EVENTS = 600;

export interface WatchEvent {
  id: number;
  media: 'movie' | 'tv';
  title: string;
  poster: string | null;
  season?: number;
  episode?: number;
  at: number;
}

export interface WatchLog {
  /** seconds watched, keyed by local YYYY-MM-DD */
  secondsByDay: Record<string, number>;
  events: WatchEvent[];
}

const empty = (): WatchLog => ({ secondsByDay: {}, events: [] });

const cache = new Map<string, WatchLog>();

export const dayKey = (ms: number): string => {
  const d = new Date(ms);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

const parse = (raw: string | null): WatchLog => {
  if (!raw) return empty();
  try {
    const p = JSON.parse(raw) as Partial<WatchLog>;
    return {
      secondsByDay: p.secondsByDay && typeof p.secondsByDay === 'object' ? p.secondsByDay : {},
      events: Array.isArray(p.events) ? p.events : [],
    };
  } catch {
    return empty();
  }
};

/** Read any profile's log (used by the family overview). */
export const readLogFor = async (profileId: string): Promise<WatchLog> => {
  if (profileId === getActiveProfileId() && cache.has(profileId)) {
    return cache.get(profileId) as WatchLog;
  }
  const raw = await AsyncStorage.getItem(scopedKey(WATCH_LOG_KEY, profileId)).catch(() => null);
  return parse(raw);
};

const loadActive = async (): Promise<WatchLog> => {
  const id = getActiveProfileId();
  const hit = cache.get(id);
  if (hit) return hit;
  const raw = await AsyncStorage.getItem(profileKey(WATCH_LOG_KEY)).catch(() => null);
  const log = parse(raw);
  cache.set(id, log);
  return log;
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const scheduleSave = (id: string, log: WatchLog) => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(scopedKey(WATCH_LOG_KEY, id), JSON.stringify(log)).catch(() => {});
  }, 1500);
};

export const WatchLogService = {
  /** Wipe one profile's stats. */
  async clearFor(profileId: string): Promise<void> {
    cache.delete(profileId);
    await AsyncStorage.removeItem(scopedKey(WATCH_LOG_KEY, profileId)).catch(() => {});
  },

  /** Add watched seconds (call with small deltas while playing). */
  async addSeconds(seconds: number): Promise<void> {
    if (!(seconds > 0) || seconds > 120) return;
    const id = getActiveProfileId();
    const log = await loadActive();
    const k = dayKey(Date.now());
    log.secondsByDay[k] = (log.secondsByDay[k] ?? 0) + seconds;
    scheduleSave(id, log);
  },

  /** Record a finished movie/episode (deduped within 6 hours). */
  async logCompleted(item: MediaItem, season?: number, episode?: number): Promise<void> {
    const id = getActiveProfileId();
    const log = await loadActive();
    const media = (item.media_type ?? 'movie') === 'tv' ? 'tv' : 'movie';
    const now = Date.now();
    const dup = log.events.some(
      (e) =>
        e.id === item.id &&
        e.media === media &&
        e.season === season &&
        e.episode === episode &&
        now - e.at < 6 * 3600 * 1000,
    );
    if (dup) return;
    log.events.unshift({
      id: item.id,
      media,
      title: getTitle(item),
      poster: item.poster_path ?? null,
      season,
      episode,
      at: now,
    });
    if (log.events.length > MAX_EVENTS) log.events.length = MAX_EVENTS;
    scheduleSave(id, log);
  },
};
