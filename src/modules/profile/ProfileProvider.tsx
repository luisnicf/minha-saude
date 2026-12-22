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
import { updateProfileScopedState } from './profileOperation';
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
  profileError: string | null;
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
  const [profileError, setProfileError] = useState<string | null>(null);
  const switchSeqRef = useRef<number>(0);
  const activeProfileIdRef = useRef<string>('');

  const fetchProfiles = useCallback(async () => {
    const seq = ++switchSeqRef.current;
    activeProfileIdRef.current = '';
    setProfileError(null);
    try {
      const [list, currentId] = await Promise.all([
        profilesRepository.listProfiles(),
        profilesRepository.getActiveProfileId(),
      ]);
      if (switchSeqRef.current !== seq) return;
      if (!list.some((profile) => profile.id === currentId)) {
        throw new Error('O perfil ativo não está disponível.');
      }
      const prefs = await profilesRepository.listModulesForProfile(currentId);
      if (switchSeqRef.current !== seq) return;
      setProfiles(list);
      activeProfileIdRef.current = currentId;
      setActiveProfileIdState(currentId);
      setModules(prefs);
      setProfileError(null);
    } catch (error) {
      console.error('Erro ao carregar perfis:', error);
      if (switchSeqRef.current === seq) {
        setProfileError(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar o perfil ativo.'
        );
      }
    } finally {
      if (switchSeqRef.current === seq) {
        setLoading(false);
        setInitializing(false);
      }
    }
  }, []);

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
      setProfileError(null);
      setModules([]);
      activeProfileIdRef.current = '';
      setActiveProfileIdState('');
      try {
        if (!profiles.some((profile) => profile.id === profileId)) {
          throw new Error('O perfil selecionado não está disponível.');
        }
        const prefs = await profilesRepository.listModulesForProfile(profileId);
        if (switchSeqRef.current !== seq) return;
        await profilesRepository.setActiveProfileId(profileId);
        if (switchSeqRef.current !== seq) return;
        activeProfileIdRef.current = profileId;
        setActiveProfileIdState(profileId);
        setModules(prefs);
        setProfileError(null);
      } catch (error) {
        console.error('Erro ao trocar perfil:', error);
        if (switchSeqRef.current === seq) {
          setProfileError(
            error instanceof Error
              ? error.message
              : 'Não foi possível carregar o perfil selecionado.'
          );
        }
        throw error;
      } finally {
        if (switchSeqRef.current === seq) {
          setLoading(false);
        }
      }
    },
    [profiles]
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
      const profileId = activeProfileId;
      if (!profileId) {
        throw new Error('Nenhum perfil ativo está disponível.');
      }
      const isCurrent = (requestedProfileId: string) =>
        switchSeqRef.current === seq &&
        activeProfileIdRef.current === requestedProfileId;
      await updateProfileScopedState(
        profileId,
        isCurrent,
        () =>
          profilesRepository.setModuleEnabled(
            profileId,
            moduleKey,
            enabled
          ),
        (requestedProfileId) =>
          profilesRepository.listModulesForProfile(requestedProfileId),
        setModules
      );
    },
    [activeProfileId]
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId]
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profiles,
      activeProfile,
      activeProfileId,
      modules,
      loading,
      profileError,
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
      profileError,
      switchProfile,
      createProfile,
      updateProfile,
      deleteProfile,
      setModuleEnabled,
      refreshProfiles,
    ]
  );

  if (initializing || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
          Carregando perfil ativo...
        </div>
      </div>
    );
  }

  if (profileError || !activeProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="max-w-md rounded-xl bg-surface-container-low px-5 py-4 text-sm text-on-surface shadow-soft">
          <p role="alert">
            {profileError ?? 'Não foi possível confirmar o perfil ativo.'}
          </p>
          <button
            type="button"
            onClick={() => void refreshProfiles()}
            className="mt-3 min-h-[44px] rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Tentar novamente
          </button>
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
