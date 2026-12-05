import AsyncStorage from '@react-native-async-storage/async-storage';
import { DaddyLiveService, type LiveChannel } from '@/src/services/DaddyLiveService';
import { parseM3u } from '@/src/utils/m3u';

/**
 * User-supplied M3U playlist for Live Sports. The app ships with no playlist;
 * the user pastes the URL of a source they have the right to watch.
 */
const URL_KEY = 'flick.sports.playlistUrl';
const ID_PREFIX = 'sports:';

const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'channel';

const getUrl = async (): Promise<string> => {
  try {
    return (await AsyncStorage.getItem(URL_KEY)) ?? '';
  } catch {
    return '';
  }
};

/** Returns an error message when the URL is not usable, otherwise null. */
export const validatePlaylistUrl = (value: string): string | null => {
  const v = value.trim();
  if (!v) return null; // empty clears the playlist
  try {
    const u = new URL(v);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return 'The playlist link must start with http:// or https://';
    }
    return null;
  } catch {
    return 'That does not look like a valid link.';
  }
};

const setUrl = async (value: string): Promise<void> => {
  const v = value.trim();
  if (!v) await AsyncStorage.removeItem(URL_KEY);
  else await AsyncStorage.setItem(URL_KEY, v);
};

const getChannels = async (): Promise<LiveChannel[]> => {
  const url = await getUrl();
  if (!url) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Playlist request failed (${res.status}).`);
    const entries = parseM3u(await res.text());
    const used = new Set<string>();
    const channels: LiveChannel[] = entries.map((entry) => {
      const base = `${ID_PREFIX}${slugify(entry.name)}`;
      let id = base;
      let n = 2;
      while (used.has(id)) id = `${base}-${n++}`;
      used.add(id);
      return {
        id,
        name: entry.name,
        letter: entry.name.match(/[A-Za-z0-9]/)?.[0]?.toUpperCase(),
        streamUrl: entry.url,
        categories: entry.group ? [entry.group] : [],
        eventTitles: [],
      };
    });
    DaddyLiveService.registerExternalStreams(channels);
    return channels;
  } finally {
    clearTimeout(timeout);
  }
};

export const SportsPlaylistService = { getUrl, setUrl, getChannels };
