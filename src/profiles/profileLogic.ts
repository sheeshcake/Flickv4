/**
 * Pure profile helpers (no React Native imports so they can be unit-tested).
 *
 * The first profile is always id "main" and keeps using the app's original
 * storage keys, so everything saved before profiles existed belongs to it.
 */
export const MAIN_PROFILE_ID = 'main';
export const MAX_PROFILES = 6;
export const PROFILE_NAME_MAX = 16;

export const PROFILE_COLORS = [
  '#E50914', '#F5A524', '#17C964', '#0E8AFF', '#7828C8', '#F31260',
  '#06B7DB', '#9BA1A6',
] as const;

export const PROFILE_AVATARS = [
  '🎬', '🍿', '🦊', '🐼', '🦁', '🐙', '🚀', '👾', '🎮', '⚽', '🎸', '🌵',
] as const;

export interface Profile {
  id: string;
  name: string;
  color: string;
  avatar: string;
  /** Salted hash of a 4-digit PIN. This is a casual lock, not strong security. */
  pinHash?: string;
}

export const defaultMainProfile = (): Profile => ({
  id: MAIN_PROFILE_ID,
  name: 'Main',
  color: PROFILE_COLORS[0],
  avatar: PROFILE_AVATARS[0],
});

export const normalizeName = (raw: string): string =>
  raw.replace(/\s+/g, ' ').trim().slice(0, PROFILE_NAME_MAX);

/** Returns an error message, or null when the name can be used. */
export const validateName = (
  raw: string,
  others: Pick<Profile, 'name'>[],
): string | null => {
  const name = normalizeName(raw);
  if (!name) return 'Enter a name.';
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return 'Another profile already uses that name.';
  }
  return null;
};

export const isValidPin = (pin: string): boolean => /^\d{4}$/.test(pin);

/** FNV-1a style 32-bit hash, salted with the profile id. */
export const hashPin = (pin: string, profileId: string): string => {
  const input = `${profileId}:${pin}:flick-profile`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};

export const verifyPin = (profile: Pick<Profile, 'id' | 'pinHash'>, pin: string): boolean =>
  !profile.pinHash || hashPin(pin, profile.id) === profile.pinHash;

export const newProfileId = (existing: Pick<Profile, 'id'>[], seed = Date.now()): string => {
  const used = new Set(existing.map((p) => p.id));
  let n = seed;
  let id = `p${n.toString(36)}`;
  while (used.has(id)) {
    n += 1;
    id = `p${n.toString(36)}`;
  }
  return id;
};

/** Repairs whatever was read from storage into a usable list (always has "main"). */
export const sanitizeProfiles = (raw: unknown): Profile[] => {
  const list: Profile[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Partial<Profile>;
      if (typeof e.id !== 'string' || !e.id || list.some((p) => p.id === e.id)) continue;
      const name = normalizeName(typeof e.name === 'string' ? e.name : '');
      list.push({
        id: e.id,
        name: name || 'Profile',
        color: typeof e.color === 'string' && e.color ? e.color : PROFILE_COLORS[0],
        avatar: typeof e.avatar === 'string' && e.avatar ? e.avatar : PROFILE_AVATARS[0],
        pinHash: typeof e.pinHash === 'string' && e.pinHash ? e.pinHash : undefined,
      });
    }
  }
  if (!list.some((p) => p.id === MAIN_PROFILE_ID)) list.unshift(defaultMainProfile());
  return list.slice(0, MAX_PROFILES);
};

/** Storage key for a base key under a given profile ("main" keeps legacy keys). */
export const scopedKey = (base: string, profileId: string): string =>
  profileId === MAIN_PROFILE_ID ? base : `${base}@${profileId}`;

/**
 * Recover a profile's 4-digit PIN from its hash. A 4-digit PIN has only 10,000
 * possibilities, so this is instant. Used by the admin screen so the owner can
 * help someone who forgot their PIN.
 */
export const recoverPin = (pinHash: string | undefined, profileId: string): string | null => {
  if (!pinHash) return null;
  for (let i = 0; i < 10000; i += 1) {
    const pin = String(i).padStart(4, '0');
    if (hashPin(pin, profileId) === pinHash) return pin;
  }
  return null;
};
