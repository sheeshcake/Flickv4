import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  hashPin,
  MAIN_PROFILE_ID,
  MAX_PROFILES,
  newProfileId,
  normalizeName,
  type Profile,
} from '@/src/profiles/profileLogic';
import {
  clearProfileData,
  loadProfiles,
  loadStartupMode,
  saveStartupMode,
  type StartupMode,
  saveActiveProfileId,
  saveProfiles,
  setActiveProfile,
} from '@/src/profiles/profileStorage';

export interface ProfileDraft {
  name: string;
  color: string;
  avatar: string;
  /** undefined = leave PIN alone, null = remove PIN, string = set a new 4-digit PIN. */
  pin?: string | null;
}

interface ProfilesContextValue {
  profiles: Profile[];
  activeProfile: Profile;
  loaded: boolean;
  canAdd: boolean;
  /** True once the user has passed the "Who's watching?" screen this launch. */
  chosen: boolean;
  startupMode: StartupMode;
  setStartupMode: (mode: StartupMode) => void;
  select: (id: string) => void;
  addProfile: (draft: ProfileDraft) => Profile;
  updateProfile: (id: string, draft: ProfileDraft) => void;
  removeProfile: (id: string) => void;
}

const FALLBACK: Profile = { id: MAIN_PROFILE_ID, name: 'Main', color: '#E50914', avatar: '🎬' };

const ProfilesContext = createContext<ProfilesContextValue>({
  profiles: [FALLBACK],
  activeProfile: FALLBACK,
  loaded: false,
  canAdd: false,
  chosen: false,
  startupMode: 'ask',
  setStartupMode: () => {},
  select: () => {},
  addProfile: () => FALLBACK,
  updateProfile: () => {},
  removeProfile: () => {},
});

export const useProfiles = () => useContext(ProfilesContext);

const applyDraft = (base: Profile, draft: ProfileDraft): Profile => {
  const next: Profile = {
    ...base,
    name: normalizeName(draft.name) || base.name,
    color: draft.color,
    avatar: draft.avatar,
  };
  if (draft.pin === null) next.pinHash = undefined;
  else if (typeof draft.pin === 'string') next.pinHash = hashPin(draft.pin, base.id);
  return next;
};

/**
 * Holds the profile list and the active profile. Everything rendered below
 * `ProfileScope` remounts when the active profile changes, which makes every
 * per-profile provider re-read its own storage keys.
 */
export const ProfilesProvider = ({ children }: { children: ReactNode }) => {
  const [profiles, setProfiles] = useState<Profile[]>([FALLBACK]);
  const [activeId, setActiveId] = useState(MAIN_PROFILE_ID);
  const [loaded, setLoaded] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [startupMode, setStartupModeState] = useState<StartupMode>('ask');
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  useEffect(() => {
    void loadProfiles().then(async ({ profiles: list, activeId: id }) => {
      setStartupModeState(await loadStartupMode());
      const active = list.find((p) => p.id === id) ?? list[0];
      setActiveProfile(active);
      setProfiles(list);
      setActiveId(active.id);
      setLoaded(true);
    });
  }, []);

  const persist = useCallback((next: Profile[]) => {
    setProfiles(next);
    void saveProfiles(next);
  }, []);

  const setStartupMode = useCallback((mode: StartupMode) => {
    setStartupModeState(mode);
    void saveStartupMode(mode);
  }, []);

  const select = useCallback((id: string) => {
    const target = profilesRef.current.find((p) => p.id === id);
    if (!target) return;
    setActiveProfile(target);
    void saveActiveProfileId(target.id);
    setChosen(true);
    setActiveId(target.id);
  }, []);

  const addProfile = useCallback(
    (draft: ProfileDraft): Profile => {
      const list = profilesRef.current;
      const id = newProfileId(list);
      const created = applyDraft({ id, name: 'Profile', color: draft.color, avatar: draft.avatar }, draft);
      if (list.length < MAX_PROFILES) persist([...list, created]);
      return created;
    },
    [persist],
  );

  const updateProfile = useCallback(
    (id: string, draft: ProfileDraft) => {
      const list = profilesRef.current;
      const next = list.map((p) => (p.id === id ? applyDraft(p, draft) : p));
      persist(next);
      const updated = next.find((p) => p.id === id);
      if (updated && id === activeId) setActiveProfile(updated);
    },
    [activeId, persist],
  );

  const removeProfile = useCallback(
    (id: string) => {
      const list = profilesRef.current;
      if (id === MAIN_PROFILE_ID || list.length <= 1) return;
      void clearProfileData(id);
      persist(list.filter((p) => p.id !== id));
      if (id === activeId) select(MAIN_PROFILE_ID);
    },
    [activeId, persist, select],
  );

  const activeProfile = profiles.find((p) => p.id === activeId) ?? profiles[0];

  const value = useMemo<ProfilesContextValue>(
    () => ({
      profiles,
      activeProfile,
      loaded,
      canAdd: profiles.length < MAX_PROFILES,
      chosen,
      startupMode,
      setStartupMode,
      select,
      addProfile,
      updateProfile,
      removeProfile,
    }),
    [profiles, activeProfile, loaded, chosen, startupMode, setStartupMode, select, addProfile, updateProfile, removeProfile],
  );

  return <ProfilesContext.Provider value={value}>{children}</ProfilesContext.Provider>;
};

/** Remounts its children when the active profile changes. Renders nothing until profiles load. */
export const ProfileScope = ({ children }: { children: ReactNode }) => {
  const { activeProfile, loaded } = useProfiles();
  if (!loaded) return null;
  return <Fragment key={activeProfile.id}>{children}</Fragment>;
};
