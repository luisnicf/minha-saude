export type ProfileAvatarAccent = 'sage' | 'lavender' | 'slate' | 'coral';

export type OnboardingStatus = 'pending' | 'partial' | 'completed';

export type OnboardingStep = 'identificacao' | 'clinica' | 'seguranca';

export const PROFILE_ACCENT_STYLES: Record<
  ProfileAvatarAccent,
  { badge: string; label: string }
> = {
  sage: { badge: 'bg-tint-sage text-primary', label: 'Sálvia' },
  lavender: { badge: 'bg-tint-lavender text-secondary', label: 'Lavanda' },
  slate: { badge: 'bg-tint-slate text-tertiary', label: 'Ardósia' },
  coral: { badge: 'bg-tint-coral text-coral', label: 'Coral' },
};

export interface Profile {
  id: string;
  name: string;
  relationship_label?: string | null;
  avatar_accent: ProfileAvatarAccent;
  is_primary: boolean;
  onboarding_status: OnboardingStatus;
  onboarding_step?: OnboardingStep | null;
  onboarding_completed_at?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface ProfileModulePreference {
  id: string;
  profile_id: string;
  module_key: string;
  enabled: boolean;
  updated_at: string;
}