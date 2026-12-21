import type { OnboardingStatus, OnboardingStep, Profile } from '../profile/types';

export type OnboardingGateMode =
  | 'ready'
  | 'welcome'
  | 'legacy_migration'
  | 'resume_wizard'
  | 'pin_only';

export interface LocalProfileSummary {
  profile: Profile;
  hasClinicalIdentification: boolean;
  displayName: string;
  recordsCount: number;
}

export interface DeviceOnboardingState {
  mode: OnboardingGateMode;
  needsOnboarding: boolean;
  deviceOnboardingCompleted: boolean;
  legacyDataDetected: boolean;
  hasPin: boolean;
  primaryProfile: Profile;
  profiles: Profile[];
  resumeStep: OnboardingStep;
  primaryStatus: OnboardingStatus;
}
