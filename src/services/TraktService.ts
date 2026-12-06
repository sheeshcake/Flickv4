import AsyncStorage from '@react-native-async-storage/async-storage';
import { getActiveProfileId, profileKey } from '@/src/profiles/profileStorage';
import type { MediaItem } from '@/src/types';

/**
 * Trakt sync using the device-code login (like a smart TV): the app shows a
 * short code, you enter it at trakt.tv/activate. Each profile links its own
 * Trakt account. Playback is "scrobbled" so finished titles land in Trakt history.
 */
const API = 'https://api.trakt.tv';
// Sign-in routes live on auth.trakt.tv. This app was registered without a client secret.
const AUTH = 'https://auth.trakt.tv';
/** Public client ID of the 2%Flick Trakt app (not a secret; shown in every sign-in URL). */
const DEFAULT_CLIENT_ID = 'pq9dzK1HxTry_mbdqK0hUEXUQ9j_vPQ9EURyJTsLf7I';
const APP_KEY = 'flick.trakt.app'; // device-wide Client ID / Secret
const TOKENS_BASE = 'flick.trakt.tokens'; // per profile

export interface TraktApp {
  clientId: string;
  clientSecret: string;
}
export interface TraktTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}
export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresIn: number;
  interval: number;
}

const envApp = (): TraktApp => ({
  clientId: process.env.EXPO_PUBLIC_TRAKT_CLIENT_ID?.trim() || DEFAULT_CLIENT_ID,
  clientSecret: process.env.EXPO_PUBLIC_TRAKT_CLIENT_SECRET?.trim() ?? '',
});

let appCache: TraktApp | null = null;
const tokenCache = new Map<string, TraktTokens | null>();

