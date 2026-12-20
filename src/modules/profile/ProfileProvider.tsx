import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_PROFILE_ID } from '../../core/database/migrations';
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
  const [activeProfileId, setActiveProfileIdState] =
    useState<string>(DEFAULT_PROFILE_ID);
  const [modules, setModules] = useState<ProfileModulePreference[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const loadModules = useCallback(async (profileId: string) => {
    const prefs = await profilesRepository.listModulesForProfile(profileId);
    setModules(prefs);
  }, []);

  const fetchProfiles = useCallback(async () => {
    try {
      const [list, currentId] = await Promise.all([
        profilesRepository.listProfiles(),
        profilesRepository.getActiveProfileId(),
      ]);
      setProfiles(list);
      setActiveProfileIdState(currentId);
      await loadModules(currentId);
    } catch (error) {
      console.error('Erro ao carregar perfis:', error);
    } finally {
      setLoading(false);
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
      await profilesRepository.setActiveProfileId(profileId);
      setActiveProfileIdState(profileId);
      await loadModules(profileId);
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
      await profilesRepository.setModuleEnabled(
        activeProfileId,
        moduleKey,
        enabled
      );
      await loadModules(activeProfileId);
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
