import { useProfile } from '../../modules/profile/ProfileProvider';

export function ActiveProfileBadge() {
  const { activeProfile } = useProfile();

  return (
    <span className="inline-flex items-center rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface-variant">
      {activeProfile?.name ?? 'Meu perfil'}
    </span>
  );
}
