import { useState } from 'react';
import { Check, HeartPulse } from 'lucide-react';
import type { OnboardingStep, Profile } from '../profile/types';
import { StepClinicalInfo } from './steps/StepClinicalInfo';
import { StepIdentification } from './steps/StepIdentification';
import { StepSecurity } from './steps/StepSecurity';

interface Props {
  profile: Profile;
  initialStep: OnboardingStep;
  pinOnlyMode?: boolean;
  onCancelToWelcome?: () => void;
  onCompleted: () => Promise<void>;
}

const WIZARD_STEPS: { key: OnboardingStep; shortLabel: string }[] = [
  { key: 'identificacao', shortLabel: '1. Identificação' },
  { key: 'clinica', shortLabel: '2. Clínica' },
  { key: 'seguranca', shortLabel: '3. Segurança' },
];

export function PatientOnboardingWizard({
  profile,
  initialStep,
  pinOnlyMode = false,
  onCancelToWelcome,
  onCompleted,
}: Props) {
  const [step, setStep] = useState<OnboardingStep>(
    pinOnlyMode ? 'seguranca' : initialStep
  );
  const [clinicalSavedPartially, setClinicalSavedPartially] = useState(false);

  const currentIdx = WIZARD_STEPS.findIndex((s) => s.key === step);

  return (
    <div className="min-h-screen bg-background px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] text-on-background">
      <div className="mx-auto max-w-lg space-y-5">
        <header className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <HeartPulse className="h-4 w-4" aria-hidden="true" />
              <span>Minha Saúde • Prontuário</span>
            </div>

            {onCancelToWelcome && !pinOnlyMode && (
              <button
                type="button"
                onClick={onCancelToWelcome}
                className="text-xs font-medium text-on-surface-variant hover:text-on-surface"
              >
                Voltar ao início
              </button>
            )}
          </div>

          {!pinOnlyMode && (
            <nav aria-label="Etapas do cadastro inicial">
              <ol className="grid grid-cols-3 gap-2">
                {WIZARD_STEPS.map((item, idx) => {
                  const isDone = idx < currentIdx;
                  const isActive = idx === currentIdx;
                  return (
                    <li
                      key={item.key}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                        isActive
                          ? 'bg-primary text-primary-foreground shadow-soft'
                          : isDone
                            ? 'bg-tint-sage text-primary'
                            : 'bg-surface-container-low text-on-surface-variant'
                      }`}
                    >
                      {isDone && (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{item.shortLabel}</span>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
        </header>

        <main>
          {step === 'identificacao' && (
            <StepIdentification
              profile={profile}
              onContinueToClinical={async () => {
                setClinicalSavedPartially(false);
                setStep('clinica');
              }}
              onSkipClinicalToSecurity={async () => {
                setClinicalSavedPartially(true);
                setStep('seguranca');
              }}
            />
          )}

          {step === 'clinica' && (
            <StepClinicalInfo
              profile={profile}
              onBack={() => setStep('identificacao')}
              onContinueToSecurity={async (isPartial) => {
                setClinicalSavedPartially(isPartial);
                setStep('seguranca');
              }}
            />
          )}

          {step === 'seguranca' && (
            <StepSecurity
              profile={profile}
              clinicalSavedPartially={clinicalSavedPartially}
              pinOnlyMode={pinOnlyMode}
              onBack={pinOnlyMode ? undefined : () => setStep('clinica')}
              onCompleted={onCompleted}
            />
          )}
        </main>
      </div>
    </div>
  );
}
