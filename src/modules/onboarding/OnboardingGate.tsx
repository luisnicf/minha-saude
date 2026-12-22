import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAppLock } from '../../core/security/appLockProvider';
import { useProfile } from '../profile/ProfileProvider';
import type { OnboardingStep } from '../profile/types';
import { onboardingService } from './onboardingService';
import type { DeviceOnboardingState } from './types';

const WelcomeScreen = lazy(() =>
  import('./WelcomeScreen').then((m) => ({ default: m.WelcomeScreen }))
);
const PatientOnboardingWizard = lazy(() =>
  import('./PatientOnboardingWizard').then((m) => ({
    default: m.PatientOnboardingWizard,
  }))
);
const RestoreBackupModal = lazy(() =>
  import('./RestoreBackupModal').then((m) => ({
    default: m.RestoreBackupModal,
  }))
);

function OnboardingLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
      <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
        Preparando seu prontuário pessoal...
      </div>
    </div>
  );
}

interface Props {
  children: ReactNode;
}

export function OnboardingGate({ children }: Props) {
  const { settings: lockSettings } = useAppLock();
  const { refreshProfiles, switchProfile } = useProfile();

  const [state, setState] = useState<DeviceOnboardingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const loadAttemptRef = useRef(0);
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStepOverride, setWizardStepOverride] =
    useState<OnboardingStep | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null
  );
  const [restoreOpen, setRestoreOpen] = useState(false);

  const loadState = useCallback(async () => {
    const attempt = ++loadAttemptRef.current;
    setLoading(true);
    setLoadError(false);
    try {
      const next = await onboardingService.getDeviceOnboardingState();
      if (
        !next ||
        typeof next.needsOnboarding !== 'boolean' ||
        !['ready', 'welcome', 'legacy_migration', 'resume_wizard', 'pin_only'].includes(
          next.mode
        ) ||
        (next.mode === 'ready') === next.needsOnboarding ||
        !Array.isArray(next.profiles) ||
        !next.primaryProfile ||
        typeof next.primaryProfile.id !== 'string' ||
        !next.profiles.some((profile) => profile?.id === next.primaryProfile.id) ||
        (next.mode === 'ready' &&
          (!next.hasPin || !next.deviceOnboardingCompleted))
      ) {
        throw new Error('Estado de onboarding inválido.');
      }
      if (attempt !== loadAttemptRef.current) return;
      setState(next);
      if (next.mode === 'resume_wizard' || next.mode === 'pin_only') {
        setShowWizard(true);
      } else {
        setShowWizard(false);
      }
    } catch (error) {
      console.error('Erro ao verificar estado do prontuário inicial:', error);
      if (attempt === loadAttemptRef.current) setLoadError(true);
    } finally {
      if (attempt === loadAttemptRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadState();
    });
    return () => {
      active = false;
      loadAttemptRef.current += 1;
    };
  }, [loadState, lockSettings.hasPin]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
          Preparando seu prontuário pessoal...
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div
          role="alert"
          className="w-full max-w-sm space-y-3 rounded-xl bg-surface-container-low px-5 py-5 text-center shadow-soft"
        >
          <p className="text-sm font-semibold text-on-surface">
            Não foi possível verificar a configuração inicial do prontuário.
          </p>
          <p className="text-xs text-on-surface-variant">
            Por segurança, o prontuário permanece indisponível. Seus dados não
            foram alterados. Tente novamente.
          </p>
          <button
            type="button"
            onClick={() => void loadState()}
            className="min-h-[44px] w-full rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!state.needsOnboarding) {
    return <>{children}</>;
  }

  const targetProfile =
    state.profiles.find((p) => p.id === selectedProfileId) ??
    state.primaryProfile;

  const handleWizardCompleted = async () => {
    await refreshProfiles();
    await loadState();
  };

  if (showWizard) {
    return (
      <Suspense fallback={<OnboardingLoadingFallback />}>
        <PatientOnboardingWizard
          profile={targetProfile}
          initialStep={wizardStepOverride ?? state.resumeStep}
          pinOnlyMode={state.mode === 'pin_only'}
          onCancelToWelcome={
            state.mode === 'welcome' || state.mode === 'legacy_migration'
              ? () => {
                  setWizardStepOverride(null);
                  setShowWizard(false);
                }
              : undefined
          }
          onCompleted={handleWizardCompleted}
        />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<OnboardingLoadingFallback />}>
      <WelcomeScreen
        state={state}
        onStartNewRecord={() => {
          setSelectedProfileId(state.primaryProfile.id);
          setWizardStepOverride('identificacao');
          setShowWizard(true);
        }}
        onOpenRestoreBackup={() => setRestoreOpen(true)}
        onSelectLocalProfile={async (profileId) => {
          await switchProfile(profileId);
          setSelectedProfileId(profileId);
          const chosen = state.profiles.find((p) => p.id === profileId);
          setWizardStepOverride(chosen?.onboarding_step ?? 'identificacao');
          setShowWizard(true);
        }}
      />

      {restoreOpen && (
        <RestoreBackupModal
          open={restoreOpen}
          mode="onboarding"
          onClose={() => setRestoreOpen(false)}
          onSuccess={async () => {
            setRestoreOpen(false);
            await refreshProfiles();
            await loadState();
          }}
        />
      )}
    </Suspense>
  );
}
