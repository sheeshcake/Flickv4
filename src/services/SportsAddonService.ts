import AsyncStorage from '@react-native-async-storage/async-storage';

const URL_KEY = 'flick.liveSportsAddon.url';
export interface SportsAddonMeta {
  id: string;
  type: string;
  name: string;
  genres?: string[];
  poster?: string;
  description?: string;
  releaseInfo?: string;
}
export interface SportsAddonStream {
  name?: string;
  title?: string;
  url?: string;
  externalUrl?: string;
  resolution?: string;
  bitrate?: string | null;
  behaviorHints?: { proxyHeaders?: { request?: Record<string, string> } };
}
const normalize = (url: string) => url.trim().replace(/\/+$/, '');
async function requestJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Sports server returned HTTP ${response.status}`);
  return response.json() as Promise<T>;
}
export const SportsAddonService = {
  defaultUrl: 'http://192.168.4.112:7000',
  async getUrl() {
    return (await AsyncStorage.getItem(URL_KEY)) || this.defaultUrl;
  },
  async setUrl(url: string) {
    const clean = normalize(url);
    if (!/^https?:\/\//i.test(clean)) throw new Error('Enter a valid http:// or https:// server URL.');
    await requestJson(`${clean}/manifest.json`);
    await AsyncStorage.setItem(URL_KEY, clean);
    return clean;
  },
  async getLiveEvents(baseUrl: string) {
    const data = await requestJson<{ metas?: SportsAddonMeta[] }>(
      `${normalize(baseUrl)}/catalog/tv/nuvio_sports_live.json`,
    );
    return Array.isArray(data.metas) ? data.metas : [];
  },
  async getStreams(baseUrl: string, id: string) {
    const data = await requestJson<{ streams?: SportsAddonStream[] }>(
      `${normalize(baseUrl)}/stream/tv/${encodeURIComponent(id)}.json`,
    );
    return Array.isArray(data.streams) ? data.streams : [];
  },
};