export const TraktService = {
  async getApp(): Promise<TraktApp> {
    if (appCache) return appCache;
    let stored: Partial<TraktApp> = {};
    try {
      const raw = await AsyncStorage.getItem(APP_KEY);
      if (raw) stored = JSON.parse(raw) as Partial<TraktApp>;
    } catch {
      /* ignore */
    }
    const env = envApp();
    appCache = {
      clientId: stored.clientId || env.clientId,
      clientSecret: stored.clientSecret || env.clientSecret,
    };
    return appCache;
  },

  async setApp(app: TraktApp): Promise<void> {
    appCache = { clientId: app.clientId.trim(), clientSecret: app.clientSecret.trim() };
    await AsyncStorage.setItem(APP_KEY, JSON.stringify(appCache)).catch(() => {});
  },

  async getTokens(): Promise<TraktTokens | null> {
    const id = getActiveProfileId();
    if (tokenCache.has(id)) return tokenCache.get(id) ?? null;
    let tokens: TraktTokens | null = null;
    try {
      const raw = await AsyncStorage.getItem(profileKey(TOKENS_BASE));
      if (raw) tokens = JSON.parse(raw) as TraktTokens;
    } catch {
      /* ignore */
    }
    tokenCache.set(id, tokens);
    return tokens;
  },

  async saveTokens(tokens: TraktTokens | null): Promise<void> {
    tokenCache.set(getActiveProfileId(), tokens);
    if (tokens) await AsyncStorage.setItem(profileKey(TOKENS_BASE), JSON.stringify(tokens)).catch(() => {});
    else await AsyncStorage.removeItem(profileKey(TOKENS_BASE)).catch(() => {});
  },

  async isConfigured(): Promise<boolean> {
    const app = await this.getApp();
    return !!app.clientId;
  },

  async startDeviceLogin(): Promise<DeviceCode> {
    const app = await this.getApp();
    const res = await fetch(`${AUTH}/oauth/device/code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: app.clientId }),
    });
    if (!res.ok) throw new Error(`Trakt said no (${res.status}). Check the Client ID.`);
    const j = await res.json();
    return {
      deviceCode: j.device_code,
      userCode: j.user_code,
      verificationUrl: j.verification_url,
      expiresIn: j.expires_in,
      interval: j.interval,
    };
  },

  /** Poll until the user approves. Resolves true when linked, false if it expires/denied. */
  async pollDeviceLogin(code: DeviceCode, shouldStop: () => boolean): Promise<boolean> {
    const app = await this.getApp();
    const deadline = Date.now() + code.expiresIn * 1000;
    let waitMs = Math.max(code.interval, 3) * 1000;
    while (Date.now() < deadline && !shouldStop()) {
      await new Promise((r) => setTimeout(r, waitMs));
      if (shouldStop()) return false;
      const res = await fetch(`${AUTH}/oauth/device/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.deviceCode,
          client_id: app.clientId,
          ...(app.clientSecret ? { client_secret: app.clientSecret } : {}),
        }),
      }).catch(() => null);
      if (!res) continue;
      if (res.status === 200) {
        const j = await res.json();
        await this.saveTokens({
          accessToken: j.access_token,
          refreshToken: j.refresh_token,
          expiresAt: (j.created_at + j.expires_in) * 1000,
        });
        return true;
      }
      if (res.status === 429) waitMs += 1000;
      else if (res.status !== 400) return false; // 404/409/410/418: give up
    }
    return false;
  },

  async disconnect(): Promise<void> {
    const app = await this.getApp();
    const tokens = await this.getTokens();
    if (tokens) {
      await fetch(`${AUTH}/oauth/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tokens.accessToken,
          client_id: app.clientId,
          ...(app.clientSecret ? { client_secret: app.clientSecret } : {}),
        }),
      }).catch(() => {});
    }
    await this.saveTokens(null);
  },

  async accessToken(): Promise<string | null> {
    const tokens = await this.getTokens();
    if (!tokens) return null;
    if (Date.now() < tokens.expiresAt - 60_000) return tokens.accessToken;
    const app = await this.getApp();
    try {
      const res = await fetch(`${AUTH}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refresh_token: tokens.refreshToken,
          client_id: app.clientId,
          ...(app.clientSecret ? { client_secret: app.clientSecret } : {}),
          redirect_uri: 'urn:ietf:wg:oauth:2.0:oob',
          grant_type: 'refresh_token',
        }),
      });
      if (!res.ok) return null;
      const j = await res.json();
      const next: TraktTokens = {
        accessToken: j.access_token,
        refreshToken: j.refresh_token,
        expiresAt: (j.created_at + j.expires_in) * 1000,
      };
      await this.saveTokens(next);
      return next.accessToken;
    } catch {
      return null;
    }
  },

  async getUsername(): Promise<string | null> {
    const token = await this.accessToken();
    if (!token) return null;
    const app = await this.getApp();
    try {
      const res = await fetch(`${API}/users/settings`, {
        headers: {
          'Content-Type': 'application/json',
          'trakt-api-version': '2',
          'trakt-api-key': app.clientId,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return null;
      const j = await res.json();
      return j?.user?.username ?? null;
    } catch {
      return null;
    }
  },

  /** Tell Trakt about playback. Never throws; sync is best-effort. */
  async scrobble(
    action: 'start' | 'pause' | 'stop',
    item: MediaItem,
    progressPct: number,
    season?: number,
    episode?: number,
  ): Promise<void> {
    try {
      const token = await this.accessToken();
      if (!token) return;
      const app = await this.getApp();
      const tv = (item.media_type ?? 'movie') === 'tv';
      if (tv && (season == null || episode == null)) return;
      const body = tv
        ? { show: { ids: { tmdb: item.id } }, episode: { season, number: episode }, progress: progressPct }
        : { movie: { ids: { tmdb: item.id } }, progress: progressPct };
      await fetch(`${API}/scrobble/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'trakt-api-version': '2',
          'trakt-api-key': app.clientId,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
    } catch {
      /* offline or rate limited: skip */
    }
  },
};
