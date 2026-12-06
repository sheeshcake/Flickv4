import AsyncStorage from '@react-native-async-storage/async-storage';
import { hashPin } from '@/src/profiles/profileLogic';

/**
 * Device-wide admin settings. NOT profile-scoped: these apply to everyone
 * using the app on this device. Downloads are OFF unless an admin turns them on.
 */
const KEY = 'flick.admin';
const SALT = 'admin';

export interface AdminFlags {
  /** OFF by default. */
  downloadsEnabled: boolean;
  /** ON by default. Hides the Sports tab everywhere when off. */
  sportsEnabled: boolean;
  /** ON by default. When off, nobody can add new profiles. */
  profileCreationEnabled: boolean;
  /** ON by default. Hides "Join watch party" when off. */
  partyEnabled: boolean;
}

interface AdminState extends AdminFlags {
  pinHash?: string;
}

const DEFAULTS: AdminFlags = {
  downloadsEnabled: false,
  sportsEnabled: true,
  profileCreationEnabled: true,
  partyEnabled: true,
};

let state: AdminState = { ...DEFAULTS };
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const persist = () =>
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});

export const AdminService = {
  async load(): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AdminState>;
        state = {
          downloadsEnabled: parsed.downloadsEnabled === true,
          sportsEnabled: parsed.sportsEnabled !== false,
          profileCreationEnabled: parsed.profileCreationEnabled !== false,
          partyEnabled: parsed.partyEnabled !== false,
          pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : undefined,
        };
      }
    } catch {
      /* keep defaults: downloads off */
    }
    emit();
  },
  /** Synchronous check used by DownloadService as a last line of defence. */
  isDownloadsEnabled: (): boolean => state.downloadsEnabled,
  clearPin(): void {
    state = { ...state, pinHash: undefined };
    persist();
    emit();
  },
  hasPin: (): boolean => !!state.pinHash,
  verifyPin: (pin: string): boolean => !!state.pinHash && state.pinHash === hashPin(pin, SALT),
  setPin(pin: string): void {
    state = { ...state, pinHash: hashPin(pin, SALT) };
    persist();
    emit();
  },
  setDownloadsEnabled(enabled: boolean): void {
    AdminService.setFlag('downloadsEnabled', enabled);
  },
  getFlag: (key: keyof AdminFlags): boolean => state[key],
  setFlag(key: keyof AdminFlags, value: boolean): void {
    state = { ...state, [key]: value };
    persist();
    emit();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
