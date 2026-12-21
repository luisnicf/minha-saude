import { useState } from 'react';
import { Check } from 'lucide-react';
import type { OnboardingStep, Profile } from '../profile/types';
import {
  BrandWordmark,
  OnboardingCanvas,
} from './components/OnboardingShell';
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
    <OnboardingCanvas>
      <div className="flex w-full flex-col gap-3.5">
        {/* Cabeçalho tipográfico minimalista */}
        <header className="flex w-full items-center justify-between gap-2">
          <BrandWordmark variant="compact" />

          {onCancelToWelcome && !pinOnlyMode && (
            <button
              type="button"
              onClick={onCancelToWelcome}
              className="inline-flex min-h-[36px] items-center rounded-full px-3 text-xs font-semibold text-[#4A5C55] transition-colors duration-150 hover:bg-[#F7FAF8] hover:text-[#083D2D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139]"
            >
              Voltar ao início
            </button>
          )}
        </header>

        {/* Stepper horizontal em 3 pills */}
        {!pinOnlyMode && (
          <nav aria-label="Etapas do cadastro inicial" className="w-full">
            <ol className="flex w-full items-center gap-1.5">
              {WIZARD_STEPS.map((item, idx) => {
                const isDone = idx < currentIdx;
                const isActive = idx === currentIdx;
                const widthClass = idx === 0 ? 'shrink-0' : 'flex-1 min-w-0';
                return (
                  <li key={item.key} className={widthClass}>
                    {isDone ? (
                      <button
                        type="button"
                        onClick={() => setStep(item.key)}
                        className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-full border border-[#C8A45D]/55 bg-[#F7FAF8]/90 px-2.5 text-[11px] font-semibold text-[#083D2D] transition-colors duration-150 hover:bg-[#EFF4F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139]"
                      >
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[#0E6B4E]"
                          aria-hidden="true"
                        />
                        <span className="whitespace-nowrap">{item.shortLabel}</span>
                      </button>
                    ) : (
                      <span
                        aria-current={isActive ? 'step' : undefined}
                        className={`inline-flex min-h-[36px] w-full items-center justify-center rounded-full px-2.5 text-[11px] font-semibold transition-all duration-150 ${
                          isActive
                            ? 'bg-[#005139] text-white shadow-sm'
                            : 'border border-[#DCE5DF]/80 bg-white/65 text-[#4A5C55] backdrop-blur-md'
                        }`}
                      >
                        <span className="whitespace-nowrap">{item.shortLabel}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {/* Conteúdo da etapa ativa */}
        <main className="w-full pt-1">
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
    </OnboardingCanvas>
  );
}
