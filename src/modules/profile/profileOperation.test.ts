import { describe, expect, it, vi } from 'vitest';
import { updateProfileScopedState } from './profileOperation';

describe('updateProfileScopedState', () => {
  it('ignora preferências antigas quando o perfil muda durante a consulta', async () => {
    let activeProfileId = 'profile-a';
    let currentSequence = 1;
    let resolvePreferences!: (value: string[]) => void;
    const preferencesPromise = new Promise<string[]>((resolve) => {
      resolvePreferences = resolve;
    });
    const apply = vi.fn();

    const update = updateProfileScopedState(
      'profile-a',
      (profileId) =>
        activeProfileId === profileId && currentSequence === 1,
      async () => undefined,
      () => preferencesPromise,
      apply
    );

    activeProfileId = 'profile-b';
    currentSequence += 1;
    resolvePreferences(['legacy-profile-a-module']);
    await update;

    expect(apply).not.toHaveBeenCalled();
  });
});
