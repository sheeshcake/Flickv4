import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  MAIN_PROFILE_ID,
  sanitizeProfiles,
  scopedKey,
  type Profile,
} from '@/src/profiles/profileLogic';

const PROFILES_KEY = 'flick.profiles';
const ACTIVE_KEY = 'flick.activeProfile';

/** Base keys whose data is kept separately for every profile. */
export const PROFILE_SCOPED_KEYS = [
  'flick.myList',
  'flick.continueWatching',
  'flick.finishedMovies',
  'flick.subtitleSettings',
  'flick.videoQuality',
  'flick.videoAspect',
  'flick.partyDisplayName',
  'flick.liveTv.favorites',
  'flick.liveTv.recents',
  'flick.watchLog',
  'flick.favTeams',
  'flick.trakt.tokens',
] as const;

let activeProfileId = MAIN_PROFILE_ID;
let activeProfileName = 'Main';

/** Set synchronously on selection so storage reads/writes always use the right keys. */
export const setActiveProfile = (profile: Pick<Profile, 'id' | 'name'>): void => {
  activeProfileId = profile.id;
  activeProfileName = profile.name;
};

export const getActiveProfileId = (): string => activeProfileId;
export const getActiveProfileName = (): string => activeProfileName;

/** Storage key for the active profile. Call at read/write time, not at module load. */
export const profileKey = (base: string): string => scopedKey(base, activeProfileId);

export const loadProfiles = async (): Promise<{ profiles: Profile[]; activeId: string }> => {
  let profiles = sanitizeProfiles(null);
  let activeId = MAIN_PROFILE_ID;
  try {
    const raw = await AsyncStorage.getItem(PROFILES_KEY);
    if (raw) profiles = sanitizeProfiles(JSON.parse(raw));
    const storedActive = await AsyncStorage.getItem(ACTIVE_KEY);
    if (storedActive && profiles.some((p) => p.id === storedActive)) activeId = storedActive;
  } catch {
    /* fall back to defaults */
  }
  return { profiles, activeId };
};

export const saveProfiles = async (profiles: Profile[]): Promise<void> => {
  await AsyncStorage.setItem(PROFILES_KEY, JSON.stringify(profiles)).catch(() => {});
};

export const saveActiveProfileId = async (id: string): Promise<void> => {
  await AsyncStorage.setItem(ACTIVE_KEY, id).catch(() => {});
};

/** Removes every per-profile key for a deleted profile. */
export const clearProfileData = async (profileId: string): Promise<void> => {
  if (profileId === MAIN_PROFILE_ID) return;
  await AsyncStorage.multiRemove(
    PROFILE_SCOPED_KEYS.map((base) => scopedKey(base, profileId)),
  ).catch(() => {});
};

export type StartupMode = 'ask' | 'last';
const STARTUP_KEY = 'flick.startupMode';

/** Device-wide: ask "Who's watching?" on launch (default), or continue as the last profile. */
export const loadStartupMode = async (): Promise<StartupMode> => {
  const raw = await AsyncStorage.getItem(STARTUP_KEY).catch(() => null);
  return raw === 'last' ? 'last' : 'ask';
};

export const saveStartupMode = async (mode: StartupMode): Promise<void> => {
  await AsyncStorage.setItem(STARTUP_KEY, mode).catch(() => {});
};
