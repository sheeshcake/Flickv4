import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AndroidImportance,
  TriggerType,
  type TimestampTrigger,
} from '@notifee/react-native';
import { Platform } from 'react-native';
import { profileKey } from '@/src/profiles/profileStorage';
import { loadProfiles } from '@/src/profiles/profileStorage';
import { scopedKey } from '@/src/profiles/profileLogic';
import { EspnService } from '@/src/services/EspnService';
import type { SportsEvent } from '@/src/services/SportsService';

/** Favorite teams per profile, with game reminders and live score alerts. */
export const FAV_TEAMS_KEY = 'flick.favTeams';
const CHANNEL_ID = 'flick-sports';
const REMIND_PREFIX = 'fav-remind-';
const LEAD_MS = 60 * 60 * 1000;

export interface FavTeam {
  /** ESPN team id. */
  id: string;
  name: string;
  /** Key of the league in EspnService.LEAGUES. */
  leagueKey: string;
  sport: string;
  league: string;
  badge?: string;
  /** Notify one hour before a game. */
  remind: boolean;
  /** Pop up when the score changes (while the app is open). */
  scoreAlerts: boolean;
}

const parse = (raw: string | null): FavTeam[] => {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as FavTeam[];
    return Array.isArray(list) ? list.filter((t) => t && t.id && t.name && t.leagueKey) : [];
  } catch {
    return [];
  }
};

let channelReady: Promise<void> | null = null;
export const ensureSportsChannel = (): Promise<void> => {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelReady) {
    channelReady = notifee
      .createChannel({ id: CHANNEL_ID, name: 'Game alerts', importance: AndroidImportance.HIGH })
      .then(() => undefined)
      .catch(() => undefined);
  }
  return channelReady;
};

export const FavTeamsService = {
  async load(): Promise<FavTeam[]> {
    return parse(await AsyncStorage.getItem(profileKey(FAV_TEAMS_KEY)).catch(() => null));
  },

  async save(list: FavTeam[]): Promise<void> {
    await AsyncStorage.setItem(profileKey(FAV_TEAMS_KEY), JSON.stringify(list)).catch(() => {});
  },

  async requestPermission(): Promise<void> {
    try {
      await notifee.requestPermission();
    } catch {
      /* ignore */
    }
  },

  /** Show a notification right now (score alerts). */
  async notifyNow(id: string, title: string, body: string): Promise<void> {
    try {
      await ensureSportsChannel();
      await notifee.displayNotification({
        id,
        title,
        body,
        android: { channelId: CHANNEL_ID, pressAction: { id: 'default' } },
      });
    } catch {
      /* ignore */
    }
  },

  /**
   * (Re)schedule "starts in an hour" reminders for every profile's favorite
   * teams. Cancels reminders for teams that were removed or switched off.
   */
  async syncReminders(): Promise<void> {
    try {
      await ensureSportsChannel();
      const existing = await notifee.getTriggerNotificationIds();
      await Promise.all(
        existing
          .filter((id) => id.startsWith(REMIND_PREFIX))
          .map((id) => notifee.cancelTriggerNotification(id)),
      );
      const { profiles } = await loadProfiles();
      const wanted = new Map<string, { event: SportsEvent; who: string[] }>();
      for (const profile of profiles) {
        const teams = parse(
          await AsyncStorage.getItem(scopedKey(FAV_TEAMS_KEY, profile.id)).catch(() => null),
        ).filter((t) => t.remind);
        for (const team of teams) {
          let events: SportsEvent[] = [];
          try {
            events = await EspnService.nextEvents(team.leagueKey, team.id);
          } catch {
            continue;
          }
          for (const ev of events.slice(0, 4)) {
            if (ev.startsAt == null || ev.startsAt - LEAD_MS <= Date.now() + 30_000) continue;
            const hit = wanted.get(ev.id) ?? { event: ev, who: [] };
            if (profiles.length > 1 && !hit.who.includes(profile.name)) hit.who.push(profile.name);
            wanted.set(ev.id, hit);
          }
        }
      }
      for (const { event, who } of wanted.values()) {
        const startsAt = event.startsAt as number;
        const trigger: TimestampTrigger = {
          type: TriggerType.TIMESTAMP,
          timestamp: startsAt - LEAD_MS,
          alarmManager: { allowWhileIdle: true },
        };
        const time = new Date(startsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        await notifee.createTriggerNotification(
          {
            id: `${REMIND_PREFIX}${event.id}`,
            title: who.length ? `${event.title} (${who.join(', ')})` : event.title,
            body: `Starts in 1 hour (${time})${event.league ? ` · ${event.league}` : ''}`,
            android: { channelId: CHANNEL_ID, pressAction: { id: 'default' } },
          },
          trigger,
        );
      }
    } catch {
      /* reminders are best effort */
    }
  },
};
