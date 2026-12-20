import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { profilesRepository } from './repository';
import type {
  Profile,
  ProfileAvatarAccent,
  ProfileModulePreference,
} from './types';

interface ProfileContextValue {
  profiles: Profile[];
  activeProfile: Profile | null;
  activeProfileId: string;
  modules: ProfileModulePreference[];
  loading: boolean;
  switchProfile: (profileId: string) => Promise<void>;
  createProfile: (input: {
    name: string;
    relationship_label?: string;
    avatar_accent?: ProfileAvatarAccent;
  }) => Promise<Profile>;
  updateProfile: (
    profileId: string,
    input: {
      name: string;
      relationship_label?: string | null;
      avatar_accent?: ProfileAvatarAccent;
    }
  ) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;
  setModuleEnabled: (moduleKey: string, enabled: boolean) => Promise<void>;
  refreshProfiles: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileIdState] = useState<string>('');
  const [modules, setModules] = useState<ProfileModulePreference[]>([]);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const switchSeqRef = useRef<number>(0);

  const loadModules = useCallback(async (profileId: string, seq: number) => {
    const prefs = await profilesRepository.listModulesForProfile(profileId);
    if (switchSeqRef.current === seq) {
      setModules(prefs);
    }
  }, []);

  const fetchProfiles = useCallback(async () => {
    const seq = ++switchSeqRef.current;
    try {
      const [list, currentId] = await Promise.all([
        profilesRepository.listProfiles(),
        profilesRepository.getActiveProfileId(),
      ]);
      if (switchSeqRef.current !== seq) return;
      setProfiles(list);
      setActiveProfileIdState(currentId);
      await loadModules(currentId, seq);
    } catch (error) {
      console.error('Erro ao carregar perfis:', error);
    } finally {
      if (switchSeqRef.current === seq) {
        setLoading(false);
        setInitializing(false);
      }
    }
  }, [loadModules]);

  const refreshProfiles = useCallback(async () => {
    setLoading(true);
    await fetchProfiles();
  }, [fetchProfiles]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchProfiles());
  }, [fetchProfiles]);

  const switchProfile = useCallback(
    async (profileId: string) => {
      const seq = ++switchSeqRef.current;
      setLoading(true);
      try {
        await profilesRepository.setActiveProfileId(profileId);
        if (switchSeqRef.current !== seq) return;
        setActiveProfileIdState(profileId);
        await loadModules(profileId, seq);
      } finally {
        if (switchSeqRef.current === seq) {
          setLoading(false);
        }
      }
    },
    [loadModules]
  );

  const createProfile = useCallback(
    async (input: {
      name: string;
      relationship_label?: string;
      avatar_accent?: ProfileAvatarAccent;
    }) => {
      const created = await profilesRepository.createProfile(input);
      const list = await profilesRepository.listProfiles();
      setProfiles(list);
      return created;
    },
    []
  );

  const updateProfile = useCallback(
    async (
      profileId: string,
      input: {
        name: string;
        relationship_label?: string | null;
        avatar_accent?: ProfileAvatarAccent;
      }
    ) => {
      await profilesRepository.updateProfile(profileId, input);
      const list = await profilesRepository.listProfiles();
      setProfiles(list);
    },
    []
  );

  const deleteProfile = useCallback(
    async (profileId: string) => {
      await profilesRepository.deleteProfile(profileId);
      await fetchProfiles();
    },
    [fetchProfiles]
  );

  const setModuleEnabled = useCallback(
    async (moduleKey: string, enabled: boolean) => {
      const seq = switchSeqRef.current;
      await profilesRepository.setModuleEnabled(
        activeProfileId,
        moduleKey,
        enabled
      );
      await loadModules(activeProfileId, seq);
    },
    [activeProfileId, loadModules]
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null,
    [profiles, activeProfileId]
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profiles,
      activeProfile,
      activeProfileId,
      modules,
      loading,
      switchProfile,
      createProfile,
      updateProfile,
      deleteProfile,
      setModuleEnabled,
      refreshProfiles,
    }),
    [
      profiles,
      activeProfile,
      activeProfileId,
      modules,
      loading,
      switchProfile,
      createProfile,
      updateProfile,
      deleteProfile,
      setModuleEnabled,
      refreshProfiles,
    ]
  );

  if (initializing || !activeProfileId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
          Carregando perfil ativo...
        </div>
      </div>
    );
  }

  return (
    <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfile deve ser usado dentro de ProfileProvider');
  }
  return ctx;
}
