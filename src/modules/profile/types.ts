export type ProfileAvatarAccent = 'sage' | 'lavender' | 'slate' | 'coral';

export interface Profile {
  id: string;
  name: string;
  relationship_label?: string | null;
  avatar_accent: ProfileAvatarAccent;
  is_primary: boolean;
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