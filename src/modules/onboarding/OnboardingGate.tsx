import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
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
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStepOverride, setWizardStepOverride] =
    useState<OnboardingStep | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    null
  );
  const [restoreOpen, setRestoreOpen] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const next = await onboardingService.getDeviceOnboardingState();
      setState(next);
      if (next.mode === 'resume_wizard' || next.mode === 'pin_only') {
        setShowWizard(true);
      } else {
        setShowWizard(false);
      }
    } catch (error) {
      console.error('Erro ao verificar estado do prontuário inicial:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadState());
  }, [loadState, lockSettings.hasPin]);

  if (loading || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
          Preparando seu prontuário pessoal...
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
